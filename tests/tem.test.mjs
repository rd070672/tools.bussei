import assert from 'node:assert/strict'
import test from 'node:test'
import { basis, cell, cart, cross, dot, norm, reciprocal, standard, supercell } from '../src/public/tools/crystal/cell.mjs'
import { ternaries } from '../src/public/tools/crystal/positions.mjs'
import { withVacancies } from '../src/public/tools/crystal/vacancy.mjs'
import { columnImage, field, factor, phaseImage, projection, reflections, wavelength, zone } from '../src/public/tools/crystal/diffraction.mjs'

const close=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b)
const a=2.87
const fe=cell(basis([a,a,a,90,90,90]),[{s:'Fe',p:[0,0,0]}],standard[228].ops)
const change=(model,rates,split=false)=>withVacancies(model,new Map(Object.entries(rates)),1,split).model

test('任意の格子で晶帯則を保ち、斜交した投影格子と逆格子が双対になる',()=>{
  const base=basis([3,4,5,75,88,110])
  for(const beam of [[1,0,0],[0,0,-2],[1,1,1],[-3,2,1],[6,-4,2],[0,-3,1]]){
    const z=zone(base,beam)
    close(dot(z.a,beam),0);close(dot(z.b,beam),0)
    cross(z.a,z.b).forEach((v,i)=>close(v,z.uvw[i]))
    close(dot(z.g,z.p),1);close(dot(z.h,z.q),1)
    close(dot(z.g,z.q),0);close(dot(z.h,z.p),0)
    close(norm(z.g),norm(cart(reciprocal(base),z.a)))
  }
  assert.throws(()=>zone(base,[0,0,0]))
  assert.throws(()=>zone(base,[1,.5,0]))
  assert.throws(()=>zone(base,[2,1]))
})

test('電子波長と散乱因子を確認し、bcc Fe の消滅則と空孔による反射を再現する',()=>{
  close(wavelength(200),.025079,1e-6)
  close(factor('Fe',0),7.1635)
  assert.throws(()=>factor('X1',1))
  const perfect=reflections(projection(fe,change(fe,{}),[0,0,1]),1)
  assert.ok(perfect.length)
  for(const {hkl:[h,k,l],full,after} of perfect){
    close(l,0);close((h+k)%2,0);close(full,after)
  }
  const broken=reflections(projection(fe,change(fe,{Fe:50}),[0,0,1]),1)
  const odd=broken.find(s=>Math.abs(s.hkl[0])+Math.abs(s.hkl[1])===1)
  close(odd.full,0)
  assert.ok(odd.after>0)
  const even=broken.find(s=>Math.abs(s.hkl[0])===1&&Math.abs(s.hkl[1])===1)
  close(even.after/even.full,.25)
  close(1/Math.sqrt(even.g2),a/Math.sqrt(2))
})

test('複数の原子列の重なりと投影方向に応じた寄与を確認する',()=>{
  const model=change(fe,{Fe:50})
  const c=projection(fe,model,[1,1,1]).columns
  assert.equal(c.length,1);close(c[0].loss,.5)
  const z=projection(fe,model,[0,0,1])
  assert.equal(z.columns.length,2);close(z.columns[0].loss,1)
  const [p,q]=columnImage(field(z,8,1.6),{span:8,width:.8,size:64})
  assert.ok(p.every((x,i)=>q[i]<=x))
  assert.ok(p.some((x,i)=>q[i]<x))
})

test('BaTiO₃ の O2 を3個除去したときの初期表示と位相像の共通尺度',()=>{
  const [name,n,[a,c],sites]=ternaries[0]
  const base=basis([a,a,c,90,90,90])
  const parent=supercell(cell(base,sites.map(([s,...p])=>({s,p})),standard[n-1].ops,name),[3,3,3])
  const model=change(parent,{O2:6},true)
  const z=projection(parent,model,[0,0,1])
  assert.equal(model.vacancies.length,3)
  assert.equal(z.columns.length,36)
  assert.equal(z.columns.filter(c=>c.lost.length).length,3)
  close(z.columns[0].loss,1/3)
  const set={kv:200,focus:40,cs:.5,span:14,size:64}
  const rows=reflections(z,1.2)
  const [p,q]=phaseImage(z,rows,set)
  assert.ok(p.every(Number.isFinite)&&q.every(Number.isFinite))
  assert.notDeepEqual(p,q)
  const flat=phaseImage(z,rows,{...set,cs:0,focus:0})
  assert.ok(flat.every(img=>img.every(v=>v===0)))
  assert.ok(rows.some(r=>r.full===0&&r.after>0))
  assert.ok(rows.some(r=>r.full>r.after))
})

test('位相像のフーリエ合成を単一の共役反射対の解析解と照合する',()=>{
  const z=zone(basis([4,4,4,90,90,90]),[0,0,1])
  const params={kv:200,focus:23,cs:0,span:4,size:32}
  const row={i:1,j:0,g2:1/16,re:1,im:2,r:1,l:2}
  const [img]=phaseImage(z,[row],params)
  for(let i=0;i<32;i++){
    const u=2*Math.PI*(i+.5)/32
    const chi=-Math.PI*wavelength(200)*230/16
    close(img[i],4*Math.sin(chi)*(Math.cos(u)-2*Math.sin(u)),1e-5)
  }
})

import {pairs} from '../src/public/tools/crystal/epdf.mjs'
import {powder} from '../src/public/tools/crystal/powder.mjs'
test('平均占有率 80% で HAADF・位相像は 0.8 倍、回折強度は 0.64 倍',()=>{
  const model=withVacancies(fe,new Map([['Fe',20]]),1,false,'average').model
  const z=projection(fe,model,[0,0,1]),spots=reflections(z,1)
  for(const col of z.columns)close(col.after/col.full,.8)
  for(const s of spots)close(s.after/s.full,.64)
  const [a,b]=phaseImage(z,spots,{kv:200,focus:10,cs:1,span:8,size:32})
  assert.ok(Math.max(...a)>0)
  a.forEach((v,i)=>close(.8*v,b[i],1e-4))
  const full=pairs(fe),after=pairs(model)
  close(after.rho/full.rho,.8)
  close(after.shells[0].count/full.shells[0].count,.8)
  const opt={wave:1.54,low:10,high:110,width:.2}
  const parent=powder(fe,opt),average=powder(model,opt)
  parent.lines.forEach((p,i)=>close(p.intensity,average.lines[i].intensity))
  const split={...fe,atoms:fe.atoms.map((a,i)=>({...a,site:i+1}))}
  const partial=withVacancies(split,new Map([['Fe1',20]]),1,true,'average').model
  assert.ok(powder(partial,opt).lines.length>parent.lines.length)
})
