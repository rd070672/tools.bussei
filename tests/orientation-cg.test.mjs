import assert from 'node:assert/strict'
import test from 'node:test'
import { example, indices, poleFigure, radius, standard, systemOf } from '../.vitepress/theme/tools/poles.mjs'
import { cg, coupling, range, transitions, xmcd } from '../.vitepress/theme/tools/clebsch.mjs'

const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+' ≠ '+y)

test('Cu (001) の {111} は4極で、面内回転と投影法によらず傾きは一定',()=>{
  const f=example()
  const {sets:[a,b],angle}=poleFigure(f)
  close(a.d,3.615/Math.sqrt(3))
  close(b.d,3.615/Math.sqrt(2))
  close(angle,35.264389682754654)
  assert.deepEqual(a.points.map(p=>p.phi).sort((x,y)=>x-y),[45,135,225,315])
  for (const point of a.points) {
    close(point.chi,54.73561031724535)
    close(Math.hypot(point.x,point.y),Math.sqrt(2-Math.sqrt(3)))
  }
  f.rotation=45
  f.equalArea=true
  const p=poleFigure(f).sets[0].selected
  close(p.phi,90)
  close(p.x,0)
  close(p.y,Math.sqrt(1-1/Math.sqrt(3)))
  close(radius(90,true),1)
  close(radius(90,false),1)
  f.family=false
  assert.equal(poleFigure(f).sets[0].points.length,1)
})

test('非立方晶の面法線、面間隔、4指数と3指数の換算',()=>{
  const f=example(2)
  assert.deepEqual(indices('[2 −1 −1 0]','direction',true),[3,0,0])
  assert.deepEqual(indices('(1 0 -1 1)','plane',true),[1,0,1])
  const {sets:[a,b]}=poleFigure(f)
  close(b.d,3.209*Math.sqrt(3)/2)
  close(a.d,1/Math.sqrt(4/(3*3.209**2)+1/5.211**2))
  close(a.selected.phi,30)
  assert.equal(a.points.length,6)
  f.targets[1]={kind:'direction',text:'1 0 0'}
  f.targets[0].text='1 0 0'
  close(poleFigure(f).angle,60)
  f.targets[1].text='0 1 0'
  close(poleFigure(f).angle,0)
  assert.throws(()=>indices('1 1 1 0','plane',true))
  assert.throws(()=>indices('0 0 0','direction',false))
})

test('方向角は反転前、面間角は鋭角側を使用する',()=>{
  const f=example()
  f.targets[1].text='-1 -1 -1'
  close(poleFigure(f).angle,0)
  f.targets.forEach(t=>t.kind='direction')
  const r=poleFigure(f)
  close(r.angle,180)
  assert.equal(r.sets[1].selected.flipped,true)
  f.axis='1 0 2'
  assert.equal(poleFigure(f).projected,true)
  f.axis='0 0 1'
  assert.throws(()=>poleFigure(f),/平行/)
  f.axis='1 0 0'
  f.group=1
  f.cell=[1,2,3,10,10,150]
  assert.throws(()=>poleFigure(f),/立体/)
})

test('230空間群の等価な極を上半球の単位円内に投影',()=>{
  assert.equal(standard.length,230)
  for (const {n} of standard) {
    const f=example()
    f.group=n
    f.cell=[3,4,5,79,92,107]
    f.targets=[{kind:'direction',text:'1 -2 3'},{kind:'plane',text:'0 0 1'}]
    const r=poleFigure(f)
    assert.equal(r.sets[1].selected.phi,null)
    for (const s of r.sets) {
      for (const p of s.points) {
        assert.ok(Math.hypot(p.x,p.y)<=1+1e-10)
        if (systemOf(n)===4 || systemOf(n)===5) close(p.chi,s.selected.chi)
      }
    }
  }
})

test('CG の符号、厳密な二乗、選択則、相殺',()=>{
  close(cg(0.5,0.5,0.5,-0.5,0,0).value,Math.SQRT1_2)
  close(cg(0.5,-0.5,0.5,0.5,0,0).value,-Math.SQRT1_2)
  assert.equal(cg(1,0,0.5,0.5,1.5,0.5).fraction,'2/3')
  close(cg(1,0,0.5,0.5,0.5,0.5).value,-1/Math.sqrt(3))
  assert.equal(cg(1,0,1,0,1,0).value,0)
  assert.equal(cg(1,1,1,0,2,0).value,0)
  assert.equal(cg(1,0,1,0,3,0).value,0)
  assert.equal(cg(10,10,10,10,20,20).value,1)
  assert.equal(cg(10,10,10,-10,0,0).fraction,'1/21')
  assert.throws(()=>cg(1,0.5,1,0,1,0))
})

test('CG 係数の規格化と交換対称性',()=>{
  for (const [j1,j2] of [[0,0.5],[1.5,2],[3,3],[10,9.5]]) {
    for (const m1 of range(-j1,j1)) for (const m2 of range(-j2,j2)) {
      const {rows}=coupling({j1,m1,j2,m2,J:j1+j2,M:m1+m2})
      close(rows.reduce((sum,r)=>sum+r.square,0),1)
      for (const {j,value} of rows)
        close(value,(-1)**(j1+j2-j)*cg(j2,m2,j1,m1,j,m1+m2).value)
    }
  }
})

test('L₃ と L₂ の分岐、偏光反転、空き状態と吸収差',()=>{
  const a=transitions(1.5,1), b=transitions(0.5,1)
  close(a.total/b.total,2)
  close(a.spin[0]/a.total,5/8)
  close(b.spin[0]/b.total,1/4)
  for (const {j,spin} of [a,b]) {
    close(spin[0],transitions(j,-1).spin[1])
    const linear=transitions(j,0)
    close(linear.spin[0],linear.spin[1])
    close(transitions(j,1,0,0).total,0)
    for (const r of transitions(j,-1).rows) {
      close(r.md,r.ml-1)
      close(r.mj,r.ml+r.ms)
    }
  }
  const edges=(up,down)=>xmcd({j:1.5,q:-1,up,down}).edges
  for (const row of edges(1,1)) close(row.difference,0)
  const [l3,l2]=edges(0.2,0.8)
  close(l3.difference,-1/3)
  close(l2.difference,1/3)
  assert.throws(()=>transitions(1.5,1,-1,0))
})
