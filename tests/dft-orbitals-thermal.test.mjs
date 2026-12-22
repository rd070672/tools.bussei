import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {cell,symmetry,bohr} from '../.vitepress/theme/tools/dft/crystal.mjs'
import {calculate,defaults} from '../.vitepress/theme/tools/dft/scf.mjs'
import {projector,bessel,weight,projectionRows,siteOptions} from '../.vitepress/theme/tools/dft/projection.mjs'
import {pdos,pdosRows,fatBands,energyLimits} from '../.vitepress/theme/tools/dft/spectra.mjs'
import {datasets} from '../.vitepress/theme/tools/dft/phonons.mjs'
import {R,phononMesh,phononDOS,thermalAt,thermalSeries} from '../.vitepress/theme/tools/dft/thermal.mjs'
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('A constant plane wave projects to the exact sphere volume in s only',()=>{
  for(const material of ['Fe','Si','Fe4N','MgO']){
    const p=defaults(material),c=cell(p),pr=projector(c,p.cut,symmetry(c))
    const [w]=pr.project([0,0,0],[0],16,[1],1)
    const sites=siteOptions(material,c)
    const volume=4*Math.PI/3*(pr.radius/bohr)**3
    close(weight(w,sites[0].ids,'s'),volume*c.atoms.length/c.volume,1e-12)
    close(weight(w,sites[0].ids,'p'),0)
    close(weight(w,sites[0].ids,'d'),0)
    if(material==='Fe4N')close(weight(w,sites[2].ids,'s'),3*weight(w,sites[3].ids,'s'))
  }
  assert.deepEqual(bessel(0),[1,0,0])
})

test('A wave along z has no px or py, star averaging restores cubic equivalence',()=>{
  const p=defaults('Al'),c=cell(p)
  const wave=ops=>projector(c,p.cut,ops).project([.25,.25,0],[0],16,[1],1)[0]
  const w=wave(),avg=wave(symmetry(c))
  assert.ok(w[3]>0&&w[8]>0)
  for(const m of [1,2,4,5,6,7])close(w[m],0)
  for(const i of [1,2,3])close(avg[i],w[3]/3)
  close(avg[7],w[8]/2);close(avg[8],w[8]/2)
  close(weight(w,[0],'spd'),weight(avg,[0],'spd'))
})

test('An asymmetric energy window aligns spin DOS, projected DOS and the band path',()=>{
  const weights=[.4,.2,0,0,0,0,0,0,0]
  const r={p:{spin:true},nb:1,step:{mu:3},
    levels:[{e:4,w:1,s:0,weights},{e:4,w:1,s:1,weights}],
    dispersion:[{distance:0,energies:[[-9],[14]],weights:[[weights],[weights]]}]}
  assert.deepEqual(energyLimits(r,.2),[-12,11])
  for(const window of [[-8,8],[-2,4],[1,1.1],[-5,-1]]){
    const band=fatBands(r,[0],'split',window,-1)
    const side=pdos(r,[0],'split',.2,window,-1,true)
    const dos=pdos(r,[],'total',.2,window,-1,true)
    assert.equal(dos.tracks.length,2)
    for(const s of [0,1]){
      const pts=dos.tracks[s].points
      assert.deepEqual(pts,side.tracks[s*4].points)
      close(pts[0][0],band.range[0]);close(pts.at(-1)[0],band.range[1])
      for(const [e,v] of pts)close(v,(s?-1:1)*Math.exp(-.5*((e-1)/.2)**2)/(.2*Math.sqrt(2*Math.PI)))
    }
  }
})

test('PDOS integrates to raw projected weights, fat band and CSV stay aligned',()=>{
  const wasm=new WebAssembly.Module(fs.readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
  const result=calculate(wasm,{...defaults('Al'),mesh:2,spin:true,task:'band',segments:2})
  assert.ok(result.converged)
  const g=pdos(result,[0],'split',.2,0,-1,true)
  const csv=pdosRows(g)
  assert.equal(g.tracks.length,8)
  assert.ok(csv.slice(1).every(row=>row.slice(1).every(x=>x>=0)))
  for(const [i,key] of ['s','p','d'].entries()){
    const pts=g.tracks[i+1].points
    const integral=pts.reduce((s,x)=>s+x[1],0)*(pts[1][0]-pts[0][0])
    close(integral,result.levels.filter(x=>!x.s).reduce((s,x)=>s+x.w*weight(x.weights,[0],key),0),1e-5)
  }
  for(const x of result.levels)assert.ok(weight(x.weights,[0],'spd')<=1)
  const bands=fatBands(result,[0],'p',0,-1)
  assert.equal(bands.tracks.length,2*result.nb)
  for(const t of fatBands(result,[0],'split',0,-1).tracks){
    for(const [,,w,parts] of t.points)close(parts.reduce((x,y)=>x+y,0),w)
  }
  for(const t of bands.tracks)assert.ok(t.points.every(([,,w])=>w>=0&&w<=1))
  for(const band of [true,false]){
    const rows=projectionRows(result,band)
    assert.ok(rows.every(row=>row.length===rows[0].length))
  }
})

test('Phonopy 4.14.0 reference at 300 K, 12³ Γ-centered mesh excluding acoustic Γ',()=>{
  for(const [key,zpe,f,s,cv] of [
    ['Si',11.728067,6.512673,39.595593,39.87944],
    ['NaCl',5.128479,-6.16408,72.525655,47.811199],
    ['MgO',13.987771,10.917983,28.082164,37.262695]
  ]){
    const {modes,irreducible}=phononMesh(key,datasets[key].mass,key!=='Si',12)
    assert.equal(irreducible,72)
    const a=thermalAt(modes,300)
    for(const [v,expected] of [[a.zpe,zpe],[a.f,f],[a.s,s],[a.cv,cv]])close(v,expected,.0005)
    close(a.u-300*a.s/1000,a.f)
    const zero=thermalAt(modes,0)
    close(zero.cv,0);close(zero.s,0);close(zero.u,zero.f);close(zero.f,a.zpe)
    const count=6-3/12**3
    close(thermalAt(modes,1e8).cv,count*R,1e-6)
    for(const scale of [1,33.3564095198152]){
      const y=phononDOS(modes,.2,scale)
      const area=y.slice(1).reduce((s,[,v],i)=>s+(v+y[i][1])/2,0)*y[1][0]
      close(area,count,1e-6)
    }
    const rows=thermalSeries(modes,20,123,20)
    assert.equal(rows.at(-1).T,123)
    assert.ok(rows.every(row=>row.cv>=0&&row.s>=0))
    assert.throws(()=>thermalSeries(modes,0,3000,1),RangeError)
  }
})
