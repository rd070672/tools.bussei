"""SOC Wannier90 hr.dat -> Berry weights for the Bussei Hall calculator.
Requires Python 3 + NumPy. Use a spinor Hamiltonian in eV. Only H(R)
is used (periodic Wannier gauge, no position matrix or wsvec correction).
Example with the same axes as the original DFT calculation, in angstrom:
python soc.py seed_hr.dat --ef 5.0 --cell 4 0 0 -2 3.4641 0 0 0 16.3 --mesh 9 15 21
Replace ALL example values with your own. Output is Fe3GeTe2.json.
"""
import argparse
import json
import tarfile
from pathlib import Path
import numpy as np


def read_hr(f):
    f.readline()
    n, count = int(f.readline()), int(f.readline())
    weights = []
    while len(weights) < count:
        line = f.readline()
        if not line:
            raise ValueError("incomplete degeneracies")
        weights.extend(map(int, line.split()))
    if len(weights) != count or min(weights) < 1:
        raise ValueError("invalid degeneracies")
    hops = np.empty((count, n, n), complex)
    vectors = np.empty((count, 3), int)
    for i, w in enumerate(weights):
        block = np.loadtxt(f, max_rows=n*n)
        vectors[i] = block[0, :3]
        if (block.shape != (n*n, 7) or not np.all(block[:, :3] == vectors[i])
                or not np.all(block[:, 3] == np.arange(n*n) % n + 1)
                or not np.all(block[:, 4] == np.arange(n*n) // n + 1)):
            raise ValueError("expected standard dense Wannier90 hr.dat ordering")
        hops[i] = (block[:, 5]+1j*block[:, 6]).reshape(n, n).T/w
    return vectors, hops


def spectrum(r, hops, cell, ef, m):
    # Sum over z directly, then a 2D inverse FFT, plane by plane.
    n = hops.shape[-1]
    xy = r[:, :2] % m
    a = xy[:, 0]*m + xy[:, 1]
    order = np.argsort(a)
    slots, starts = np.unique(a[order], return_index=True)
    h = hops[order].reshape(len(r), -1)
    v = r[order] @ cell
    hist = np.zeros(16001)
    # -e^2/hbar * (angstrom)^-1 to S/cm, per BZ point
    scale = -2*np.pi*3.87404586493e-5*1e8/(abs(np.linalg.det(cell))*m**3)

    def fourier(c):
        plane = np.zeros((m*m, n*n), complex)
        plane[slots] = np.add.reduceat(c[:, None]*h, starts, axis=0)
        return np.fft.ifft2(plane.reshape(m, m, n, n), axes=(0, 1), norm="forward")

    for iz in range(m):
        phase = np.exp(2j*np.pi*r[order, 2]*iz/m)
        H = fourier(phase)
        if np.max(np.abs(H - H.conj().swapaxes(-1, -2))) > 1e-4:
            raise ValueError("non-Hermitian Hamiltonian")
        E, U = np.linalg.eigh(H)
        adj = U.conj().swapaxes(-1, -2)
        X = adj @ fourier(1j*v[:, 0]*phase) @ U
        Y = adj @ fourier(1j*v[:, 1]*phase) @ U
        delta = E[..., :, None] - E[..., None, :]
        delta[np.abs(delta) < 1e-8] = np.inf
        omega = (-2 * (X*Y.conj()).imag / delta**2).sum(axis=-1)
        # 0.5 meV bins. ±4 eV bins include remote, fully filled/empty states.
        idx = np.rint((E-ef)*2000).clip(-8000, 8000).astype(int)+8000
        hist += np.bincount(idx.ravel(), (omega*scale).ravel(), minlength=len(hist))
    if abs(hist.sum()) > 1e-4:
        raise ValueError("Berry sum rule failed")
    return [[(int(i)-8000)/2000, round(hist[i], 9)] for i in np.flatnonzero(abs(hist)>1e-10)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path)
    parser.add_argument("--cell", type=float, nargs=9, required=True)
    parser.add_argument("--ef", type=float, required=True)
    parser.add_argument("--mesh", type=int, nargs="+", default=[9, 15, 21])
    parser.add_argument("--material", choices=["Co2MnGa", "Fe", "Fe3GeTe2"], default="Fe3GeTe2")
    args = parser.parse_args()
    cell = np.array(args.cell).reshape(3, 3)
    if min(args.mesh) < 2 or abs(np.linalg.det(cell)) < 1e-6:
        parser.error("invalid grid or cell")
    if args.file.name.endswith(".tar.gz"):
        with tarfile.open(args.file) as t:
            r, h = read_hr(t.extractfile("wannier90_hr.dat"))
    else:
        with args.file.open("rb") as f:
            r, h = read_hr(f)
    result = dict(format="soc-hr-xy-1", material=args.material, ef=args.ef,
                  cell=cell.tolist(), n=h.shape[-1], grids={})
    for m in args.mesh:
        pairs = spectrum(r, h, cell, args.ef, m)
        print(args.material, m, sum(w for e, w in pairs if e <= 0), flush=True)
        result["grids"][m] = pairs
    Path(args.material+".json").write_text(json.dumps(result, allow_nan=False, separators=(",", ":")))


if __name__ == "__main__":
    main()
