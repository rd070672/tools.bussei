import test from 'node:test'
import assert from 'node:assert/strict'
import {settings,simulation,parameters} from '../.vitepress/theme/tools/solidification.mjs'
for(const key of ['NiCu','SiAs'])test(key+' conservation, segregation, recalescence',()=>{
 const p={...parameters(key),n:64},s=simulation(p)
 const a=s.frame()
 assert.equal(settings(p).liquidus,key==='NiCu'?1718:1649)
 for(let t=0;t<450;t++){
  s.tick()
  if(t%50===0){
   const z=s.frame()
   assert.ok(Math.abs(z.mean-p.c0)<1e-10)
   assert.ok(Math.abs(z.temp-a.temp-p.heat*(z.solid-a.solid))<1e-8)
  }
 }
 const b=s.frame(),[phi,c,T]=b.fields
 assert.ok(b.solid>a.solid&&b.temp>a.temp)
 assert.ok(Math.min(...T)<Math.max(...T))
 assert.ok(Math.min(...c)<p.c0&&Math.max(...c)>p.c0)
 assert.ok(phi.every(x=>x>=0&&x<=1))
})
test('no latent heat keeps an initially uniform temperature, limits reject invalid data',()=>{
 const p={...parameters(),n:48,heat:0}
 const s=simulation(p)
 for(let i=0;i<80;i++)s.tick()
 assert.ok(s.frame().fields[2].every(v=>v===Math.fround(settings(p).T0)))
 assert.throws(()=>simulation({...p,k:0}))
 assert.throws(()=>simulation({...p,steps:2.5}))
})
