import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {calculate,defaults,initialize,series,spinSeedSteps} from '../.vitepress/theme/tools/dft/scf.mjs'
import {cell,fields,basis} from '../.vitepress/theme/tools/dft/crystal.mjs'
import {problem,csv} from '../.vitepress/theme/tools/dft/analysis.mjs'
import {increments,alloys} from '../.vitepress/theme/tools/dft/composition.mjs'
import {summaries,overlayDOS,overlayCSV,propertyGraph,widths} from '../.vitepress/theme/tools/dft/alloy.mjs'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b)
const p={...defaults('Co2MnGeGa'),task:'alloy'}
test('Magnetic initialization sets separate populations only for the first eight steps',()=>{
  const input={...p,spin:true,seedMoment:true,ga:50,iterations:10,mesh:1,cut:10,bands:4}
  assert.equal(spinSeedSteps(p),0)
  assert.equal(spinSeedSteps({...input,moment:0}),0)
  assert.equal(spinSeedSteps({...input,spin:false}),0)
  assert.equal(spinSeedSteps({...input,material:'FeCo'}),0)
  assert.equal(problem({...input,iterations:9}),'iterations')
  assert.equal(problem({...input,moment:52.25}),'moment')
  assert.equal(problem(input),'')
  const wasm=new WebAssembly.Module(readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
  const r=calculate(wasm,input)
  assert.equal(r.history.length,10)
  for(const t of r.history.slice(0,8)){
    close(t.moment,input.moment)
    assert.equal(t.mu,null)
    assert.ok(Number.isFinite(t.muUp)&&Number.isFinite(t.muDown))
  }
  for(const t of r.history.slice(8)){
    assert.ok(Number.isFinite(t.mu))
    assert.equal(t.muUp,undefined)
  }
  assert.ok(Math.abs(r.step.moment-input.moment)>.01)
  close(r.levels.reduce((n,x)=>n+x.occ*x.w,0),r.ne)
  for(const x of r.levels)close(x.occ,1/(1+Math.exp((x.e-r.step.mu)/input.smear)))
  const table=csv('scf',r)
  assert.equal(table[8][5],null)
  assert.equal(table[8][9],r.history[7].muUp)
  assert.equal(table[9][5],r.history[8].mu)
})
test('Both alloy series include the end point and accept the four step sizes',()=>{
  assert.deepEqual(increments,[1,5,10,20,50])
  for(const [material,{key,end,step}] of Object.entries(alloys)){
    const q={...defaults(material),task:'alloy'}
    assert.equal(problem(q),'')
    for(const n of increments){
      const settings=initialize({...q,[step]:n})
      assert.equal(problem(settings),'')
      assert.equal(series(settings).length,100/n+1)
    }
    assert.deepEqual(series({...q,[key]:17,[end]:40,[step]:20}).map(r=>r[key]),[17,37,40])
    for(const n of [0,2,3,4,15])assert.equal(problem({...q,[step]:n}),'input')
    assert.equal(problem({...q,[key]:30,[end]:25}),'input')
  }
})
test('Ge/Ga VCA mixes only the Heusler Z site including its nonlocal operator',()=>{
  for(const xc of ['LDA','PBE']){
    const cells=[0,50,100].map(ga=>cell({...p,ga,xc}))
    assert.deepEqual(cells.map(c=>c.ne),[53,52.5,52])
    assert.equal(cell(defaults('Co2MnGa')).ne,62)
    assert.deepEqual(cells[1].atoms[1].p,[.5,.5,.5])
    assert.deepEqual(cells[1].atoms[1].parts.map(t=>t.q),[4,3])
    for(const i of [0,2,3])assert.deepEqual(cells[0].atoms[i],cells[1].atoms[i])
    const f=cells.map(c=>fields(c,12).ionic)
    const b=cells.map(c=>basis(c,[.1,.2,.3],12,16))
    for(const i of [0,1,5,12]){
      close(f[1][i],(f[0][i]+f[2][i])/2)
      const op=b.map(({beta,betaH,size,count})=>{
        let sum=0
        for(let j=0;j<count;j++)sum+=beta[j*size+i]*betaH[j*size+1]
        return sum
      })
      close(op[1],(op[0]+op[2])/2)
    }
  }
})
const rows=[0,10,20,30].map((ga,i)=>({
  p:{...p,ga},converged:i!==1,step:{mu:i,energy:-100+i,moment:4,free:-101+i},
  levels:[{s:0,e:i,w:3},{s:1,e:i+(i===2?.2:0),w:1}]
}))
test('Polarization uses positive DOS at each chemical potential and skips invalid points',()=>{
  assert.deepEqual(widths,[.05,.1,.15,.2,.3,.4,.5,.6,.7,.8,.9,1])
  const d=summaries(rows,.15)
  close(d[0].percent,50)
  assert.ok(d[2].percent>summaries(rows,.3)[2].percent)
  assert.deepEqual(d.map(v=>v.delta),[0,null,2,3])
  assert.deepEqual(propertyGraph(p,d,'energy').tracks.map(t=>t.points),[[[0,-100]],[[20,-98],[30,-97]]])
  assert.equal(summaries(rows.slice(1),.15)[1].delta,null)
  assert.equal(summaries([{...rows[0],levels:[]}],.15)[0].percent,null)
  assert.equal(summaries([{...rows[0],p:{...p,spin:false}}],.15)[0].percent,undefined)
  const [header,first]=csv('series',rows[0],rows,.15)
  close(first[header.indexOf('P_percent')],50)
  assert.equal(first[header.indexOf('sigma_eV')],.15)
})
test('Overlay aligns each DOS at zero, mirrors only for display and exports positive channels',()=>{
  const draw=mode=>overlayDOS(rows,.15,[-3,3],mode)
  const g=draw('both'),table=overlayCSV(g,.15)
  assert.equal(g.tracks.length,6)
  const mid=table.find(r=>r[0]===0),d=summaries(rows,.15)
  close(mid[2],d[0].up)
  close(mid[3],d[0].down)
  close(mid[5],d[2].down)
  for(const [mode,expected] of [['sum',mid[2]+mid[3]],['up',mid[2]],['down',mid[3]]])
    close(draw(mode).tracks[0].points.find(([x])=>x===0)[1],expected)
  assert.ok(g.tracks[1].points.some(([,y])=>y<0))
  const full=overlayDOS(Array.from({length:101},(_,ga)=>({...rows[0],p:{...p,ga}})),.05,[-8,8],'both')
  assert.equal(full.tracks.length,202)
})
