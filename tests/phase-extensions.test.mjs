import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,createModel} from '../.vitepress/theme/tools/phase-models.mjs'
import {maps,labels} from '../.vitepress/theme/tools/phase-display.mjs'
import {parameters,simulation} from '../.vitepress/theme/tools/solidification.mjs'
import {mixingPotential,scalarPotential} from '../.vitepress/theme/tools/phase-core.mjs'
import {reactionG,equilibriumLogP,dissolutionDrive} from '../.vitepress/theme/tools/phase-extensions.mjs'

function run(mode,steps,params={}){
 const p={...defaults(mode),advanced:true,n:64,...params}
 const solver=createModel(p)
 solver.advance(steps)
 const frame=solver.frame()
 assert.equal(maps(p).length,frame.fields.length)
 for(const k in frame.metrics)assert.ok(labels[k],k)
 return frame
}
const close=(a,b,tolerance=1e-9)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b)
test('Cu2O reference state, equilibrium pressure and sign of the oxygen term',()=>{
 const p={...defaults('oxidation'),partialP:1}
 close(reactionG(p,1000),-95.517)
 const eq=10**equilibriumLogP(p,1000)
 close(reactionG({...p,partialP:eq},1000),0)
 assert.ok(reactionG({...p,partialP:eq*10},1000)<0)
 assert.ok(reactionG({...p,partialP:eq/10},1000)>0)
 assert.throws(()=>run('oxidation',0,{partialP:0}))
 assert.throws(()=>run('oxidation',0,{heatCapacity:0}))
 assert.throws(()=>run('oxidation',0,{thermal:'invalid'}))
})
test('non-isothermal oxidation preserves oxygen and heat in a closed adiabatic cell',()=>{
 const p={supply:'closed',oxygen:.32}
 const a=run('oxidation',0,p).metrics,b=run('oxidation',260,p).metrics
 close(a.inventory,b.inventory)
 close(b.meanT-a.meanT,167.688/2*(b.oxide-a.oxide)/100)
 assert.ok(b.peakT>b.meanT&&b.meanT>a.meanT)
 const cold=run('oxidation',260,{...p,thermal:'isothermal',heatCapacity:NaN}).metrics
 close(cold.meanT,1000)
 assert.ok(cold.oxide>b.oxide)
 assert.ok(run('oxidation',260,{...p,lossRate:.1}).metrics.meanT<b.meanT)
 assert.ok(run('oxidation',260,{...p,diffusivity:0}).metrics.peakT>b.peakT)
})
test('surface oxidation and reduction reverse with partial pressure',()=>{
 const a=run('oxidation',0).metrics
 const b=run('oxidation',1200).metrics,c=run('oxidation',1200,{partialP:1e-14}).metrics
 assert.ok(b.oxide>a.oxide&&a.oxide>c.oxide)
 assert.ok(c.meanT<1000&&b.meanT>1000)
 assert.ok(run('oxidation',1200,{temperature:1300}).metrics.oxide<b.oxide)
 const off=run('oxidation',5,{useOxygen:false,partialP:NaN})
 assert.ok(!('meanT' in off.metrics))
})
test('bottom cooling closes the solidification heat balance without solute loss',()=>{
 const p={...parameters(),advanced:true,n:64},s=simulation(p),a=s.frame()
 for(let t=0;t<400;t++)s.tick()
 const b=s.frame()
 close(b.mean,a.mean)
 close(b.temp-a.temp+b.removed,p.heat*(b.solid-a.solid))
 assert.ok(b.removed>0&&b.fields[2].at(-1)<b.fields[2][0])
})
test('grain anisotropy exchanges horizontal and vertical growth',()=>{
 const a=run('grain',250,{layout:'circle'}),b=run('grain',250,{layout:'circle',grainAnis:-.35})
 assert.notDeepEqual(a.fields[1],b.fields[1])
 for(let i=0;i<4096;i++)close(a.fields[1][i],b.fields[1][(i%64)*64+(i>>6)],1e-5)
})
test('recovery and heterogeneous storage influence recrystallization',()=>{
 const a=run('recrystal',0),b=run('recrystal',300),c=run('recrystal',300,{recovery:0})
 assert.ok(a.fields[3][0]>a.fields[3][32])
 assert.ok(b.metrics.storedMean<a.metrics.storedMean)
 assert.ok(b.metrics.recrystallized<c.metrics.recrystallized)
})
test('Redlich–Kister chemical potential is the derivative of the displayed potential',()=>{
 const p={...defaults('spinodal'),advanced:true,asymmetry:2}
 for(const x of [-.8,0,.8]){
  const eps=1e-6
  close(mixingPotential(p,x,true),(scalarPotential(p,x+eps)-scalarPotential(p,x-eps))/(2*eps),1e-7)
 }
 const a=run('spinodal',0).metrics,b=run('spinodal',900).metrics,c=run('spinodal',900,{temperature:1300}).metrics
 close(a.mean,b.mean);close(a.mean,c.mean)
 assert.ok(b.deviation>a.deviation&&a.deviation>c.deviation)
 assert.ok(b.energy<a.energy&&c.energy<a.energy)
})
test('precipitate mobility contrast changes morphology at fixed mass',()=>{
 const a=run('precip',600),b=run('precip',600,{mobilityRatio:1}),c=run('precip',600,{advanced:false})
 close(a.metrics.mean,b.metrics.mean)
 close(b.metrics.energy,c.metrics.energy)
 assert.notDeepEqual(a.fields[0],b.fields[0])
})
test('uniaxial bias selects opposite variants',()=>{
 assert.ok(run('martensite',200).metrics.positive>90)
 assert.ok(run('martensite',200,{stressBias:-.08}).metrics.positive<10)
})
test('cooling changes Landau curvature and ordering, heating suppresses order',()=>{
 const a=run('order',500,{steps:500}).metrics,b=run('order',500,{steps:500,finalT:1350}).metrics
 close(a.scheduleT,500);close(a.landau,-.8)
 assert.ok(b.landau>0&&a.amplitude>b.amplitude)
})
test('tough layer impedes damage at equal time and load',()=>{
 const a=run('crack',500,{steps:500}),b=run('crack',500,{steps:500,toughRatio:1})
 close(a.time,b.time);close(a.metrics.strain,b.metrics.strain)
 assert.ok(a.metrics.tip<b.metrics.tip)
 assert.ok(a.fields[3].includes(2))
})
test('overpotential shifts the dissolution energy and changes material loss',()=>{
 const p={...defaults('corrosion'),advanced:true}
 close(dissolutionDrive(p),.19+.09648533212)
 assert.ok(run('corrosion',500).metrics.loss>run('corrosion',500,{overpotential:-50}).metrics.loss)
})
