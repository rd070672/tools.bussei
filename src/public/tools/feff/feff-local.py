"""Bussei XAFS • run FEFF10 locally. Python 3.9+, standard library only."""
import argparse
import hmac
import io
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from zipfile import ZipFile, ZIP_DEFLATED

MODULES = "rdinp dmdw atomic pot ldos screen crpa opconsat xsph fms mkgtr path genfmt ff2x sfconv compton eels rhorrp".split()
DEFAULT = r"C:\Program Files (x86)\JFEFF_FEFF10\feff10\bin"
PORT = 18745
MAX = 8_000_000


def default_bin():
    if os.environ.get("FEFF10_BIN"):
        return Path(os.environ["FEFF10_BIN"])
    if os.name == "nt":
        return Path(DEFAULT)
    if sys.platform == "darwin":
        for root in (Path("/Applications"), Path.home()/"Applications", Path.home()):
            for app in ("jfeff10.app", "jfeff.app"):
                folder = root/app/"Contents/Resources/JFEFF/feff10/mac"
                if (folder/"rdinp").is_file():
                    return folder
        return Path("/Applications/jfeff10.app/Contents/Resources/JFEFF/feff10/mac")
    return Path.home()/"JFEFF_FEFF10/feff10/linux"


def module_path(folder, name):
    return folder/(name + (".exe" if os.name == "nt" else ""))


def missing_modules(folder):
    paths = [module_path(folder, name) for name in MODULES]
    return [p.name for p in paths if not p.is_file() or not os.access(p, os.X_OK)]


def check_job(job):
    sites = job["sites"]
    if not 1 <= len(sites) <= 32:
        raise ValueError("1 to 32 sites per job")
    for site in sites:
        for mode in ("xanes", "exafs"):
            data = site[mode]
            if not data.isascii() or len(data) > 120000:
                raise ValueError("Invalid input size")
            cards, body = data.split("\nPOTENTIALS\n")
            potentials, atoms = body.split("\nATOMS\n")
            allowed = {"TITLE", "CONTROL", "PRINT", "EDGE", "COREHOLE", "S02", "SCF",
                       "FMS", "XANES", "EXAFS", "RPATH", "MULTIPOLE", "POLARIZATION"}
            for line in cards.splitlines():
                if not re.fullmatch(r"[A-Z0-9]+ [A-Za-z0-9 .+-]{1,100}", line) or line.split()[0] not in allowed:
                    raise ValueError("Unexpected FEFF card")
            if len(potentials.splitlines()) > 12 or len(atoms.splitlines()) > 1001 or not atoms.endswith("END\n"):
                raise ValueError("Invalid cluster")
            for row in potentials.splitlines():
                if not re.fullmatch(r"\d{1,2} \d{1,2} [A-Z][a-z]? -1 -1 [0-9.]+ 0", row):
                    raise ValueError("Invalid potential")
            for row in atoms.splitlines()[:-1]:
                if not re.fullmatch(r"(-?\d{1,2}\.\d{7} ){3}\d{1,2} [A-Z][a-z]?", row):
                    raise ValueError("Invalid ATOMS block")


def write_results(z, folder, prefix, mode):
    for name in ("feff.inp", "feff10.log", "xmu.dat", "chi.dat", "paths.dat", "files.dat"):
        if (folder/name).is_file():
            z.write(folder/name, prefix + "/" + name)
    if mode == "exafs":
        paths = sorted(folder.glob("feff[0-9][0-9][0-9][0-9].dat"))
        if not paths or not (folder/"chi.dat").is_file():
            raise RuntimeError("Missing EXAFS output")
        for path in paths:
            z.write(path, prefix + "/" + path.name)
    if not (folder/"xmu.dat").is_file():
        raise RuntimeError("Missing xmu.dat")
    log = (folder/"feff10.log").read_text(errors="replace")
    if "Convergence reached" not in log:
        raise RuntimeError("SCF convergence not confirmed. Check the cluster and SCF radius.")


def progress(logfile):
    # Only expose numerical diagnostics from complete lines of this site's current mode.
    try:
        with logfile.open("rb") as stream:
            text = stream.read(256 * 1024).decode("ascii", errors="replace")
    except OSError:
        return {}
    text = text.rpartition("\n")[0]
    steps = re.findall(r"SCF ITERATION NUMBER\s+(\d+)", text)
    charges = re.findall(r"Charge distance=\s*([0-9.]+(?:[Ee][+-]?\d+)?)\s", text)
    points = re.findall(r"Energy point\s+(\d+)\s*/\s*(\d+)", text)
    return dict(iteration=int(steps[-1]) if steps else 0, charges=charges[-30:],
                converged="Convergence reached" in text,
                energy=list(map(int, points[-1])) if points else None)


def calculate(job, bindir, report=None, stop=None):
    check_job(job)
    output = io.BytesIO()
    with tempfile.TemporaryDirectory(prefix="bussei-") as root, ZipFile(output, "w", ZIP_DEFLATED) as z:
        z.writestr("job.json", json.dumps(job, ensure_ascii=False))
        for i, site in enumerate(job["sites"]):
            for mode in ("exafs", "xanes"):
                prefix = f"site{i}/{mode}"
                folder = Path(root)/prefix
                folder.mkdir(parents=True)
                (folder/"feff.inp").write_bytes(site[mode].encode("ascii"))
                with (folder/"feff10.log").open("wb") as log:
                    for name in MODULES:
                        step = f"{i+1}/{len(job['sites'])}  {mode.upper()}  ·  {name}"
                        if report:
                            report(step, progress(folder/"feff10.log"))
                        else:
                            print(step)
                        exe = module_path(bindir, name)
                        start = time.monotonic()
                        refresh = start + 1
                        env = dict(os.environ, GFORTRAN_UNBUFFERED_PRECONNECTED="1") if report else None
                        with subprocess.Popen([str(exe)], cwd=folder, env=env, stdout=log, stderr=subprocess.STDOUT,
                                              creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)) as proc:
                            while proc.poll() is None:
                                if (stop and stop.is_set()) or time.monotonic()-start > 3600:
                                    proc.kill()
                                    raise RuntimeError("Cancelled or timed out")
                                if report and name in ("pot", "fms") and time.monotonic() >= refresh:
                                    report(step, progress(folder/"feff10.log"))
                                    refresh = time.monotonic() + 1
                                time.sleep(.15)
                            if proc.returncode:
                                raise RuntimeError(f"{mode}: {name} failed ({proc.returncode})")
                write_results(z, folder, prefix, mode)
    return output.getvalue()


class Job:
    def __init__(self):
        self.id = secrets.token_hex(12)
        self.status = "running"
        self.activity = ("", {})
        self.stop = threading.Event()
        self.output = None

    def report(self, step, info):
        self.activity = (step, info)

    def run(self, data):
        try:
            self.output = calculate(data, args.bin, self.report, self.stop)
            self.status = "done"
        except Exception as exc:
            self.activity = (self.activity[0] + "  " + str(exc), {})
            self.status = "error"


class Local(BaseHTTPRequestHandler):
    def allowed(self):
        origin = self.headers.get("Origin", "")
        return self.headers.get("Host") == f"127.0.0.1:{PORT}" and (
            origin == "https://tools.bussei.jp" or re.fullmatch(r"http://(localhost|127\.0\.0\.1):\d+", origin))

    def reply(self, value, code=200):
        binary = isinstance(value, bytes)
        body = value if binary else json.dumps(value).encode()
        self.send_response(code)
        self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
        self.send_header("Access-Control-Allow-Headers", "Authorization,Content-Type")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", "application/zip" if binary else "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        if self.allowed():
            self.reply({})
        else:
            self.send_error(403)

    def do_POST(self):
        global current
        if not self.allowed():
            return self.send_error(403)
        if not hmac.compare_digest(self.headers.get("Authorization", ""), "Bearer "+token):
            return self.reply({"error": "Invalid key"}, 403)
        try:
            n = int(self.headers["Content-Length"])
            if not 0 < n <= MAX:
                raise ValueError("Job size")
            data = json.loads(self.rfile.read(n))
            if self.path == "/check":
                return self.reply({"count": len(MODULES), "missing": missing_modules(args.bin)})
            with lock:
                if self.path == "/start":
                    if current and current.status == "running":
                        return self.reply({"error": "FEFF10 is busy"}, 409)
                    check_job(data)
                    current = Job()
                    threading.Thread(target=current.run, args=(data,), daemon=True).start()
                elif not current or current.id != data["id"]:
                    return self.reply({"error": "Job expired"}, 404)
                job = current
            if self.path == "/cancel":
                job.stop.set()
            if self.path == "/result" and job.status == "done":
                return self.reply(job.output)
            status = job.status
            step, info = job.activity
            self.reply(dict(id=job.id, status=status, step=step, info=info))
        except (ValueError, KeyError, TypeError, AttributeError) as exc:
            self.reply({"error": str(exc)}, 400)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bin", type=Path, default=default_bin())
    parser.add_argument("--check", action="store_true", help="verify module files and exit")
    parser.add_argument("input", nargs="?", type=Path, help="input ZIP from Tools (offline mode)")
    args = parser.parse_args()
    args.bin = args.bin.expanduser().resolve()
    missing = missing_modules(args.bin)
    if missing:
        parser.error(f"{args.bin} - missing or not executable: {', '.join(missing)}. Set --bin to the FEFF10 module directory.")
    if args.check:
        print(f"OK: {len(MODULES)} modules - {args.bin}")
        sys.exit(0)
    if args.input:
        with ZipFile(args.input) as z:
            if z.getinfo("job.json").file_size > MAX:
                parser.error("Input too large")
            data = json.loads(z.read("job.json"))
        result = args.input.with_suffix(".result.zip")
        if result.exists():
            parser.error("Result already exists")
        out = calculate(data, args.bin)
        with result.open("xb") as f:
            f.write(out)
        print(result)
    else:
        current, lock, token = None, threading.Lock(), secrets.token_urlsafe(16)
        with ThreadingHTTPServer(("127.0.0.1", PORT), Local) as server:
            print("Bussei FEFF10  |  Local key:", token, flush=True)
            print("Press Ctrl+C to stop.")
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                if current:
                    current.stop.set()
