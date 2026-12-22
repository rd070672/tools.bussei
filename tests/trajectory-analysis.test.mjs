import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {growth,matchTe,teCut,teFrame} from '../.vitepress/theme/tools/trajectory-gst.mjs'
import cache from '../.vitepress/theme/tools/gst225-ptm.json' with {type:'json'}
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {demo,examples,parse,analyze,displacement} from '../.vitepress/theme/tools/trajectory.mjs'
import {diffusion,order,shell,strain,structureFactor} from '../.vitepress/theme/tools/trajectory-metrics.mjs'
import {ptm,identify,grains} from '../.vitepress/theme/tools/trajectory-ptm.mjs'
import {rotate} from '../.vitepress/theme/tools/polytope.mjs'
import {inspection,xyz} from '../.vitepress/theme/tools/md/outputs.mjs'
import {defaults} from '../.vitepress/theme/tools/md/presets.mjs'
import {simulation} from '../.vitepress/theme/tools/md/engine.mjs'

function close(a,b,tol=1e-8){assert.ok(Math.abs(a-b)<tol,a+' != '+b)}
test('GST225 excerpt retains ordering and the change in mean Q4',()=>{
 const frames=parse(readFileSync(new URL('../src/public/tools/gst225.xyz',import.meta.url),'utf8'))
 assert.equal(frames.length,241)
 assert.equal(frames.at(-1).step,60000)
 assert.ok(frames.every((f,i)=>f.sample&&f.step===250*i&&!f.L&&f.time===undefined))
 const first=frames[0].atoms
 assert.deepEqual(['Ge','Sb','Te'].map(k=>first.filter(a=>a.el===k).length),[70,70,175])
 function q(atoms){
  const {adj}=analyze(atoms,null,3.5)
  const values=adj.flatMap((s,i)=>s.size<3?[]:[order(shell(atoms,null,i,s))[0]])
  return values.reduce((s,v)=>s+v,0)/values.length
 }
 close(q(first),.58077413)
 close(q(frames.at(-1).atoms),.68288467)
})
test('GST225 Te template cache follows the supplied nonperiodic XYZ and its original atom order',()=>{
 const text=readFileSync(new URL('../src/public/tools/gst225.xyz',import.meta.url),'utf8').replaceAll('\r\n','\n')
 const frames=parse(text)
 assert.equal(cache.sha256,createHash('sha256').update(text).digest('hex'))
 assert.equal(cache.teCut,teCut)
 assert.equal(cache.rows.length,frames.length)
 const {data,first,peak}=growth(frames,cache.rows,.12)
 for(const t of [0,62,119,120,180,200,220,240])assert.deepEqual(matchTe(frames[t].atoms,ptm),cache.rows[t])
 for(const [t,row] of data.entries()){
  assert.equal(row.classified+row.counts.Other,175)
  assert.ok(row.largest<=row.classified)
  for(const [i,a] of frames[t].atoms.entries())assert.equal(row.labels[i]==='Excluded',a.el!=='Te')
 }
 assert.equal(first,119)
 assert.equal(peak,220)
 assert.deepEqual([0,119,120,180,200,220].map(i=>data[i].largest),[0,3,1,6,15,24])
 assert.deepEqual(data[240].counts,{BCC:0,FCC:24,HCP:2,Other:149})
 assert.equal(growth(frames,cache.rows,.15).first,91)
})
test('Connected regions require the same type and proximity, including indirect links',()=>{
 const atoms=[0,8,4,9,20].map(x=>({el:'Te',r:[x,0,0]}))
 const types=['FCC','FCC','FCC','HCP','BCC']
 const row=teFrame(atoms,types.map((k,i)=>[i,k,.12]),.12)
 assert.deepEqual([...row.size],[3,3,3,1,1])
 assert.equal(row.largest,3)
})
test('Extended XYZ columns, changing cell, reordered IDs, MSD reference and ps',()=>{
 const block=(L,t,rows)=>'2\nLattice="'+L+' 0 0 0 10 0 0 0 10" Properties=id:I:1:species:S:1:pos:R:3 time_ps='+t+'\n'+rows
 const frames=parse(block(10,0,'1 Ge 9 0 0\n2 Sb 3 4 0')+'\n'+block(11,.1,'2 Sb 3 4 0\n1 Ge 1 0 0'))
 assert.equal(frames[1].time,.1)
 assert.equal(frames[1].atoms[0].el,'Ge')
 assert.equal(frames[1].L[0],11)
 const m=displacement(frames,null,1,'Ge')
 close(m[1].msd,0)
 close(m[0].msd,9)
 assert.throws(()=>parse('2\n\nGe 0 0 0\nSb 1 0 0\n2\n\nSb 1 0 0\nGe 0 0 0'))
})
test('MD handoff retains all NPT frames and unwrapped coordinates',()=>{
 const p={...defaults(),ensemble:'NPT'},sim=simulation(p),a=sim.frame()
 sim.advance(10)
 const b=sim.frame(),rows=[a,b],data=inspection(p,sim.meta,rows,1)
 const parsed=parse(xyz(p,sim.meta,rows))
 assert.equal(data.position,1)
 assert.equal(parsed.length,2)
 assert.equal(parsed[1].time,b.time)
 assert.ok(parsed.every(row=>row.unwrapped))
 close(displacement(parsed)[1].msd,displacement(data.frames)[1].msd)
})
for(const [i,type] of ['FCC','BCC','HCP'].entries())test('PTM and grain symmetry '+type,()=>{
 const {atoms,L}=parse(demo(i))[0],{adj}=analyze(atoms,L,examples[i][1])
 const matches=identify(atoms,L,adj,.12)
 assert.ok(matches.every(m=>m.label===type&&m.rms<1e-7))
 assert.deepEqual(grains(matches,adj).sizes,[atoms.length])
 const vectors=shell(atoms,L,0,adj[0])
 if(!i){
  const [q4,q6]=order(vectors)
  close(q4,.19094065);close(q6,.57452426)
 }
 assert.equal(ptm(vectors.map(v=>rotate(v,33,71)).reverse()).label,type)
 assert.equal(ptm(vectors,.12,false).label,type)
})
test('Affine strain, nonaffine residual, rank and rigid rotation',()=>{
 const x=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
 const y=x.map(([a,b,c])=>[1.1*a,b,c])
 const v=strain(x,y)
 close(v.d2,0);close(v.E[0][0],.105)
 close(strain(x,x.map(r=>rotate(r,42,19))).shear,0)
 y[0][2]+=.2;close(strain(x,y).d2,.02)
 assert.equal(strain(x.slice(0,4),x.slice(0,4)),null)
 assert.equal(ptm(x).label,'SC')
})
test('Diffusion fit in SI units and finite Debye pair',()=>{
 const rows=[[0,0],[1,6],[2,12],[3,18]]
 close(diffusion(rows,0,3).D,1e-8,1e-15)
 close(diffusion(rows,1,3,2).D,1.5e-8,1e-15)
 assert.equal(diffusion(rows,1,2),null)
 assert.equal(diffusion([[0,2],[1,1],[2,0]],0,2).D,null)
 const sq=structureFactor([{r:[0,0,0]},{r:[1,0,0]}],null)
 close(sq[0][1],2)
 close(sq[10][1],1+Math.sin(.75)/.75,.002)
})
