import test from 'node:test'
import assert from 'node:assert/strict'
import {unzipSync,strFromU8} from 'fflate'
import {cycle,mesh,solver,timing} from '../.vitepress/theme/tools/magnetics.mjs'
import {exportData,archive,csvLines} from '../.vitepress/theme/tools/magnet-export.mjs'
import {sweepRows,seriesFor} from '../.vitepress/theme/tools/magnet-sweep.mjs'
import {turn} from '../.vitepress/theme/tools/ask/planner.mjs'

const p={...cycle,n:8,frequencyGHz:200,hy:23,hz:11,dmi:true,surface:true}
const sim=solver(p),frames=[sim.snapshot()],cells=mesh(p).cells
for(let i=0;i<timing(p).steps;i++){sim.tick();frames.push(sim.snapshot())}
const data=exportData(p,frames,100,cells)

test('exported values match snapshots, including every enabled interaction',()=>{
 assert.equal(data.settings.complete,true)
 for(const id of [...data.charts,'trajectory','magnetization','domains']){
  const [header,...values]=data.table(id)
  assert.equal(new Set(header).size,header.length)
  assert.ok(values.every(row=>row.length===header.length))
  assert.equal(values.length,id==='domains'?cells.length*401:id==='magnetization'?cells.length:401)
 }
 const [header,...energy]=data.table('energy-time')
 for(let i=0;i<frames.length;i++){
  const r=frames[i]
  assert.deepEqual(energy[i].slice(-3),[r.hx,23,11])
  assert.equal(energy[i][1],r.E)
  for(const [k,v] of Object.entries(r.energies))assert.equal(energy[i][header.indexOf(k+'_J_m3')],v)
 }
 const slopes=[...csvLines(data.table('energy-derivative'))]
 for(const i of [0,100,300,400])assert.ok(slopes[i+1].split(',').slice(2).every(v=>v===''))
 assert.ok(slopes[201].split(',').slice(2).every(v=>v!==''&&Number.isFinite(+v)))
 assert.equal([...data.table('magnetization')][1][0],frames[100].time)
})

test('partial archive contains all available frames, metadata and no fabricated future data',async()=>{
 const part=exportData(p,frames.slice(0,10),3,cells)
 const zip=await archive(part,{},new AbortController().signal,()=>{})
 const files=unzipSync(new Uint8Array(await zip.arrayBuffer()))
 const settings=JSON.parse(strFromU8(files['settings.json']))
 assert.equal(settings.complete,false)
 assert.equal(settings.last_saved_step,9)
 assert.equal(settings.display_time_ps,frames[3].time)
 const lines=name=>strFromU8(files[name]).trim().split('\n')
 assert.equal(lines('domains.csv').length,10*cells.length+1)
 for(const name of part.charts)assert.equal(lines(name+'.csv').length,11)
})

test('field reversal creates a vertical Zeeman jump, with continuous magnetic configuration',()=>{
 const opt={...p,waveform:'reverse',sine:false,steps:10,switchAt:20}
 const s=solver(opt)
 s.tick();s.tick()
 const r=s.snapshot(),row=sweepRows([r],seriesFor(opt))[0]
 const [x,y,z]=r.avg
 assert.ok(Math.abs(row.before.zeeman-opt.ms*(r.hx*x-opt.hy*y-opt.hz*z))<1e-7)
 assert.ok(Math.abs(row.energy.total-row.before.total-r.jump)<1e-7)
})

test('question panel describes the active waveform, frequency and time',()=>{
 for(const [waveform,label] of [['triangle','三角波'],['sinc','Sinc 波'],['constant','一定磁場']]){
  const opt={...p,waveform,sine:false,steps:4200}
  const text=turn('外部磁場の振幅は？',opt).text
  assert.ok(text.includes(label))
  if(waveform!=='constant')assert.ok(text.includes('200 GHz'))
  assert.doesNotMatch(turn('計算時間は？',opt).text,/正弦波/)
 }
})
