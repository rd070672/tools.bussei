# LAMMPS 22 Jul 2025 Update 4, single MPI rank. Use bundled potential files.
# Partial melt with a fixed seed, then free all sites and quench at fixed volume.
units metal
atom_style atomic
boundary p p p
lattice fcc 4.05
region box block 0 4 0 4 0 6
create_box 1 box
create_atoms 1 box
mass 1 26.98154
pair_style eam/fs
pair_coeff * * Al_mm.eam.fs Al
timestep 0.001
region slab block INF INF INF INF INF 1.99 units lattice
group seed region slab
group melt subtract all seed
velocity melt create 1850 55623 mom yes dist gaussian
fix hot melt nvt temp 1850 1850 0.1
thermo 1000
run 6000
unfix hot
reset_timestep 0
velocity all create 550 46291 mom yes dist gaussian
fix cold all nvt temp 550 550 0.1
dump coords all custom 400 Al.dump id element xu yu zu
dump_modify coords sort id element Al format float %.7f
run 24000
