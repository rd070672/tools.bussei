import {test} from 'node:test'
import assert from 'node:assert/strict'
import {waves,waveDefault,waveGrid,c,eps0,z0} from '../.vitepress/theme/tools/em/wave-models.mjs'
import {fields,fieldDefault,fieldGrid} from '../.vitepress/theme/tools/em/field-models.mjs'
import {controls,validate} from '../.vitepress/theme/tools/em/controls.mjs'
import {rt,spectrum,probeSpectrum} from '../.vitepress/theme/tools/em/spectra.mjs'
import {propagate} from '../.vitepress/theme/tools/em/fdtd.mjs'
import {fem} from '../.vitepress/theme/tools/em/fem.mjs'

const close=(x,expected,tol=1e-7)=>assert.ok(Math.abs(x-expected)<=tol*Math.max(1e-20,Math.abs(expected)),x+' vs '+expected)
const check=result=>{
 assert.ok(Object.values(result.metrics).every(Number.isFinite))
 for(const row of Object.values(result.values||{}))assert.ok(row.every(Number.isFinite))
}
test('four modes per tool, every default passes validation and builds a grid',()=>{
 for(const [menu,defaults,make] of [[waves,waveDefault,waveGrid],[fields,fieldDefault,fieldGrid]]){
  assert.equal(Object.keys(menu).length,4)
  for(const [mode,[,models]] of Object.entries(menu))for(const key of Object.keys(models)){
   const p=defaults(mode,key)
   validate(p)
   const ids=controls(p).flat()
   assert.equal(new Set(ids).size,ids.length)
   const grid=make(p)
   assert.equal(grid.n*grid.h,grid.tag.length)
   if(menu===fields)check(fem({...p,n:48}))
  }
 }
 assert.throws(()=>validate({...waveDefault(),steps:1}))
 assert.throws(()=>validate({...fieldDefault(),n:47}))
 assert.throws(()=>validate({...fieldDefault('static','iron'),muModel:'bh',bh:[[0,0],[2,1],[1,3]]}))
})
test('FDTD halves automatic runs for all presets and preserves manual step counts',()=>{
 const exceptions={film:2350,multi:2350,coat:3000,mirror:3800,absorber:3700,shield:1850,cavity:1850,ring:2200}
 for(const mode in waves)for(const model of Object.keys(waves[mode][1])){
  const p=waveDefault(mode,model),g=waveGrid(p)
  assert.equal(p.steps,0)
  assert.equal(g.steps,exceptions[model]??1500,model)
  const manual=waveGrid({...p,steps:50000})
  assert.equal(manual.steps,50000)
  assert.equal(manual.needed,g.needed)
 }
 assert.equal(waveGrid({...waveDefault(),freq:.01}).steps,25000)
})
test('Fresnel power normalization, quarter-wave AR and passive losses',()=>{
 const p={...waveDefault('layers'),eps:1,sub:2.25}
 close(rt(p,10).R,.04);close(rt(p,10).T,.96)
 const coat={...waveDefault('layers','coat'),thick:c/1e10*1000/(4*1.5)}
 assert.ok(rt(coat,10).R<1e-20)
 for(const model of Object.keys(waves.layers[1])){
  const q=waveDefault('layers',model)
  for(const v of spectrum(q).rows){
   close(v.R+v.A+v.T,1)
   if(q.back==='pec')assert.equal(v.T,0)
  }
 }
 const measured={...p,disp:'measured',measured:[[5,1,0,1,0],[15,3,0,1,0]]}
 validate(measured)
 close(rt(measured,10).R,rt({...p,eps:2},10).R)
 assert.throws(()=>rt(measured,16))
 assert.throws(()=>validate({...measured,end:16}))
 for(const disp of ['magnetic','lorentz','drude','debye']){
  const r=rt({...p,disp},10)
  assert.ok(r.A>0&&r.A<1)
 }
})
test('Yee pulse arrival agrees with c, PML decays, under-runs warn',()=>{
 for(const pol of ['TE','TM']){
  const p={...waveDefault('layers'),n:400,eps:1,pol,signal:'pulse'}
  const g=waveGrid(p),r=propagate(p)
  const predicted=(Math.floor(.78*g.n)-g.src)/.65+4.25*g.period
  close(r.trace.indexOf(Math.max(...r.trace)),predicted,.015)
  assert.ok(r.metrics.tail<.1)
  assert.equal(r.frames.at(-1).step,g.steps)
  assert.ok(g.dt*c<.71*g.dx*.001)
  assert.ok(waveGrid({...p,steps:100}).warnings.length)
 }
})
test('2D Yee examples propagate in both polarizations without non-finite samples',()=>{
 for(const mode of ['wave','guide','pattern'])for(const model of Object.keys(waves[mode][1])){
  const p={...waveDefault(mode,model),steps:300,n:96}
  const r=propagate(p,()=>{},true)
  check(r);assert.ok(r.metrics.peak>0&&r.trace.every(Number.isFinite),model)
 }
})
test('both Yee polarizations give synchronous, forward energy flow in vacuum',()=>{
 for(const pol of ['TE','TM']){
  const p={...waveDefault('layers'),pol,eps:1,steps:1700}
  const {frames}=propagate(p)
  let err=0,total=0
  for(const f of frames.slice(20))for(let j=200;j<400;j++){
   const a=f.main[j],b=f.y[j]*(pol==='TE'?1/z0:-z0)
   err+=(a-b)**2;total+=a*a
   assert.ok(f.x[j]===0)
  }
  assert.ok(Math.sqrt(err/total)<.002)
 }
})
test('probe spectrum uses the Hann coherent gain and omits unresolved peaks',()=>{
 const p=waveDefault(),dt=1e-12
 const signal=Float64Array.from({length:2001},(_,j)=>3*Math.sin(2*Math.PI*j/100))
 const r=probeSpectrum({...p,signal:'pulse'},signal,dt)
 close(r.best.f,10);close(r.best.amplitude,3)
 close(r.Q,10/(1.44*.5),.02)
 assert.equal(probeSpectrum(p,signal.fill(0),dt).best,null)
 const blocked=propagate({...waveDefault('wave','slit'),n:80,steps:150,probeX:50,probeY:22})
 assert.equal(blocked.metrics.probePeak,0)
 assert.equal(blocked.metrics.peakFrequency,undefined)
 assert.throws(()=>waveGrid({...p,freq:10000}))
 assert.throws(()=>waveGrid({...p,end:500}))
})
test('passive, impedance-matched negative-index layers attenuate without reflection',()=>{
 const a=[-2,.1,-2,.1]
 const p={...waveDefault('layers'),disp:'measured',measured:[[5,...a],[15,...a]]}
 const r=rt(p,10)
 assert.ok(r.R<1e-20)
 close(r.T,Math.exp(-2*.1*2*Math.PI*1e10*p.thick*.001/c))
 close(r.A,1-r.T)
 const q=waveDefault('layers','multi')
 assert.notEqual(q.layers[0].eps,q.eps)
})
test('periodic presets fit the height and put probes downstream; reject invalid apertures',()=>{
 for(const m in waves.pattern[1]){
  const p=waveDefault('pattern',m),g=waveGrid(p)
  close(g.h*g.dx/p.period,5)
  const col=Math.floor(g.n*p.probeX/100)
  assert.ok((col+.5)*g.dx-p.width/2>p.period*p.rows/2)
  for(let j=0;j<g.h;j++)assert.equal(g.tag[j*g.n+col],0)
  assert.ok(waveGrid({...p,period:19}).warnings.length>g.warnings.length)
 }
 assert.throws(()=>waveGrid({...waveDefault('wave','double'),gap:8}))
 assert.throws(()=>waveGrid({...waveDefault('guide','cavity'),diameter:1}))
 assert.throws(()=>waveGrid({...waveDefault('pattern','split'),gap:20}))
 const point={...waveDefault('wave','interface'),source:'point',n:80,steps:200}
 assert.deepEqual(propagate(point).trace,propagate({...point,angle:0}).trace)
 const pec=propagate({...waveDefault(),edge:'pec',n:80,steps:100})
 for(const f of pec.frames)assert.ok(f.main.slice(0,80).every(v=>v===0))
})
test('uniform capacitor, series dielectrics, Ohm law and power balance',()=>{
 const p=fieldDefault('electro'),v=fem(p)
 close(v.metrics.C,eps0*p.eps*p.depth*.001)
 close(v.metrics.maxE,p.voltage/(p.width*.001))
 const q=fieldDefault('electro','dielectric')
 close(fem(q).metrics.C,eps0*q.depth*.001/(.5+.5/q.eps))
 const metal=fieldDefault('current'),u=fem(metal)
 close(u.metrics.R,1/(metal.sigma*metal.depth*.001))
 close(u.metrics.power,metal.voltage*u.metrics.I)
 close(fem({...metal,model:'joint',ratio:.5}).metrics.R,1.5*u.metrics.R)
})
test('coil field, mesh refinement, shield and transformer response',()=>{
 const loop=fieldDefault('static','loop'),s=fem(loop),refined=fem({...loop,n:128})
 close(s.metrics.center,4e-7*Math.PI*loop.turns*loop.current/(loop.diameter*.001),.04)
 close(s.metrics.center,refined.metrics.center,.02)
 const h=fem(fieldDefault('static','helmholtz'))
 assert.ok(h.metrics.uniform<s.metrics.uniform)
 assert.ok(fem(fieldDefault('static','screen')).metrics.shield>1)
 const t=fieldDefault('ac','transformer'),m=fem(t).metrics
 close(m.emf,2*Math.PI*t.freq*m.M*t.current)
 const bh=fem({...fieldDefault('static','iron'),muModel:'bh',bh:[[0,0],[100,.2],[500,.8],[1000,1.1],[2500,1.6]]})
 assert.ok(bh.metrics.residual<1e-5)
})
test('skin depth scaling and insulated sheets',()=>{
 const p=fieldDefault('ac','skin'),s=fem(p)
 close(s.metrics.skin,9.3459,.001)
 close(fem({...p,freq:4*p.freq}).metrics.skin,s.metrics.skin/2)
 assert.ok(fem({...p,model:'laminate'}).metrics.power<s.metrics.power)
 assert.ok(s.values.J[40]*s.values.J[55]<0)
})
test('AC input power equals integrated loss, even when the current varies within cells',()=>{
 for(const model of ['eddy','iron','transformer','heating']){
  const p={...fieldDefault('ac',model),current:2.3,n:48},r=fem(p).metrics
  close(r.power,.5*p.current**2*r.Rac,1e-8)
 }
 const tip=fieldDefault('electro','tip')
 close(fem({...tip,eps:2*tip.eps}).metrics.C,2*fem(tip).metrics.C)
 const sheet={...fieldDefault('ac','skin'),freq:1e6,n:32}
 const result=fem(sheet).metrics
 close(result.power,(sheet.external*.001/(4e-7*Math.PI))**2*sheet.width*sheet.depth*1e-6/(sheet.sigma*result.skin*.001))
 close(result.power,fem({...sheet,n:128}).metrics.power)
})

test('uniform lossless spans reproduce the 1D plane wave through the absorbing strips',()=>{
 for(const pol of ['TE','TM']){
  const common={n:120,steps:320,edge:'periodic',eps:1,mu:1,sigma:0,mat:'air',pol,signal:'pulse'}
  const flat=propagate({...waveDefault('layers'),...common})
  const plane=propagate({...waveDefault(),...common})
  assert.ok(plane.metrics.probePeak>0)
  assert.deepEqual(plane.trace,flat.trace)
  for(let i=0;i<plane.frames.length;i++){
   const at=common.n*Math.floor(.35*common.n)
   for(const key of ['main','x','y']){
    assert.deepEqual(plane.frames[i][key].subarray(at,at+common.n),flat.frames[i][key])
   }
  }
 }
})
