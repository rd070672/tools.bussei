import {kg} from './coarse.mjs'
// Standalone LAMMPS exercises. Coefficient filenames refer to LAMMPS potentials/.
// Geometry is generated here, so no companion data or molecule file is needed.
const num=x=>Number(x.toFixed(11))
function cell(L,n,extra=''){
 return ['region box block '+L.map(v=>'0 '+num(v)).join(' ')+' units box','create_box '+n+' box '+extra]
}
const atom=(type,...r)=>'create_atoms '+type+' single '+r.map(num).join(' ')+' units box'
function grid(nx,ny,nz,fn){
 const rows=[]
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++)fn(rows,i,j,k)
 return rows
}
function carbon(key){
 const bn=key==='bn',two=key==='bilayer',tube=key==='cnt'
 const d=bn?1.446:1.42,a=Math.sqrt(3)*d,b=3*d,nx=tube?12:8,ny=6
 const basis=[[0,0],[0,d],[a/2,b/2],[a/2,b/2+d]]
 const sites=grid(nx,ny,two?2:1,(rows,i,j,k)=>{
  basis.forEach(([u,v],l)=>{
   const x=i*a+u,y=(j*b+v+k*d)%(ny*b)
   if(tube){
    const angle=2*Math.PI*x/(nx*a),radius=nx*a/(2*Math.PI)
    rows.push(atom(1,20+radius*Math.cos(angle),20+radius*Math.sin(angle),y))
   }else rows.push(atom(bn?1+l%2:1+k,x,y,15+3.35*k))
  })
 })
 const style=bn?['pair_style tersoff','pair_coeff * * BNC.tersoff B N']:
  tube?['pair_style airebo 3.0','pair_coeff * * CH.airebo C']:
  two?['pair_style hybrid/overlay rebo kolmogorov/crespi/z 14.0','pair_coeff * * rebo CH.rebo C C','pair_coeff 1 2 kolmogorov/crespi/z CC.KC C C']:
  ['pair_style rebo','pair_coeff * * CH.rebo C']
 return {elements:bn?'B N':two?'C C':'C',lines:[
  ...cell(tube?[40,40,ny*b]:[nx*a,ny*b,36],bn||two?2:1),...sites,
  ...(bn?['mass 1 10.81','mass 2 14.007']:['mass * 12.011']),...style]}
}
function gan(){
 const a=4.5
 return {elements:'Ga N',lines:[...cell([18,18,18],2),
  ...grid(4,4,4,(rows,i,j,k)=>{
   for(const [x,y,z] of [[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]])
    for(let t=0;t<2;t++)rows.push(atom(1+t,(i+x+t/4)*a,(j+y+t/4)*a,(k+z+t/4)*a))
  }),'mass 1 69.723','mass 2 14.007','pair_style tersoff','pair_coeff * * GaN.tersoff Ga N']}
}
function chains(key,config){
 const a=Math.sqrt(1/(.85*.96))
 const {first,types,p}=config??{},n=p?.length??16,bend=p?.bend??0,binary=p&&p.architecture!=='homo'
 const integrator=p?[p.ensemble==='NVE'?'fix integrate all nve':'fix integrate all nvt temp '+p.target+' '+p.target+' '+p.tau]:undefined
 return {units:'lj',style:bend?'angle':'bond',T:p?.initial??1,dt:p?.dt??.005,integrator,lines:[
  ...cell(first?.L??[.96*16,5*a,5*a],binary?2:1,'bond/types 1 extra/bond/per/atom 2 extra/special/per/atom 6'+(bend?' angle/types 1 extra/angle/per/atom 3':'')),
  ...grid(p?.chains??25,n,1,(rows,i,j)=>{
   const id=i*n+j+1
   const site=first?first.r.slice((id-1)*3,id*3):[.96*(j+.5),a*(Math.floor(i/5)+.5),a*(i%5+.5)]
   rows.push(atom(1+(types?.[id-1]??0),...site),'set atom '+id+' mol '+(1+i))
   if(j)rows.push('create_bonds single/bond 1 '+(id-1)+' '+id)
   if(j>1&&bend)rows.push('create_bonds single/angle 1 '+(id-2)+' '+(id-1)+' '+id)
  }),'mass * 1','pair_style lj/cut '+kg.cut,'pair_modify shift yes','pair_coeff * * 1 1',
  ...(binary?['pair_coeff 1 2 '+p.ab+' 1']:[]),
  'bond_style fene','bond_coeff 1 '+kg.K+' '+kg.R0+' 1 1','special_bonds fene','comm_modify cutoff '+(bend?3.4:2),
  ...(bend?['angle_style cosine','angle_coeff 1 '+bend]:[]),
  'compute mol all chunk/atom molecule','compute rg all gyration/chunk mol',
  'fix sizes all ave/time 10 5 50 c_rg file gyration.dat mode vector']}
}
function water(){
 const h=Math.sqrt(2/3),v=Math.sqrt(1/3),n=5,a=3.11
 return {style:'full',units:'real',elements:'O H',dt:1,lines:[
  ...cell(Array(3).fill(n*a),2,'bond/types 1 angle/types 1 extra/bond/per/atom 2 extra/angle/per/atom 1 extra/special/per/atom 4'),
  ...grid(n,n,n,(rows,i,j,k)=>{
   const x=a*(i+.5),y=a*(j+.5),z=a*(k+.5),m=(i*n+j)*n+k+1,t=3*m-2
   rows.push(atom(1,x,y,z),atom(2,x+h,y+v,z),atom(2,x-h,y+v,z),'set atom '+t+'*'+(t+2)+' mol '+m,
    'create_bonds single/bond 1 '+t+' '+(t+1),'create_bonds single/bond 1 '+t+' '+(t+2),
    'create_bonds single/angle 1 '+(t+1)+' '+t+' '+(t+2))
  }),
  'mass 1 15.9994','mass 2 1.008','set type 1 charge -0.8476','set type 2 charge 0.4238',
  'pair_style lj/cut/coul/long 7.0','kspace_style pppm 1e-5','pair_coeff 1 1 0.1553 3.166','pair_coeff 1 2 0 1','pair_coeff 2 2 0 1',
  'bond_style zero','bond_coeff 1 1.0','angle_style zero','angle_coeff 1 109.4712206','fix rigid all shake 1e-6 100 0 b 1 a 1']}
}
function methane(){
 const a=1.09/Math.sqrt(3)
 return {style:'charge',units:'real',elements:'C H O',dt:.1,dump:' q',lines:[
  ...cell([24,24,24],3),atom(1,12,12,12),
  ...[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(v=>atom(2,...v.map(x=>12+x*a))),
  atom(3,7,12,11.39),atom(3,7,12,12.61),atom(3,17,12,11.39),atom(3,17,12,12.61),
  'mass 1 12.011','mass 2 1.008','mass 3 15.999','pair_style reaxff NULL','pair_coeff * * ffield.reax.cho C H O',
  'fix charge all qeq/reaxff 1 0.0 10.0 1e-7 reaxff','fix bonds all reaxff/bonds 20 bonds.dat']}
}
function iron(){
 // Exchange fit as in LAMMPS examples/SPIN/iron, with the bundled Fe_mm lattice.
 return {style:'spin',elements:'Fe',dt:.0001,T:100,dump:' c_dir[1] c_dir[2] c_dir[3]',
  integrator:['fix integrate all nve/spin lattice moving','compute mag all spin','compute dir all property/atom spx spy spz','thermo_style custom step temp pe ke etotal c_mag[4] c_mag[6]'],
  lines:['lattice bcc 2.855324','region box block 0 5 0 5 0 5','create_box 1 box','create_atoms 1 box',
  'set group all spin/atom/random 823 2.2','pair_style hybrid/overlay eam/fs spin/exchange 3.5',
  'pair_coeff * * eam/fs Fe_mm.eam.fs Fe','pair_coeff * * spin/exchange exchange 3.4 0.02726 0.2171 1.841 offset yes','mass 1 55.845']}
}
function copper(key){
 const indent=key==='indent',heat=key==='heat',multi=key==='grains'
 const size=key==='meam'?'0 5 0 5 0 5':heat?'0 20 0 6 0 6':'0 12 0 12 0 '+(indent?16:8)
 const lines=['lattice fcc 3.615','region box block '+size,'create_box 1 box']
 if(indent)lines.push('region sample block INF INF INF INF 0 8','create_atoms 1 region sample')
 else if(multi){
  for(const [i,u,v] of [[0,1,0],[1,4,1],[2,3,-1],[3,1,1]]){
   const x=i%2*6,y=Math.floor(i/2)*6
   lines.push('region grain'+i+' block '+[x,x+6,y,y+6,0,8].join(' ')+' units lattice',
    'lattice fcc 3.615 orient x '+u+' '+v+' 0 orient y '+(-v)+' '+u+' 0 orient z 0 0 1',
    'create_atoms 1 region grain'+i,'lattice fcc 3.615')
  }
 }else lines.push('create_atoms 1 box')
 lines.push(...(key==='meam'?['pair_style meam','pair_coeff * * library.meam Cu Cu.meam Cu']:
  ['pair_style eam/alloy','pair_coeff * * CuNi.eam.alloy Cu']),'mass 1 63.546')
 if(multi)lines.push('delete_atoms overlap 2.1 all all','minimize 1e-6 1e-5 200 2000','reset_timestep 0')
 if(indent)lines.push('region base block INF INF INF INF INF 1','group fixed region base','group mobile subtract all fixed')
 const integrator=indent?['velocity fixed set 0 0 0','fix integrate mobile nve','variable tip equal 37.0-0.012*step',
   'fix tip mobile indent 10 sphere 21.69 21.69 v_tip 7.0 units box','thermo_style custom step temp pe f_tip[3]']:
  heat?['fix integrate all nve',
   'compute slices all chunk/atom bin/1d x lower 0.05 units reduced','fix temps all ave/chunk 10 10 100 slices temp file profile.dat',
   'fix swap all thermal/conductivity 10 x 20','thermo_style custom step temp pe f_swap']:undefined
 return {elements:'Cu',lines,integrator}
}
export const decks={
 graphene:['グラフェン · REBO','MANYBODY',['CH.rebo'],carbon],
 cnt:['(12,0) CNT · AIREBO','MANYBODY',['CH.airebo'],carbon],
 bilayer:['二層グラフェン · REBO + KC/z','MANYBODY + INTERLAYER',['CH.rebo','CC.KC'],carbon],
 bn:['h-BN · Tersoff','MANYBODY',['BNC.tersoff'],carbon],
 gan:['3C-GaN · Tersoff','MANYBODY',['GaN.tersoff'],gan],
 meam:['Cu · MEAM','MEAM',['library.meam','Cu.meam'],copper],
 grains:['Cu 多結晶 · EAM','MANYBODY',['CuNi.eam.alloy'],copper],
 heat:['Cu 熱輸送 · EAM','MANYBODY + MISC',['CuNi.eam.alloy'],copper,'profile.dat'],
 indent:['Cu 押込み · EAM','MANYBODY + EXTRA-FIX',['CuNi.eam.alloy'],copper,'f_tip[3]'],
 spin:['Fe スピン格子 · EAM + 交換相互作用','MANYBODY + SPIN',['Fe_mm.eam.fs'],iron,'c_mag[4]'],
 water:['水 · SPC/E','MOLECULE + RIGID + KSPACE',[],water],
 chains:['高分子鎖 · Kremer–Grest','MOLECULE + EXTRA-COMPUTE',[],chains,'gyration.dat'],
 methane:['CH₄ + O₂ · ReaxFF','REAXFF + QEQ',['ffield.reax.cho'],methane,'bonds.dat']
}
export function deck(key,config){
 const {units='metal',style='atomic',boundary='p p p',T=300,dt=.0005,lines,elements,dump='',integrator}=decks[key][3](key,config)
 const steps=config?.p.steps??500
 return ['# Bussei MD | '+key+' | '+decks[key][1],'units '+units,'atom_style '+style,'atom_modify map array','boundary '+boundary,
  ...lines,'timestep '+dt,T?'velocity all create '+T+' '+(config?1+config.p.seed%899999999:82365)+' mom yes dist gaussian':'velocity all set 0 0 0',
  'thermo 50',...(integrator??['fix integrate all nvt temp '+T+' '+T+' '+100*dt]),
  'dump traj all custom '+(config?Math.ceil(steps/100):20)+' '+key+'.dump id type xu yu zu'+(elements?' element':'')+dump,
  'dump_modify traj sort id'+(elements?' element '+elements:''),'run '+steps,''].join('\n')
}
