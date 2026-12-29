// Rebuild the displayed frame directly, retaining order and explicit box.
export function ovitoPTM(frame,L,limit){
 if(!Number.isFinite(limit)||limit<=0||limit>.3||!frame.atoms.length||
    (L&&(L.length!==3||!L.every(v=>Number.isFinite(v)&&v>0))))throw Error('セルと RMSD 上限を確認してください。')
 const data={box:L?Array.from(L):null,limit,step:frame.step,
  atoms:frame.atoms.map((a,i)=>[String(a.key??i+1),a.el,...a.r])}
 return `# Python 3.12 | pip install ovito==3.18.1
import csv,json,numpy as np
from ovito.data import DataCollection
from ovito.modifiers import PolyhedralTemplateMatchingModifier as PTM

cfg=json.loads(${JSON.stringify(JSON.stringify(data))})
labels=cfg["atoms"]
pos=np.array([row[2:] for row in labels],dtype=float)
data=DataCollection()
periodic=cfg["box"] is not None
size=np.array(cfg["box"]) if periodic else np.ptp(pos,axis=0)+10
origin=np.zeros(3) if periodic else pos.min(axis=0)-5
data.create_cell(np.column_stack([np.diag(size),origin]),pbc=(periodic,)*3)
particles=data.create_particles(count=len(pos))
particles.create_property("Position",data=pos)
modifier=PTM(rmsd_cutoff=cfg["limit"],output_rmsd=True,output_orientation=True,
             output_interatomic_distance=True)
modifier.structures[PTM.Type.SC].enabled=True
data.apply(modifier)
p=data.particles
types=p["Structure Type"]
with open("ptm.csv","w",newline="",encoding="utf-8-sig") as output:
    writer=csv.writer(output)
    writer.writerow(["step","id","element","structure","rmsd","distance_A","qx","qy","qz","qw"])
    for i,(key,element,*_) in enumerate(labels):
        writer.writerow([cfg["step"],key,element,types.type_by_id(int(types[i])).name,
                         p["RMSD"][i],p["Interatomic Distance"][i],*p["Orientation"][i]])
`
}
