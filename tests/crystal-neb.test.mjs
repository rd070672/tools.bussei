import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {examples} from '../.vitepress/theme/tools/neb/examples.mjs'
import {interpolate,nearest,parameters,poscar} from '../.vitepress/theme/tools/neb/images.mjs'
import {defaults,setup,bandForces,runBand,runDFT} from '../.vitepress/theme/tools/neb/band.mjs'
import {calculate} from '../.vitepress/theme/tools/dft/scf.mjs'
import {readStructure} from '../.vitepress/theme/tools/dft/import.mjs'
const wasm=await WebAssembly.compile(readFileSync(new URL('../.vitepress/theme/tools/dft/pw.wasm',import.meta.url)))
const near=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)

test('eight images, variable PZT cell, explicit fixed-cell remapping and POSCAR export',()=>{
  for(const [i,example] of examples.entries()){
    const {images,variable}=interpolate(example.texts)
    assert.equal(images.length,8)
    assert.equal(variable,i===0)
    for(const image of images)assert.equal(readStructure(poscar(image)).atoms.length,[10,12,5,2][i])
  }
  const {texts}=examples[0],{images}=interpolate(texts)
  near(images[3].base[0][0],4.08-.06*3/7)
  const opts={...defaults,method:'neb'}
  assert.throws(()=>setup(images,opts),/variable/)
  const fixed=interpolate(texts,8,'final').images
  assert.deepEqual(fixed[0].base,images.at(-1).base)
  assert.equal(setup(fixed,opts).limit,8+6*opts.steps)
  assert.throws(()=>setup(fixed,{...opts,mesh:0}),/settings/)
})

test('Pca21 endpoints preserve Hf sites and reverse polar oxygen offsets',()=>{
  const {images}=interpolate(examples[1].texts)
  const a=images[0].atoms,b=images.at(-1).atoms
  for(let i=0;i<4;i++)near(a[i].p[2],b[i].p[2])
  near((a[4].p[2]+b[4].p[2])/2,a[0].p[2])
  for(let i=4;i<12;i++){
    assert.ok(b.slice(4).some(t=>a[i].p.every((v,d)=>{
      const delta=d===2?2*a[0].p[2]-v-t.p[d]:v-t.p[d]
      return Math.abs(delta-Math.round(delta))<1e-7
    })))
  }
})

test('mixed CIF and POSCAR, boundary crossing, skew cell, composition and collision guards',()=>{
  const cif=`data_si
_cell_length_a 4
_cell_length_b 4
_cell_length_c 4
_cell_angle_alpha 90
_cell_angle_beta 90
_cell_angle_gamma 90
loop_
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
Si 0.95 0.4 0.4`
  const p=poscar({...readStructure(cif),atoms:[{s:'Si',p:[.05,.4,.4]}]})
  near(interpolate([cif,p],3).images[1].atoms[0].p[0],1)
  assert.throws(()=>interpolate([cif,p.replace('Si','C')]),/pair/)
  assert.throws(()=>interpolate([p,p]),/identical/)
  const d=nearest([[4,0,0],[3,4,0],[0,0,4]],[.49,.49,0])
  near(d[0],-.51)
  const h=readStructure(examples[3].texts[0])
  assert.throws(()=>interpolate([poscar(h),poscar({...h,atoms:h.atoms.toReversed()})],3),/shape/)
})

test('GTH force including nonlocal projectors agrees with a converged SCF free-energy difference',()=>{
  const p=parameters({base:[[4,0,0],[0,4,0],[0,0,4]],atoms:[{s:'Si',p:[0,0,0]},{s:'Si',p:[.36,.27,.21]}]},
    {...defaults,cut:12,bands:4,tolerance:1e-6,mix:.5,smear:.05})
  const evaluate=dx=>{
    p.structure.sites[1][1][0]=.36+dx/p.a
    const row=calculate(wasm,p,()=>{},null,-Infinity,!dx)
    assert.ok(row.converged)
    return row
  }
  const force=evaluate(0).forces[1][0],h=1e-4
  near(force,(evaluate(-h).step.free-evaluate(h).step.free)/(2*h),.0001)
})

test('3N improved tangent, spring and climbing-image reversal; stop on SCF failure',()=>{
  const images=interpolate(examples[3].texts,3).images
  const rows=[0,1,0].map(free=>({step:{free},forces:[[0,0,0],[0,0,1]]}))
  images[0].atoms[1].p[2]=.48
  images[2].atoms[1].p[2]=.54
  for(const image of images)for(const [i,a] of image.atoms.entries()){
    a.p[0]=.4+.2*i;a.p[1]=.5
  }
  near(bandForces(images,rows,2,false).forces[1][5],.16)
  near(bandForces(images,rows,2,true).forces[1][5],-1)
  let calls=0
  assert.equal(runBand(images,{...defaults,method:'ci'},()=>({converged:++calls!==2}),()=>{}),'scf')
  assert.equal(calls,2)
})

test('real WASM CI-NEB emits live iterations, holds both ends and relaxes the interior',()=>{
  const images=interpolate(examples[3].texts,3).images,events=[]
  const reason=runDFT(wasm,images,{...defaults,method:'ci',steps:2,tol:.001},e=>events.push(structuredClone(e)))
  assert.equal(reason,'limit')
  assert.equal(events.filter(e=>e.stage==='start').length,5)
  assert.ok(events.some(e=>e.stage==='iteration'&&e.step.it===2))
  const last=events.filter(e=>e.stage==='round').at(-1)
  assert.equal(last.climb,true)
  assert.deepEqual(last.images[0],images[0])
  assert.deepEqual(last.images[2],images[2])
  assert.notDeepEqual(last.images[1],images[1])
  assert.ok(events.at(-1).residual<events.find(e=>e.stage==='residual').residual)
})
