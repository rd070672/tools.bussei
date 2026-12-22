import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cutoffEV,cutoffRy,problem,csv} from '../.vitepress/theme/tools/dft/analysis.mjs'
import {calculate,defaults} from '../.vitepress/theme/tools/dft/scf.mjs'
import {datasets,dielectric} from '../.vitepress/theme/tools/dft/phonons.mjs'
import {fatBands} from '../.vitepress/theme/tools/dft/spectra.mjs'

test('eV cutoff preserves presets, precision and solver limits in Ry',()=>{
  assert.equal(cutoffEV(48),653.073)
  for(const ry of [8,16,24,48,100,160])assert.equal(cutoffRy(cutoffEV(ry)),ry)
  assert.equal(problem({...defaults(),cut:cutoffRy(500.15)}),'')
  assert.equal(problem({...defaults('Cu'),cut:cutoffRy(4000)}),'')
  for(const ev of [0,108,4001,NaN,''])assert.equal(problem({...defaults(),cut:cutoffRy(ev)}),'input')
})

test('Fixed-density band path preserves the SCF and recovers band and orbital data',()=>{
  const wasm=new WebAssembly.Module(readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
  const p={...defaults(),mesh:2,segments:2},r=calculate(wasm,p)
  assert.ok(r.converged)
  assert.equal(r.dispersion.length,0)
  const fixed={density:r.density,band:true}
  const path=calculate(wasm,p,d=>assert.equal(d.stage,'band'),fixed)
  const check=calculate(wasm,{...p,task:'band'})
  assert.equal(path.dispersion.length,11)
  path.dispersion.forEach((point,i)=>{
    assert.equal(point.weights[0].length,r.nb)
    point.energies[0].forEach((e,j)=>assert.ok(Math.abs(e-check.dispersion[i].energies[0][j])<1e-4))
  })
  const result={...r,...path}
  assert.equal(fatBands(result,[0],'p',[-8,8],-1).tracks.length,r.nb)
  assert.equal(csv('band',result).length,11*r.nb+1)
  assert.throws(()=>calculate(wasm,{...p,segments:0},()=>{},fixed),/input/)
})

test('Born charges, optical splitting and macroscopic polarization of cubic cells',()=>{
  const si=dielectric(datasets.Si),mg=dielectric(datasets.MgO)
  assert.equal(si.ionic,0)
  assert.equal(si.epsilon,si.high)
  assert.ok(mg.lo>mg.to)
  assert.ok(Math.abs(mg.epsilon-10.20867)<1e-4)
  assert.ok(Math.abs(mg.epsilon-dielectric(datasets.MgO,[18,25]).epsilon)<1e-8)
  assert.equal(mg.rows[100].total,0)
  const row=mg.rows[110]
  assert.equal(row.total,-mg.rows[90].total)
  assert.ok(Math.abs(row.total-row.ionic-row.electronic)<1e-16)
  assert.ok(Math.abs(mg.alpha*1e7/(mg.volume*1e-30*row.total)-1)<1e-12)
})
