import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {loadEam} from '../.vitepress/theme/tools/md/eam.mjs'
import {forces} from '../.vitepress/theme/tools/md/forces.mjs'
import {metal,box,exchange} from '../.vitepress/theme/tools/coupling/segregation/exchange.mjs'
import {defaults,particle,plan,shapes} from '../.vitepress/theme/tools/coupling/segregation/config.mjs'
import {create} from '../.vitepress/theme/tools/coupling/segregation/solve.mjs'
import {csv,xyz,profile,summary} from '../.vitepress/theme/tools/coupling/segregation/analysis.mjs'

const read=name=>readFileSync('src/public/tools/eam/'+name,'utf8')
await loadEam(metal,read)
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('CuNi setfl: local swap energies match complete EAM, including shared neighbours and reversals',()=>{
  const r=particle({...defaults,size:3}).map((x,i)=>x+.03*Math.sin(i))
  const types=Uint8Array.from({length:r.length/3},(_,i)=>i%2)
  const attempt=exchange(r,types)
  const full=()=>forces(metal,types,false).compute(r,box)
  for(const [i,j] of [[0,1],[0,145],[63,64],[12,13],[90,119]]){
    const before=full().potential
    const du=attempt(i,j,600,0)
    close(du,full().potential-before)
    if(du<0)assert.equal(attempt(i,j,600,1),null)
    close(attempt(i,j,600,0),-du)
    close(full().potential,before)
  }
  const fx=full().force[0],h=1e-5
  r[0]+=h
  const right=full().potential
  r[0]-=2*h
  close(fx,(full().potential-right)/(2*h),1e-5)
})

test('Open clusters conserve species, decompose surface changes and export complete frames',async()=>{
  for(const shape of Object.keys(shapes)){
    const p={...defaults,shape,size:3,steps:2,blocks:6,initial:'niShell'},j=plan(p)
    const next=await create(p,read),frames=[]
    for(let f;(f=next());){
      const prev=frames.at(-1)
      if(prev){
        close(f.surface-prev.surface,f.mdCu+f.mcCu)
        assert.deepEqual(f.preTypes,prev.types)
      }
      assert.equal(f.types.reduce((s,t)=>s+1-t,0),j.cu)
      close(f.u.reduce((s,x)=>s+x,0)/j.n,f.energy,1e-6)
      assert.ok(Math.abs(f.residual)<1e-8&&f.accepted<=j.trials)
      for(const bins of Object.values(profile(f,1.5)))assert.equal(bins.reduce((s,b)=>s+b.cu,0),j.cu)
      frames.push(f)
    }
    assert.equal(frames.length,p.blocks+1)
    assert.equal(csv(frames).split('\n').length,p.blocks+2)
    assert.equal(xyz(frames).join('').trim().split('\n').length,(j.n+2)*frames.length)
    assert.ok(frames.at(-1).surface>frames[0].surface)
  }
  assert.equal(plan({...defaults,T:0}),null)
  assert.equal(plan({...defaults,size:10,blocks:1000}).tooLarge,true)
})

test('Archived run: clean free CuNi particle with 252 surface sites and a reproducible first block',async()=>{
  const {p,frames}=JSON.parse(gunzipSync(readFileSync('src/public/tools/md-mc.bin')))
  assert.deepEqual(p,defaults)
  assert.equal(frames.length,p.blocks+1)
  assert.equal(frames[0].ns,252)
  assert.equal(frames[0].types.length,561)
  const next=await create(p,read)
  next()
  const f=next()
  close(f.energy,frames[1].energy)
  assert.deepEqual([...f.types],frames[1].types)
  const stats=summary(frames,41)
  assert.ok(stats.surface>75&&stats.core<2&&stats.residual<1e-8)
  assert.ok(readFileSync('src/tool-md-mc.md','utf8').includes('<Segregation />'))
})

test('FCC Cu, FCC Ni, L12 Cu3Ni and CuNi3 agree with NIST within 1.5 meV/atom',()=>{
  // FCC and ordered L12 reference cells. Rounded cohesive energies from the
  // higher resolution tabulation of the same model (NIST IPR, ipr2).
  // https://www.ctcms.nist.gov/potentials/entry/2013--Onat-B-Durukanoglu-S--Cu-Ni/2013--Onat-B--Cu-Ni--LAMMPS--ipr2.html
  for(const [corner,face,a,target] of [[0,0,3.615,-3.54],[1,1,3.52,-4.45],[1,0,3.6102,-3.7488],[0,1,3.5632,-4.2012]]){
    const r=[],types=[]
    for(let i=0;i<8;i++)for(let j=0;j<8;j++)for(let k=0;k<8;k++){
      if((i+j+k)%2)continue
      types.push(i%2||j%2||k%2?face:corner)
      r.push(i*a/2,j*a/2,k*a/2)
    }
    const model=forces(metal,types,true)
    const energy=s=>model.compute(new Float64Array(r.map(x=>s*x)),Array(3).fill(4*s*a)).potential/types.length
    const e=energy(1)
    close(e,target,.0015)
    assert.ok(energy(.998)>e&&energy(1.002)>e)
  }
})
