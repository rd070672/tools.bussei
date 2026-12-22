import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defaults,simulate,targetTime,measure,fraction} from '../.vitepress/theme/tools/nano.mjs'
import {labels,npy} from '../.vitepress/theme/tools/nano-image.mjs'
import {summary} from '../.vitepress/theme/tools/nano-report.mjs'

const run=extra=>simulate({...defaults,resolution:128,count:25,band:0,...extra})
const positions=m=>m.sites.map(({x,y})=>[x,y])

test('集計用データは表示時刻の各面積率・粒径を返し、未生成時に粒径をゼロとしない',()=>{
  for(const mode of ['nano','voronoi']){
    const m=run({mode,band:4})
    const empty=summary(m,-1,measure(m,-1))
    assert.equal(empty.mean_nm,'')
    assert.equal(empty.untransformed_percent,100)
    for(const percent of [20,70,100]){
      const t=targetTime(m,percent),s=measure(m,t),row=summary(m,t,s)
      assert.equal(row.grain_count,s.grains.length)
      assert.equal(row.mean_nm,s.mean)
      assert.equal(row.time_s,t)
      assert.ok(Math.abs(row.transformed_percent-100*fraction(m,t))<1e-9)
      assert.ok(Math.abs(row.untransformed_percent+row.interior_percent+row.boundary_percent-100)<1e-9)
      if(mode==='voronoi')assert.equal(row.rate_cv_percent,0)
    }
  }
})

test('同じ配置で等速円形成長とボロノイが一致し、周期方向も最近接の母点になる',()=>{
  for(const boundary of ['xy','x','open']){
    const p={boundary,shape:'rect',height:103,relax:2}
    const a=run({...p,distribution:'fixed',radius:0}),b=run({...p,mode:'voronoi'})
    assert.deepEqual(positions(a),positions(b))
    assert.deepEqual(a.owner,b.owner)
    assert.deepEqual(a.arrival,b.arrival)
    const {nx,ny,dx,dy,px,py}=a.g
    for(let i=0;i<a.owner.length;i++){
      let best=Infinity,nearest
      for(const s of a.sites){
        const x=Math.abs(s.x-i%nx),y=Math.abs(s.y-Math.floor(i/nx))
        const d=((px?Math.min(x,nx-x):x)*dx)**2+((py?Math.min(y,ny-y):y)*dy)**2
        if(d<best){best=d;nearest=s.id}
      }
      assert.equal(a.owner[i],nearest)
      assert.ok(Math.abs(a.arrival[i]-Math.sqrt(best))<1e-5)
    }
  }
})

test('変動係数や成長形状を変えても核位置が維持され、乱数シードで再現できる',()=>{
  const a=run({}),b=run({})
  assert.deepEqual(a.arrival,b.arrival)
  assert.deepEqual(a.owner,b.owner)
  assert.notDeepEqual(positions(a),positions(run({seed:7})))
  for(const [distribution,habit] of [['two','ellipse'],['uniform','four'],['normal','six']]){
    const m=run({distribution,habit})
    assert.deepEqual(positions(a),positions(m))
    assert.ok(m.sites.every(s=>s.v>0))
    assert.notDeepEqual(a.owner,m.owner)
    assert.equal(measure(m,m.end).filled,m.area)
  }
})

test('目標値を初めて超える時刻で停止し、未結晶領域だけに核が生成する',()=>{
  const m=run({birth:'continuous',duration:200,shape:'ellipse',height:100,band:4})
  assert.equal(m.g.px,false)
  assert.ok(m.area<m.owner.length)
  assert.equal(measure(m,targetTime(m,0)).filled,0)
  for(const target of [30,70,95,100]){
    const t=targetTime(m,target),s=measure(m,t)
    assert.ok(s.filled>=m.area*target/100)
    assert.equal(fraction(m,t),s.filled/m.area)
    assert.ok(fraction(m,t-1e-8)<target/100)
    assert.ok(s.grains.every(g=>g.birth<=t+1e-5&&g.area>=g.core))
  }
  assert.ok(measure(m,m.end).count<m.sites.length)
  assert.ok(labels(m,m.end).includes(-1))
})

test('接触前は粒界がなく、幅を増やすと粒内だけが減少する',()=>{
  const p={mode:'voronoi',width:128,count:2,spacing:40}
  const a=run({...p,band:1}),b=run({...p,band:3})
  assert.equal(measure(a,10).edges,0)
  const s=measure(a,a.end),t=measure(b,b.end)
  assert.ok(s.edges>0&&s.edges<t.edges)
  assert.equal(s.mean,t.mean)
  assert.equal(t.grains.reduce((n,g)=>n+g.core,0),b.area-t.edges)
  assert.equal(measure(run({count:1,band:5}),1e4).edges,0)
  assert.equal(measure(run(p),1e4).edges,0)
})

test('粒番号マップの形状、NPY のヘッダ、粒界・母相のコード',async()=>{
  const m=run({shape:'rect',height:100,band:5})
  const a=labels(m,targetTime(m,70))
  assert.ok(a.includes(-2)&&a.includes(0)&&a.includes(1))
  const buf=await npy(a,m.g).arrayBuffer(),offset=10+new DataView(buf).getUint16(8,true)
  assert.equal(offset%64,0)
  assert.match(new TextDecoder().decode(buf.slice(10,offset)),/shape': \(64, 128\)/)
  assert.deepEqual(new Int32Array(buf,offset),a)
})

test('不正値や配置不能な最小距離を拒否する',()=>{
  for(const params of [{count:0},{width:''},{cv:101},{spacing:190},{seed:-1},{resolution:5000},{band:-1}])
    assert.throws(()=>run(params))
})

test('単一核の自由成長半径と楕円の長短軸を周期境界を含めて確認する',()=>{
  for(const habit of ['circle','ellipse']){
    const m=run({width:128,count:1,distribution:'fixed',habit,alignment:'fixed',ratio:2,rate:2,radius:1})
    const {x,y}=m.sites[0]
    const t=(a,b)=>m.arrival[((y+b+128)%128)*128+(x+a+128)%128]
    assert.equal(t(0,0),0)
    assert.equal(t(0,-9),4)
    assert.equal(t(habit==='circle'?9:18,0),4)
  }
})

test('直線粒界の両側に指定幅の半分ずつを取り、試料外周を除く',()=>{
  // Two relaxed cells in a long, narrow rectangle have a vertical bisector.
  const m=run({shape:'rect',width:128,height:8,boundary:'open',count:2,mode:'voronoi',relax:12,band:4})
  assert.equal(m.sites[0].y,m.sites[1].y)
  const map=labels(m,m.end)
  for(let y=0;y<8;y++){
    const row=map.subarray(y*128,y*128+128)
    const edge=row.indexOf(-2)
    assert.ok(edge>0&&edge<124)
    assert.equal(row.filter(id=>id===-2).length,4)
    assert.notEqual(row[edge-1],row[edge+4])
  }
})
test('回転した楕円ではユークリッド距離でなく到達時間の短い周期像を採用する',()=>{
  const m=run({width:128,count:1,distribution:'fixed',habit:'ellipse',alignment:'fixed',direction:45,ratio:4,rate:1,radius:0})
  const {x,y}=m.sites[0]
  for(let i=60;i<=70;i++){
    const t=m.arrival[(y+60)%128*128+(x+i)%128]
    let exact=Infinity
    for(const u of [i-128,i])for(const v of [60-128,60]){
      exact=Math.min(exact,Math.hypot((u+v)/4,v-u)/Math.sqrt(2))
    }
    assert.ok(Math.abs(t-exact)<1e-5)
  }
})
