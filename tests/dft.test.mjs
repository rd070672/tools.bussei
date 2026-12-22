import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {cell,symmetry,mesh,fields,basis,ewald,materials,path} from '../.vitepress/theme/tools/dft/crystal.mjs'
import {calculate,defaults,plan,series,equilibrium} from '../.vitepress/theme/tools/dft/scf.mjs'
import {problem,edges,dos,csv,slice} from '../.vitepress/theme/tools/dft/analysis.mjs'

const wasm=new WebAssembly.Module(fs.readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
const close=(x,y,t=1e-8)=>assert.ok(Math.abs(x-y)<t,x+' vs '+y)

test('Spin XC energy density and derivatives agree with PySCF 2.15.1 / Libxc',()=>{
  const w=new WebAssembly.Instance(wasm,{env:Math}).exports
  w.reset()
  const p=w.buffer(5),q=w.buffer(6)
  // spin gradients (.1,.02,.03) and (-.03,.04,.01)
  new Float64Array(w.memory.buffer,p,5).set([.08,.03,.0113,.0026,.0101])
  const expected=[
    [-.04625466057183285,-.5817829400827355,-.4683533636672438,0,0,0],
    [-.047432555449038884,-.5730347684029756,-.44593009060089916,-.02739663634214233,.12457075214207769,-.21790153354421465]
  ]
  expected.forEach((ref,i)=>{
    w.pointXC(p,q,i)
    const [a,b,c,d,e,f]=new Float64Array(w.memory.buffer,q,6)
    ;[a,b,c,d+f,2*f,e+f].forEach((v,j)=>close(v,ref[j],1e-11))
  })
})

test('GTH-PBE matrix elements and Ewald sums match PySCF periodic cells',()=>{
  // PySCF pbc.gto.pseudo.pp, G = [000,100,21-1,111] in primitive reciprocal units
  for(const [symbol,e,local,nonlocal] of [
    ['Si',-8.397925287536836,[-.026236351,-.249279184,0,.249279184],[.243972626,.149891036,0,-.149891036,.226645957,.085894974,0,.102424406,.068028362,.226645957]],
    ['Fe',-86.00918494672457,[.22018029,-.74205827,-.05360519,-.03375903],[.00760652,.01612652,.03507681,.03711239,.00202743,.00924427,.01406279,-.0246728,-.00201328,-.03105171]]
  ]){
    const p=defaults(symbol),c=cell(p),n=24
    close(ewald(c),e)
    const {ionic}=fields(c,n),b=basis(c,[0,0,0],60,n)
    const ids=[0,n*n,2*n*n+2*n-1,n*n+n+1]
    let j=0
    for(const [i,id] of ids.entries()){
      close(ionic[id],local[i])
      for(const jd of ids.slice(i)){
        let value=0
        for(let m=0;m<b.count;m++)value+=b.beta[b.indices.indexOf(id)+m*b.size]*b.betaH[b.indices.indexOf(jd)+m*b.size]
        close(value,nonlocal[j++])
      }
    }
  }
})

test('Every preset has two compatible pseudopotential sets and normalized stars',()=>{
  for(const material of Object.keys(materials))for(const xc of ['PBE','LDA']){
    const p={...defaults(material),xc}
    assert.equal(problem(p),'')
    const {c,n}=plan(p),ops=symmetry(c)
    assert.equal(ops.length,c.type==='rhombo'?12:c.type==='hex'?1:48)
    assert.ok(c.atoms.every(x=>x.name.startsWith(xc==='LDA'?'GTH-PADE':'GTH-PBE')))
    for(const k of [2,3,4,6])close(mesh(k,ops).reduce((x,t)=>x+t.weight,0),1)
    assert.ok(ops.every(o=>o.shift.every((t,i)=>Number.isInteger(t*(Array.isArray(n)?n[i]:n)))))
    assert.equal(path(c,4).length,c.type==='hex'?29:21)
  }
  const nitride={...defaults('Fe4N'),mesh:2,shift:true}
  assert.deepEqual(plan(nitride).points,[{k:[.25,.25,.25],weight:1}])
  assert.equal(plan({...nitride,shift:false}).points.length,4)
  assert.equal(plan({...nitride,mesh:4}).points.length,4)
  assert.equal(problem({...nitride,mesh:8,cut:160}),'memory')
  assert.equal(problem({...defaults(),a:''}),'a')
})

test('Si band path, density normalization, energy, occupations and DOS',()=>{
  // Fixed 16 Ry reference, independent of changes to the UI presets.
  const r=calculate(wasm,{...defaults(),cut:16,mesh:2,task:'band',segments:2})
  assert.ok(r.converged)
  close(r.step.energy,-211.4482144,.0002)
  close(r.density.reduce((s,t)=>s+t,0)*r.volume/r.n**3,r.ne)
  close(r.levels.reduce((s,t)=>s+t.w*t.occ,0),r.ne)
  assert.ok(r.step.err<.001&&r.step.tail<1e-4)
  assert.ok(edges(r).gap>0)
  assert.ok(edges(r).direct>edges(r).gap)
  assert.equal(r.dispersion.length,11)
  assert.deepEqual(r.dispersion[0].energies,r.dispersion[8].energies)
  close(r.dispersion[0].energies[0][0],r.levels[0].e,.001)
  assert.equal(csv('band',r,[r],.2).length,1+11*r.nb)
  const d=dos(r,.2)
  close(d.reduce((s,[,x])=>s+x,0)*(d[1][0]-d[0][0]),2*r.nb,1e-4)
  assert.equal(slice(r,2,0,false).px[0],r.density[0])
})
test('Spin symmetry, finite iteration cap and no band extrapolation after failure',()=>{
  const p={...defaults('Al'),mesh:1,xc:'LDA',spin:true,moment:0}
  const r=calculate(wasm,p)
  assert.ok(r.converged)
  close(r.step.moment,0)
  assert.ok(slice(r,1,.5,true).px.every(x=>Math.abs(x)<1e-9))
  const failed=calculate(wasm,{...p,task:'band',iterations:2})
  assert.ok(!failed.converged)
  assert.equal(failed.dispersion.length,0)
})
test('Equilibrium uses an interior three-point fit in volume and rejects unconverged data',()=>{
  const cfg={...defaults(),task:'volume'}
  const target=cell(cfg).volume
  const rows=series(cfg).map(p=>({p,volume:cell(p).volume,step:{free:(cell(p).volume-target)**2},converged:true}))
  close(equilibrium(rows).a,cfg.a)
  rows[0].converged=false
  assert.equal(equilibrium(rows),null)
  assert.equal(equilibrium(rows.slice(2)),null)
  assert.ok(series(cfg).every(x=>x.xc===cfg.xc))
})
