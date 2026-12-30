# NEP89 in the multiscale tools

NEP89 (20250409) · Liang, T., Xu, K., Lindgren, E. et al.
NEP89: universal neuroevolution potential for inorganic and organic materials across 89 elements.
https://doi.org/10.1038/s43588-026-01009-6
Model archive https://doi.org/10.5281/zenodo.19440424
CC BY 4.0 https://creativecommons.org/licenses/by/4.0/

The file nep89-5.bin is a reduced, losslessly reindexed collection of
the Al, Si, Ni, Cu and Ge parameters in the published model. The other
84 elements and their cross coefficients are omitted. No retraining.
Source in GPUMD format version 1
https://raw.githubusercontent.com/brucefan1983/GPUMD/ac4f1b4ffe287bdb349eebd69120ae519fb721e2/potentials/nep/nep89_20250409/nep89_20250409.txt
SHA-256 518c70656302ea9d1e95ad8da66bd2e73b31bb03f4134e2f9fd7b3b589d82b85

## Build

Run from the tools-bussei root using Node and Zig 0.14.1. The evaluation
kernel is an independent, fixed-architecture C implementation. It uses
a periodic orthorhombic cell wider than twice the 6 Å cutoff. Each element
uses 35 descriptors and 80 hidden neurons. Short-range ZBL is included.

```
node scripts/extract-nep89.mjs .cache/nep89.txt
zig cc -target wasm32-freestanding -O3 -c .vitepress/theme/tools/nep/nep.c -o .cache/nep.o
zig wasm-ld --no-entry --export=address --export=evaluate --allow-undefined --strip-all .cache/nep.o -o .vitepress/theme/tools/nep/nep.wasm
node --test tests/dft-pf.test.mjs tests/md-pf.test.mjs
node scripts/dft-pf-example.mjs
```

The test fixtures use [NEP_CPU](https://github.com/brucefan1983/NEP_CPU)
with the original 89-type file. Displace one atom by (0.08, 0.04, 0) Å
in a periodic 3 × 3 × 3 conventional supercell. For Ni and Cu repeat
the perturbed cell twice along each axis to meet the minimum image condition.
The virial trace is checked via a finite difference in isotropic scale.
These checks measure implementation agreement, not material accuracy.

The binary uses little-endian Float64 values. The 35 scalers and global
bias precede five 2960-parameter networks and 25 ordered pairs with
45 radial and 45 angular basis coefficients each. Element order is Al,
Si, Ni, Cu, Ge. The Si–Ge example uses the separate GTH plane-wave solver.
