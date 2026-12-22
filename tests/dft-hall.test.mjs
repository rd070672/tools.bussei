import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {defaults,calculate,series} from '../.vitepress/theme/tools/dft/scf.mjs'
import {cell,fields,basis} from '../.vitepress/theme/tools/dft/crystal.mjs'
import {transport,kuboDC} from '../.vitepress/theme/tools/dft/response.mjs'
import {problem} from '../.vitepress/theme/tools/dft/analysis.mjs'
import {dirac,scan,wpout} from '../.vitepress/theme/tools/dft/hall.mjs'
import {parseTB,unit,berryAt,integrateTB} from '../.vitepress/theme/tools/dft/wannier.mjs'
import {sample,surface} from '../.vitepress/theme/tools/dft/surface.mjs'
const close=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
const wasm=new WebAssembly.Module(fs.readFileSync('.vitepress/theme/tools/dft/pw.wasm'))
test('Variational Si energies, no mid-gap surface, nonzero valence speeds',()=>{
 const r=calculate(wasm,defaults())
 assert.ok(r.converged&&r.history[0].energy>r.step.energy+1)
 const g=sample(r)
 assert.equal(surface(g,0).length,0)
 const v=surface(g,Math.max(...g.bands.filter(x=>x.max<0).map(x=>x.max))-.1)
 assert.ok(v.length&&v.every(x=>Number.isFinite(x.speed))&&v.some(x=>x.speed>100))
})
test('Boltzmann and KG directional means match trace, cubic stars restore equality',()=>{
 const r=calculate(wasm,{...defaults('Al'),mesh:3})
 for(const f of [i=>transport(r,300,10,0,i)[0],i=>kuboDC(r,300,.08,i)(0)[0]]){
   assert.ok(f(-1)>0)
   for(const i of [0,1,2])close(f(i)/f(-1),1)
 }
 const t={volume:10,step:{mu:0},levels:[{e:0,w:1,v2:7,axes:[10,10,1]}]}
 close(transport(t,300,10,0,0)[0]/transport(t,300,10,0,2)[0],10)
})
test('VCA composes operators at a single site and includes the end point',()=>{
 const p={...defaults('FeCo'),task:'alloy'}
 assert.equal(series(p).length,21)
 assert.equal(series({...p,stepCo:1}).length,101)
 assert.deepEqual(series({...p,co:94,stepCo:4}).map(q=>q.co),[94,98,100])
 assert.equal(problem({...p,stepCo:0}),'input')
 const cells=[0,30,100].map(co=>cell({...p,co}))
 close(cells[1].ne,16.3)
 const f=cells.map(c=>fields(c,12).ionic)
 const b=cells.map(c=>basis(c,[.1,.2,.3],12,16))
 for(const i of [0,1,5,12]){
   close(f[1][i],.7*f[0][i]+.3*f[2][i])
   const v=b.map(({beta,betaH,size,count})=>{
     let y=0
     for(let j=0;j<count;j++)y+=beta[j*size+i]*betaH[j*size+1]
     return y
   })
   close(v[1],.7*v[0]+.3*v[2])
 }
})
test('Article thermal integral, Mott sign and Dirac mass reversal',()=>{
 const r=scan({mode:'model',temperature:300})
 close(r[120][3],1.973,.001)
 close(r[120][4],4.445,.001)
 close(r[100][3],0)
 const f=reverse=>scan({mode:'dirac',temperature:0},dirac({gap:25,spacing:5,mesh:64,reverse}))[100][1]
 assert.ok(f(false)<0)
 close(f(true),-f(false))
 assert.deepEqual(wpout('AHC (S/cm)   x   y  z\n ========== 2.4602 -2.4602 574.2950'),[[2.4602,-2.4602,574.295]])
 assert.throws(()=>wpout('invalid'))
})
// Two-band lattice Dirac model: sin x, sin y, -1+cos x+cos y.
function toy(){
 const rows=['TB','1 0 0','0 1 0','0 0 1','2','5','1 1 1 1 1']
 for(const pos of [false,true])for(const [x,y] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){
  rows.push('',x+' '+y+' 0')
  for(const [i,j] of [[1,1],[2,1],[1,2],[2,2]]){
   const v=i===j?[(i===1?1:-1)*(x||y?.5:-1),0]:[(i===1?-1:1)*y/2,-x/2]
   rows.push([i,j,...(pos?[0,0,0,0,0,0]:v)].join(' '))
  }
 }
 return rows.join('\n')
}
test('Wannier TB interpolation reproduces analytic curvature and quantized sheet response',()=>{
 const model=parseTB(toy())
 for(const k of [[0,0,0],[.153,.24,.2],[.5,.5,.1]]){
   const [x,y]=k.map(v=>Math.cos(v*2*Math.PI)),energy=Math.sqrt(3-2*x-2*y+2*x*y)
   const [[e,o]]=berryAt(model,k).sort((a,b)=>a[0]-b[0])
   close(e,-energy);close(o,(x+y-x*y)/(2*energy**3))
 }
 const rows=integrateTB(model,20,0)
 close(rows.filter(([e])=>e<0).reduce((s,r)=>s+r[1],0)/unit,-1/(2*Math.PI))
 assert.throws(()=>parseTB(toy().slice(0,-14)))
})
test('Position matrix curl and mixed terms enter with their physical sign',()=>{
 const model=parseTB(toy())
 for(const {a,R:[x,y]} of model.blocks){
  if(!x&&!y){a[12]=1;a[20]=1}
  if(x)a[5]=-x/2
 }
 // Lower state at Γ is the second orbital. Mixed term -1, curl 0.
 const [[,o]]=berryAt(model,[0,0,0]).sort((a,b)=>a[0]-b[0])
 close(o,-.5)
 close(berryAt(model,[0,0,0]).reduce((s,r)=>s+r[1],0),1)
})
