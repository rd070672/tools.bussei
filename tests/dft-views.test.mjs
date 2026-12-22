import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {cell,materials} from '../.vitepress/theme/tools/dft/crystal.mjs'
import {geometry} from '../.vitepress/theme/tools/dft/geometry.mjs'
import {calculate,defaults,plan} from '../.vitepress/theme/tools/dft/scf.mjs'
import {boundary,interpolator,plane,planeCSV,wedge,contours} from '../.vitepress/theme/tools/dft/fermi.mjs'
import {datasets,frequencies,phonons} from '../.vitepress/theme/tools/dft/phonons.mjs'

const close=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
test('Weights of shared atoms and nearest neighbors of conventional and primitive cells',()=>{
  for(const m of Object.keys(materials)){
    const p=defaults(m),c=cell(p)
    for(const primitive of [true,false]){
      const g=geometry(p,primitive)
      const mult=primitive?1:{fcc:4,bcc:2,sc:1,hex:1,rhombo:3}[c.type]
      for(const symbol of new Set(c.atoms.map(a=>a.symbol))){
        close(g.sites.filter(t=>t.symbol===symbol).reduce((s,t)=>s+t.weight,0),c.atoms.filter(t=>t.symbol===symbol).length*mult)
      }
      assert.ok(g.sites.every(t=>t.frac.every(x=>x>=0&&x<=1)))
      assert.equal(g.lines.length,12)
      const distance=m==='PdCoO2'?(primitive ? .1112*17.743/2.83:Math.hypot(1/Math.sqrt(3),(1/6-.1112)*17.743/2.83)):c.type==='hex'?1/Math.sqrt(3):['Si','Ge','Co2MnGeGa','Co2MnGa','Co2MnSi'].includes(m)?Math.sqrt(3)/4:c.type==='bcc'?Math.sqrt(3)/2:c.atoms.length===1?Math.SQRT1_2:.5
      close(g.bonds[0].length,distance)
    }
  }
})
test('Cubic k interpolation preserves constant levels, both spins, symmetry and shifted meshes',()=>{
  for(const material of ['Fe4N','Fe','Si']){
    const p={...defaults(material),mesh:4,spin:true,shift:material==='Fe4N'}
    const {points}=plan(p),levels=[]
    for(const [i,{k}] of points.entries())for(const s of [0,1]){
      levels.push({k,s,band:1,e:3+s},{k,s,band:2,e:4+i})
    }
    const r={p,step:{mu:2},levels,nb:2}, sample=interpolator(r)
    const a=sample(.32,.41,.03),b=sample(-.03,.41,.32)
    close(a[0],1);close(a[2],2);close(a[1],b[1])
    assert.equal(interpolator({...r,p:{...p,mesh:1}}),null)
  }
  assert.deepEqual(boundary('fcc',0)[0],[1,.5])
  assert.deepEqual(boundary('bcc',.6)[0],[.4,.4])
})
test('Frozen-density Al slice shares SCF Γ energies and shows a Fermi crossing',()=>{
  const wasm=new WebAssembly.Module(fs.readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
  const p=defaults('Al'),r=calculate(wasm,p)
  assert.ok(r.converged)
  const route=wedge(p,0,4)
  assert.equal(route.length,15)
  const fine=calculate(wasm,p,()=>{},{density:r.density,route})
  assert.ok(fine.pathError<.001)
  const slice=plane(r,0,4,fine,null),preview=plane(r,0,4,null,interpolator(r))
  close(slice.values[40][0],r.levels[0].e-r.step.mu,.001)
  assert.ok(contours(slice,1,0).length>0&&contours(preview,1,0).length>0)
  assert.equal(planeCSV(slice,r.nb).split('\n').length,1+81*r.nb)
  assert.equal(contours(slice,1,-1000).length,0)
})
test('Phonopy 4.14.0 harmonic reference at Γ, X and a general q with Wang correction',()=>{
  for(const [material,optical,lo,general] of [
    ['Si',15.287177,15.287177,[1.15357,1.286413,2.360199,15.124907,15.161754,15.220186]],
    ['NaCl',5.052726,7.675368,[.636647,.759142,1.223401,5.071563,5.089104,7.506197]],
    ['MgO',11.722986,20.803622,[1.893557,2.130807,3.447265,11.852922,12.019263,20.37425]]
  ]){
    const d=datasets[material],f=frequencies(d,[0,0,0])
    assert.equal(geometry({material,a:d.a,xc:'PBEsol'}).count,8)
    assert.deepEqual(f.slice(0,3),[0,0,0])
    close(f[3],optical);close(f[5],lo)
    close(frequencies(d,[0,0,0],d.mass,false)[5],optical)
    const q=[.1,.06,.08]
    frequencies(d,q).forEach((x,i)=>close(x,general[i]))
    frequencies(d,q.map(x=>-x),d.mass.map(x=>4*x)).forEach((x,i)=>close(x,general[i]/2))
    const points=phonons(material,d.mass,true,32)
    assert.equal(points.length,161)
    assert.equal(points.map(t=>t.label).join(''),'ΓXWKΓL')
    assert.ok(points.every(t=>t.frequencies.length===6&&t.frequencies.every(Number.isFinite)))
  }
  close(frequencies(datasets.Si,[.5,0,.5])[0],3.983135)
  assert.throws(()=>phonons('Si',[0,0],false,8),RangeError)
})
