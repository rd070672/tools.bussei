// Only validated numerical values and data encoded as JSON enter the file.
export function multislice(parent,current,uvw,opt){
 const vacancies=new Set(current.vacancies)
 const atoms=parent.atoms.map(atom=>{
  const occ=vacancies.has(atom)?0:current.occupancies?.get(atom)??atom.occ??1
  if(occ!==0&&occ!==1)throw Error('部分占有サイトを実際の原子と空孔に展開してください。')
  return occ?[atom.s,...atom.p]:null
 }).filter(Boolean)
 if(!atoms.length||!(opt.outer>opt.inner&&opt.inner>=opt.aperture)||![opt.pixels,opt.configs].every(Number.isInteger))
  throw Error('原子、走査点数、熱振動配置数と検出角を確認してください。')
 const data={atoms,uvw,cell:parent.base,...opt}
 return `# Python 3.12 | pip install abtem==1.1.0
# Simulate a finite slab cut perpendicular to the selected beam.
import json, itertools, numpy as np
import abtem
from ase import Atoms

cfg=json.loads(${JSON.stringify(JSON.stringify(data))})
cell=np.array(cfg["cell"],dtype=float)
beam=cfg["uvw"] @ cell
beam/=np.linalg.norm(beam)
ex=np.cross([0,1,0] if abs(beam[2])>.999 else [0,0,1],beam)
ex/=np.linalg.norm(ex)
basis=cell @ np.stack([ex,np.cross(beam,ex),beam]).T
span=cfg["span"]
pad=5.0
box=np.array([span+2*pad,span+2*pad,10*cfg["depth"]])
inv=np.linalg.inv(basis)
corners=np.array(list(itertools.product([-.5,.5],repeat=3)))*box @ inv
lo=np.floor(corners.min(axis=0)).astype(int)-1
hi=np.ceil(corners.max(axis=0)).astype(int)+1
if np.prod(hi-lo)*len(cfg["atoms"])>5e7:
    raise ValueError("Reduce slab size or use a smaller crystallographic cell")
sym,xyz=[],[]
frac=np.array([a[1:] for a in cfg["atoms"]])%1
for shift in itertools.product(*(range(i,j) for i,j in zip(lo,hi))):
    pos=(frac+shift) @ basis+box/2
    for i in np.flatnonzero(((pos>=-1e-9)&(pos<box-1e-9)).all(axis=1)):
        sym.append(cfg["atoms"][i][0])
        xyz.append(pos[i])
if not sym:
    raise ValueError("No atoms in slab")
sample=Atoms(sym,positions=xyz,cell=box,pbc=True)
if cfg["rms"]>0:
    sample=abtem.FrozenPhonons(sample,num_configs=cfg["configs"],sigmas=cfg["rms"],seed=42)
probe=abtem.Probe(energy=1000*cfg["kv"],semiangle_cutoff=cfg["aperture"])
# Detector must fit inside the two-thirds anti-aliasing aperture.
dx=min(.05,probe.wavelength*1000/(3.3*cfg["outer"]))
potential=abtem.Potential(sample,sampling=dx,slice_thickness=cfg["slice"],parametrization="lobato")
probe.grid.match(potential)
scan=abtem.GridScan(start=(pad,pad),end=(pad+span,pad+span),
                    gpts=(cfg["pixels"],)*2,endpoint=False)
detector=abtem.AnnularDetector(inner=cfg["inner"],outer=cfg["outer"])
image=probe.scan(potential,scan=scan,detectors=detector,max_batch=8).compute()
arr=np.asarray(image.array).squeeze()
if arr.shape!=(cfg["pixels"],)*2 or not np.isfinite(arr).all():
    raise ValueError("Unexpected intensity data")
np.savetxt("haadf.csv",arr.T,delimiter=",")
np.savez_compressed("haadf.npz",intensity_xy=arr,positions=xyz,symbols=sym,
                    pixel_A=span/cfg["pixels"],settings=json.dumps(cfg))
`
}
