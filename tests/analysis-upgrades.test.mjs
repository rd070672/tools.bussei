import {test} from 'node:test'
import assert from 'node:assert/strict'
import {connect,matchAtoms,distances} from '../.vitepress/theme/tools/neb/images.mjs'
import {parse,displacement} from '../.vitepress/theme/tools/trajectory.mjs'
import {diffusion} from '../.vitepress/theme/tools/trajectory-metrics.mjs'
import {extractCluster,jumps,localEvents} from '../.vitepress/theme/tools/local-cluster.mjs'
import {simulation} from '../.vitepress/theme/tools/md/engine.mjs'
import {defaults} from '../.vitepress/theme/tools/md/presets.mjs'
import {inspection,dump,xyz} from '../.vitepress/theme/tools/md/outputs.mjs'
import {powder} from '../src/public/tools/crystal/powder.mjs'
import {precision} from '../src/public/tools/crystal/rietveld.mjs'
import {latticeFilter} from '../src/public/tools/crystal/diffraction.mjs'
import {domains} from '../.vitepress/theme/tools/domain-spectrum.mjs'
import {wallCenter} from '../.vitepress/theme/tools/magnetics.mjs'
import {kinetics} from '../.vitepress/theme/tools/kinetics.mjs'
import {propagate} from '../.vitepress/theme/tools/em/fdtd.mjs'
import {waveDefault} from '../.vitepress/theme/tools/em/wave-models.mjs'

test('NEB detects collisions between nodes and suggests a reversible correspondence',()=>{
 const model=xs=>({base:[[11,0,0],[0,4,0],[0,0,4]],atoms:xs.map(x=>({s:'O',p:[x/11,.5,.5]}))})
 const a=model([2,7]),b=model([7.1,2.1])
 assert.throws(()=>connect(a,b,8),/4～5/)
 const {image,indices}=matchAtoms(a,b)
 assert.deepEqual(indices,[1,0])
 const {images}=connect(a,image,8)
 assert.ok(Math.abs(distances(images).at(-1)-Math.sqrt(.02))<1e-10)
 assert.deepEqual(b,model([7.1,2.1]))
})
test('image flags survive a long hop and local extraction',()=>{
 const frame=(t,cols,x)=>['ITEM: TIMESTEP',t,'ITEM: NUMBER OF ATOMS',2,'ITEM: BOX BOUNDS pp pp pp','0 10','0 10','0 10','ITEM: ATOMS id element '+cols,'1 Ge 3 1 1 0 0 0','2 Te '+x].join('\n')
 const cols='x y z ix iy iz'
 const frames=parse(frame(0,cols,'4 1 1 0 0 0')+'\n'+frame(1,cols,'1 1 1 1 0 0'))
 assert.equal(displacement(frames,null,0,'Te')[1].msd,49)
 assert.equal(localEvents(frames,1,2)[0].dr,7)
 assert.deepEqual(jumps(frames,6).map(e=>[e.i,e.atom,e.dr]),[[1,1,7]])
 assert.deepEqual(jumps(frames,8),[])
 assert.equal(extractCluster(frames,[{i:0},{i:1}],{center:0,radius:2,gap:5}).positions[1][1][0],8)
 assert.throws(()=>parse(frame(0,'x y z ix','4 1 1 0')),/3列/)
 assert.equal(parse(frame(0,'xu yu zu ix iy iz','11 1 1 1 0 0'))[0].atoms[1].r[0],11)
})
test('MD dump retains elements and the handoff reproduces the MD MSD',()=>{
 const p={...defaults('motion','Ar'),ensemble:'NVT',steps:20,dim:3}
 const s=simulation(p),a=s.frame()
 s.advance(20)
 const b=s.frame(),frames=inspection(p,s.meta,[a,b],1).frames
 const msd=displacement(frames,null,0,'',{drift:true,moving:true,affine:true})[1].msd
 assert.ok(Math.abs(msd-b.stats.msd)<1e-12)
 assert.equal(parse(dump(s.meta,[a,b]))[0].atoms[0].el,'Ar')
})
test('XRD tails survive window changes without adding out-of-window ticks',()=>{
 const model={base:[[2.866,0,0],[0,2.866,0],[0,0,2.866]],atoms:[{s:'Fe',p:[0,0,0]},{s:'Fe',p:[.5,.5,.5]}]}
 const p={wave:1.5406,low:44.8,high:90,width:.4}
 const r=powder(model,p)
 assert.ok(r.curve[0]>0&&r.lines.every(a=>a.angle>=44.8))
 assert.ok(powder(model,{...p,strain:.1,size:50}).lines[0].fwhm>.4)
})
test('frequency filtering and domain length recover eight-cell stripes',()=>{
 const a=Float64Array.from({length:32*32},(_,i)=>Math.cos(i*Math.PI/4))
 const {filtered}=latticeFilter(a,32,32,.12,.13)
 assert.ok(filtered.every((v,i)=>Math.abs(v-a[i])<1e-10))
 assert.ok(Math.abs(domains(a,32).spacing-8)<1e-10)
 assert.equal(domains(a.fill(1),32).spacing,null)
})
test('uncertainties reject singular correlations and preserve interval selections',()=>{
 assert.equal(precision([[1,2],[1,2]],1),null)
 assert.deepEqual(precision([[1,0],[0,2]],4).sd,[2,1])
 const fit=kinetics({iso:true,percent:true,lo:2,data:'1 10\n2 25\n3 50\n4 65'})
 assert.equal(fit.points.length,3)
 assert.ok(fit.interval[0]<fit.rows[0][1]&&fit.interval[1]>fit.rows[0][1])
})
test('wall position requires a unique transverse zero crossing',()=>{
 const g={nx:4,dx:2,cells:Array.from({length:4},(_,i)=>({i}))}
 assert.equal(wallCenter(g,[1,1,-1,-1].flatMap(x=>[x,0,0]),0),0)
 assert.equal(wallCenter(g,[1,-1,1,-1].flatMap(x=>[x,0,0]),0),null)
})
test('independent pulse flux and Ohmic dissipation close the energy budget',()=>{
 for(const sigma of [0,3]){
  const {energyBudget:b}=propagate({...waveDefault('layers'),signal:'pulse',sigma,n:300},undefined,true)
  assert.ok(Math.abs(b.residual)<.002)
  assert.equal(b.A>0,sigma>0)
 }
})

test('diffusion regression uses residual degrees of freedom and time units',()=>{
 const {D,seD}=diffusion([[0,0],[1,4],[2,6]],0,2,3)
 assert.ok(Math.abs(D-5e-9)<1e-18)
 assert.ok(Math.abs(seD-1e-8/6/Math.sqrt(3))<1e-18)
})

test('MSD, local events and jump search follow one image in a moving LAMMPS box',()=>{
 const frame=(step,lo,hi,x)=>['ITEM: TIMESTEP',step,'ITEM: NUMBER OF ATOMS',1,'ITEM: BOX BOUNDS pp pp pp',
  lo+' '+hi,'0 10','0 10','ITEM: ATOMS id element xs ys zs','1 Te '+x+' 0 0'].join('\n')
 const frames=parse([frame(0,10,20,.75),frame(1,10,22,.75),frame(2,12,24,.75),
  frame(3,12,24,.125),frame(4,12,28,.125)].join('\n'))
 const raw=displacement(frames)
 assert.deepEqual(raw.map(v=>v.delta[0][0]),[0,1.5,3.5,8,12.5])
 assert.deepEqual(localEvents(frames,0,2).map(e=>e.dr),[1.5,2,4.5,4.5])
 assert.deepEqual(jumps(frames,2).map(e=>e.i),[3,4,2])
 assert.deepEqual(displacement(frames,null,0,'',{affine:true}).map(v=>v.delta[0][0]),[0,0,0,4.5,6])
 assert.equal(displacement(frames,null,2,'',{affine:true})[0].msd,0)
})
test('MD extended XYZ retains the same mass and mobile selection as direct handoff',()=>{
 const p={...defaults('motion','Ar'),dim:3,dt:1}
 const meta={periodic:true,spacing:2,types:[0,0,0,0],masses:[1,3,1,2],groups:[0,0,1,2]}
 const frames=[0,1].map(step=>({step,time:step/1000,L:[20,20,20],r:[0,1,1,3+2*step,1,1,6,1,1,9+step,1,1]}))
 const parsed=parse(xyz(p,meta,frames))
 assert.deepEqual(parsed[1].atoms,inspection(p,meta,frames,1).frames[1].atoms)
 assert.equal(displacement(parsed,null,0,'',{drift:true,moving:true})[1].msd,1.25)
 assert.throws(()=>parse(xyz(p,meta,frames).replace('Ar 0 1 1 1 0','Ar 0 1 1 0 0')),/質量/)
})
