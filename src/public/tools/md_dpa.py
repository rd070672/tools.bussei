# /// script
# requires-python = ">=3.11,<3.15"
# dependencies = [
#   "torch==2.13.0", "e3nn==0.6.0", "numpy", "scipy", "pyyaml", "dargs>=0.4.7",
#   "h5py", "wcmatch", "einops", "packaging", "ml-dtypes", "mendeleev",
#   "array-api-compat", "lmdb", "msgpack", "vesin[torch]>=0.6"
# ]
# ///
"""Run with uv run md_dpa.py. Ctrl+C stops the local evaluator.

DPA-4.1-Max-OAM-PFT by Tiancheng Li et al. (CC BY 4.0), arXiv:2606.02419.
Weights and DeePMD-kit revision from Matbench Discovery, models/deepmd/
dpa-4.1-max-oam-pft.yml. Only the PyTorch inference path is needed.
"""
import hashlib
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import re
import shutil
import sys
import tempfile
import traceback
import urllib.request
import zipfile

import numpy as np

MODEL = "DPA-4.1-Max-OAM-PFT"
REV = "1ded5d2429467fb16cb1d6c3d3059fac881f82a7"
CACHE = Path.home() / ".cache" / "bussei-md"


def asset(name, url, digest):
    CACHE.mkdir(exist_ok=True, parents=True)
    path = CACHE / name
    with tempfile.TemporaryDirectory(dir=CACHE) as tmp:
        source = path if path.is_file() else Path(tmp) / name
        if source != path:
            print("Downloading", name, flush=True)
            with urllib.request.urlopen(url, timeout=120) as response, source.open("wb") as out:
                shutil.copyfileobj(response, out)
        with source.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                raise ValueError(f"SHA-256 mismatch for {name}. Check the download in {CACHE}.")
        if source != path:
            source.replace(path)
    return path


def load_model(tmp):
    # Use the pinned Python backend without compiling optional C++/CUDA ops.
    archive = asset(f"deepmd-{REV}.zip", f"https://codeload.github.com/deepmodeling/deepmd-kit/zip/{REV}",
                    "0c8fb9f95283113b04cae9413ab7eb7de6b7ad489d170a7a45a66338ef524cc1")
    weights = asset("dpa-4.1-max-oam-pft-inference.pt", "https://ndownloader.figshare.com/files/70836393",
                    "75ce8364556b955bdec8036370db3c89e5325b561501f438d0bb1ee7ba306faf")
    with zipfile.ZipFile(archive) as z:
        for entry in z.namelist():
            name = entry.partition("/")[2]
            if not name.startswith("deepmd/") or entry.endswith("/"):
                continue
            file = (tmp / name).resolve()
            if not file.is_relative_to(tmp):
                raise ValueError("Invalid archive path")
            file.parent.mkdir(exist_ok=True, parents=True)
            file.write_bytes(z.read(entry))
    lib = tmp / "deepmd/lib"
    lib.mkdir(exist_ok=True)
    (lib / "run_config.ini").write_text("[CONFIG]\n", encoding="ascii")
    sys.path.insert(0, str(tmp))
    os.environ.setdefault("OMP_NUM_THREADS", "4")
    from deepmd.infer import DeepPot
    return DeepPot(str(weights))


def evaluate(dp, data):
    elements = data["elements"]
    box = np.asarray(data["L"], dtype=float)
    r = np.asarray(data["r"], dtype=float)
    if (data["model"] != MODEL or not 1 <= len(elements) <= 10000
            or box.shape != (3,) or r.shape != (3 * len(elements),)
            or not np.isfinite(r).all() or not np.isfinite(box).all()
            or box.min() < 3 or box.prod() < 2 * len(elements)):
        raise ValueError("Invalid model or periodic cell")
    ids = [dp.get_type_map().index(el) for el in elements]
    energy, force, virial, per_atom, _ = dp.eval(
        r.reshape(-1, 3) % box, np.diag(box), ids, atomic=True)
    return dict(model=MODEL, potential=float(energy.item()), force=force.ravel().tolist(),
                atomEnergy=per_atom.ravel().tolist(), virial=float(np.trace(virial.reshape(3, 3))))


class Handler(BaseHTTPRequestHandler):
    def allowed(self):
        origin = self.headers.get("Origin", "")
        if (self.path != "/forces" or self.headers.get("Host") != "127.0.0.1:8765"
                or not (origin == "https://tools.bussei.jp"
                        or re.fullmatch(r"http://(?:localhost|127\.0\.0\.1):\d+", origin))):
            self.send_error(403)
            return False
        return True

    def reply(self, code, body=b""):
        self.send_response(code)
        self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
        self.send_header("Access-Control-Allow-Methods", "POST")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        if self.allowed():
            self.reply(204)

    def do_POST(self):
        if not self.allowed():
            return
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 1000000 or self.headers.get_content_type() != "application/json":
                return self.reply(400)
            data = json.loads(self.rfile.read(size))
            body = json.dumps(evaluate(self.server.dp, data), allow_nan=False).encode()
        except Exception:
            traceback.print_exc()
            return self.reply(422)
        self.reply(200, body)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory, HTTPServer(("127.0.0.1", 8765), Handler) as server:
        server.dp = load_model(Path(directory).resolve())
        print(MODEL, "ready at 127.0.0.1:8765", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
