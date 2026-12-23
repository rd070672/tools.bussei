"""Fixed-cell ASE 3.29 NEB -> CI-NEB. Use a NEW output directory per run.
Demo: python neb-ase.py --demo --out cu
QE: python neb-ase.py initial.extxyz final.extxyz --config qe.json --out run1
qe.json keys: command, pseudo_dir, pseudopotentials, input_data, kpts.
Use absolute paths for the executable and pseudo_dir. Set converged cutoffs,
SCF tolerance, occupations, XC and k mesh. All images run serially.
Supply same-order periodic endpoints with unique integer 'id' arrays.
Only use for a short local path; verify minimum-image mapping by inspection.
"""
import argparse
import json
from pathlib import Path
import numpy as np
from ase.io import read, write
from ase.geometry import find_mic
from ase.mep import NEB
from ase.optimize import FIRE


def inputs(args):
    if args.demo:
        from ase.build import bulk
        from ase.calculators.emt import EMT
        a = bulk("Cu", "fcc", a=3.61, cubic=True).repeat((2, 2, 2))
        b = a.copy()
        b.positions[1] = a.positions[0]
        del a[0]
        del b[0]
        return a, b, lambda i: EMT()
    from ase.calculators.espresso import Espresso, EspressoProfile
    a, b = (read(p, index=-1) for p in args.files)
    if not all("id" in s.arrays for s in (a, b)):
        raise ValueError("Include id:I:1 in each extxyz file")
    if (a.arrays["id"].dtype.kind not in "iu" or len(np.unique(a.arrays["id"])) != len(a)
            or not np.array_equal(a.arrays["id"], b.arrays["id"])):
        raise ValueError("Atom ID mismatch")
    cfg = json.loads(args.config.read_text(encoding="utf-8"))
    pseudo = Path(cfg["pseudo_dir"]).resolve(strict=True)
    for el in set(a.get_chemical_symbols()):
        if not (pseudo / cfg["pseudopotentials"][el]).is_file():
            raise ValueError("Missing pseudo for " + el)
    profile = EspressoProfile(command=cfg["command"], pseudo_dir=str(pseudo))

    def calc(i):
        data = json.loads(json.dumps(cfg["input_data"]))
        data.setdefault("control", {}).update(calculation="scf", outdir="./tmp", tprnfor=True)
        data.setdefault("system", {}).update(nosym=True, noinv=True)
        return Espresso(profile=profile, directory=args.out / f"im{i:02d}",
                        pseudopotentials=cfg["pseudopotentials"], input_data=data,
                        kpts=tuple(cfg["kpts"]))
    return a, b, calc


def check(a):
    if not a.pbc.all() or a.cell.rank != 3 or a.constraints:
        raise ValueError("Need a verified 3D periodic cell and unconstrained sites")
    distances = a.get_all_distances(mic=True)
    np.fill_diagonal(distances, np.inf)
    if not np.isfinite(a.positions).all() or np.min(distances) < 1.0:
        raise ValueError("Invalid geometry or collision below 1 angstrom")


def run(args):
    a, b, calc = inputs(args)
    check(a)
    check(b)
    if not np.array_equal(a.numbers, b.numbers) or not np.allclose(a.cell, b.cell, atol=1e-7, rtol=0):
        raise ValueError("Species order or cell mismatch")
    args.out.mkdir(parents=True, exist_ok=False)

    def relax(obj, name, tol):
        with FIRE(obj, maxstep=.08, logfile=str(args.out / (name + ".log")),
                  trajectory=str(args.out / (name + ".traj"))) as opt:
            if not opt.run(fmax=tol, steps=args.steps):
                raise RuntimeError(name + " did not converge")

    for i, image in [(0, a), (args.images - 1, b)]:
        image.calc = calc(i)
        relax(image, f"end{i}", args.fmax / 2)
        check(image)
    delta, _ = find_mic(b.positions - a.positions, a.cell, a.pbc)
    delta -= delta.mean(axis=0)
    if np.max(np.linalg.norm(delta, axis=1)) < .1:
        raise ValueError("Endpoints relaxed to nearly the same configuration")
    b.positions[:] = a.positions + delta
    images = [a] + [a.copy() for _ in range(args.images - 2)] + [b]
    band = NEB(images, method="improvedtangent", climb=False)
    band.interpolate(method="idpp", mic=True)
    for i, image in enumerate(images[1:-1], 1):
        check(image)
        image.calc = calc(i)
    write(args.out / "initial.traj", images)
    relax(band, "neb", args.fmax * 2)
    band.climb = True
    relax(band, "ci", args.fmax)
    for image in images:
        check(image)
    energy = np.array([s.get_potential_energy() for s in images])
    if not np.isfinite(energy).all() or np.argmax(energy) in (0, len(images)-1):
        raise ValueError("No interior peak")
    arc = np.r_[0., np.cumsum([np.linalg.norm(j.positions-i.positions)
                              for i, j in zip(images, images[1:])])]
    write(args.out / "final.traj", images)
    np.savetxt(args.out / "profile.csv", np.c_[arc, energy-energy[0]],
               delimiter=",", header="s_A,energy_eV", comments="")
    print("Cu EMT demo" if args.demo else "QE", "forward/reverse (eV)", energy.max()-energy[[0, -1]])


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("files", nargs="*")
    p.add_argument("--config", type=Path)
    p.add_argument("--demo", action="store_true")
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--images", type=int, default=7)
    p.add_argument("--steps", type=int, default=500)
    p.add_argument("--fmax", type=float, default=.03)
    args = p.parse_args()
    if (args.demo and (args.files or args.config)) or (not args.demo and (len(args.files) != 2 or not args.config)):
        p.error("Specify --demo OR two endpoints and --config")
    if not 5 <= args.images <= 61 or args.steps <= 0 or not 0 < args.fmax <= .1:
        p.error("Check images, steps and force tolerance")
    run(args)
