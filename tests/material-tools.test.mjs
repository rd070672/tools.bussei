import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tools,fields,catalog,methods,overview,multiscale} from '../.vitepress/theme/tools/menu.mjs'
import {resonance,damping} from '../.vitepress/theme/tools/fmr.mjs'
import {convert,crystals,magnetostriction} from '../.vitepress/theme/tools/magnetostriction.mjs'
import {mixing,binary,elements} from '../.vitepress/theme/tools/mixing.mjs'
import {attenuation,thickness,composition,edgeOptions,fluorescenceLine} from '../.vitepress/theme/tools/xafs.mjs'
import {weights} from '../.vitepress/theme/tools/weights.mjs'
import {modes,meanPath} from '../.vitepress/theme/tools/path.mjs'
import {evaluate} from '../.vitepress/theme/tools/analysis.mjs'
import {basis,supercell} from '../src/public/tools/crystal/cell.mjs'
import {powder} from '../src/public/tools/crystal/powder.mjs'
import {pairs,qGrid,modelProfile,transform,experimental,parseProfile,maxima} from '../src/public/tools/crystal/epdf.mjs'

const close=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<=tol,String(x)+' vs '+y)

test('Tools の順序と分野',()=>{
  assert.deepEqual(fields.flatMap(g=>g.items),catalog)
  assert.deepEqual(tools,[...catalog,overview])
  assert.equal(overview.category,multiscale.text)
  for(const item of tools)assert.ok(item.category?.trim(),item.link)
  assert.deepEqual(fields.map(g=>g.text),['元素・組成・熱力学','結晶構造・回折','電子状態・分光','原子・粒子の運動','相変態・組織形成','薄膜・界面・成膜','磁性・スピン','材料力学・破壊','電磁場・光学'])
  assert.deepEqual(fields.map(g=>g.items.map(t=>t.link.slice(7))),[
    ['elements', 'composition', 'mixing', 'ellingham'],
    ['crystal', 'crystal-ai', 'brillouin', 'pole-figure', 'alloy-order', 'xrd', 'rietveld', 'tem'],
    ['dft', 'xray', 'xafs-thickness', 'feff', 'xps', 'clebsch-gordan'],
    ['md', 'monte-carlo', 'particles', 'trajectory', 'reaction-path', 'dft-md', 'md-mc'],
    ['kinetics', 'local-structure', 'nucleation-growth', 'phase-field', 'dft-pf', 'md-pf', 'mc-pf'],
    ['interface', 'film-stress', 'mean-free-path', 'plasma'],
    ['magnetic-units', 'fmr', 'mae', 'magnetostriction', 'demag', 'domain-wall', 'micromagnetics', 'dft-llg', 'pf-llg'],
    ['fem', 'dft-fem', 'md-fem', 'pf-fem', 'mc-fem'],
    ['skin-depth', 'fdtd', 'electromagnetics']
  ])
  for(const field of fields){
    for(const item of field.items)assert.equal(item.category,field.text)
    for(const item of field.related)assert.ok(catalog.includes(item)&&!field.items.includes(item))
  }
  assert.equal(methods.length,6)
  for(const method of ['quantum','atomistic','mesoscale','continuum']){
    const group=methods.find(g=>g.id===method)
    assert.ok(group.related.length>0)
    assert.ok(group.related.every(item=>catalog.includes(item)))
  }
  for(const group of methods)for(const item of group.items)assert.ok(catalog.includes(item))
  assert.equal(new Set(tools.map(t=>t.link)).size,54)
})

test('一覧では例示材料に限定せず、条件と観察できる量を示す',()=>{
  const item=id=>catalog.find(t=>t.link==='/tools/'+id)
  assert.equal(item('md').text,'分子動力学シミュレーション')
  assert.equal(item('dft-pf').text,'DFT x PF | 混合エネルギーと相分離')
  assert.match(item('dft-pf').summary,/平均組成.*温度.*組成マップ/)
  assert.equal(item('md-mc').text,'MD x MC | ナノ粒子の表面偏析')
  assert.match(item('md-mc').summary,/形状.*温度.*濃度分布/)
})

test('磁場掃引の FWHM、微分幅、半幅、Oe で同じ α',()=>{
  for(const [unit,shape,m] of [['mT','full',1],['mT','pp',1/Math.sqrt(3)],['Oe','half',5]]){
    const data=[4,8,12].map(f=>[f,(2+0.5*f)*m].join(',')).join('\n')
    const {offset,alpha}=damping({gamma:28,unit,shape,data})
    close(offset,2)
    close(alpha,0.007)
  }
  assert.throws(()=>damping({gamma:28,data:'4 4\n4 6',unit:'mT',shape:'full'}))
})
test('共鳴条件を往復し、垂直未飽和を除外',()=>{
  for(const geometry of ['in','out']){
    const opt={gamma:28,frequency:10,meff:1,geometry}
    const field=resonance({...opt,byFrequency:true}).rows[0][1]
    close(resonance({...opt,field}).rows[0][1],10)
  }
  assert.throws(()=>resonance({geometry:'out',field:999,meff:1,gamma:28}))
})

test('磁気弾性定数を3結晶系で往復し、平衡でのエネルギーの符号とせん断を検証',()=>{
  for(const [system,{stiffness,coupling}] of Object.entries(crystals)){
    const fwd=evaluate(()=>convert(system,stiffness,coupling))
    assert.ok(!fwd.error)
    const inv=convert(system,stiffness,fwd.l,true)
    inv.b.forEach((v,i)=>close(v,coupling[i]))
    for(const axis of ['1 0 0','1 1 1','1 0 1']){
      const {energy,elongation,l,strain:e}=magnetostriction({system,stiffness,input:coupling,magnet:axis,axis})
      assert.ok(energy<0)
      if(system==='cubic' && axis==='1 0 0')close(elongation,l[0])
      if(system==='cubic' && axis==='1 1 1')close(elongation,l[1])
      const [a,b,c,d,f,g]=system==='cubic'?[243,146,146,243,116,116]:stiffness
      const twiceElastic=(a*(e[0]**2+e[1]**2)+d*e[2]**2+2*b*e[0]*e[1]+2*c*(e[0]+e[1])*e[2]+
        f*(e[3]**2+e[4]**2)+(g??(a-b)/2)*e[5]**2)*.001
      close(twiceElastic,-energy)
    }
  }
  assert.throws(()=>convert('cubic',[100,130,30],[2,-3]))
})

const rows=names=>names.map(s=>({s,amount:1,low:5,high:100}))
test('二元系の対称性、制約付き極値と縮退解',()=>{
  assert.equal(elements.length,70)
  for(const a of elements)for(const b of elements)if(a!==b)assert.equal(binary(a,b),binary(b,a))
  const r=mixing(rows(['Fe','Cu']))
  close(r.h,13)
  close(r.max.h,13)
  close(r.min.h,2.47)
  close(mixing(rows(['Co','Ni'])).min.h,0)
  close(mixing(rows(['Fe','Ni'])).min.h,-2)
  const locked=rows(['Fe','Ni','Cu'])
  locked[0].low=locked[0].high=60
  locked[1].high=10
  const z=mixing(locked)
  close(z.max.x[0],.6)
  close(z.min.x[1],.1)
  locked[2].low=41
  assert.throws(()=>mixing(locked))
  assert.throws(()=>mixing(rows(['Fe','Fe'])))
})

test('三元系の探索結果を独立な格子探索と比較',()=>{
  const {min,max}=mixing(rows(['Fe','Ni','Cu']))
  for(let a=5;a<=90;a++)for(let b=5;b<=95-a;b++){
    const c=100-a-b,h=4*(-2*a*b+13*a*c+4*b*c)/10000
    assert.ok(h>=min.h-1e-9 && h<=max.h+1e-9)
  }
  close(min.x[0],.3625)
  close(max.x[0],.46346153846)
  const z=mixing(rows(['Fe','Cu','Al','Ni','Cr','Ti','Mn','Co']))
  for(const {x} of [z.min,z.max]){
    close(x.reduce((a,b)=>a+b),1)
    assert.ok(x.every(v=>v>=.05))
  }
})

test('Fe K 端の質量減弱係数を NIST と照合し、BN と総吸収上限を確認',()=>{
  // https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z26.html
  close(attenuation('Fe',7112,0),53.19,.03)
  close(attenuation('Fe',7112,1),407.6,.2)
  const opt={formula:'Fe2O3',target:'Fe',edge:'K',diameter:10,density:5.24,step:1,cap:2.5,bn:0}
  const a=thickness(opt)
  close(a.jump,1)
  close(a.m*1000,4.0331,.001)
  const b=thickness({...opt,cap:.8,bn:10})
  assert.ok(b.limited && b.mu>.8 && b.bnMax<0)
  close(b.jump,1)
  close(a.m,b.m)
  const diluted=thickness({...opt,bn:100})
  close(diluted.total,a.solid+0.1/(Math.PI*.25*2.1)*1e4)
  close(diluted.mu,2.12967,.001)
  close(thickness({...opt,bn:100,packing:50}).total,2*diluted.total)
  close(thickness({...opt,bn:10000}).jump,1)
  assert.throws(()=>thickness({...opt,packing:0}))
  assert.deepEqual(composition('Ca(OH)2'),composition('CaO2H2'))
  assert.throws(()=>composition('Fex'))
  let count=0
  for(const s of Object.keys(weights))for(const edge of edgeOptions(s)){
    const {above,below}=thickness({...opt,formula:s,target:s,edge})
    assert.ok(above>below && below>0)
    count++
  }
  assert.ok(count>=260)
})

test('蛍光法の入射・出射光路と飽和強度に対する比',()=>{
  const v={formula:'Fe',target:'Fe',edge:'K',diameter:10,density:7.874,mode:'fluorescence',
    percent:0,incidence:90,exit:90,signal:10,line:fluorescenceLine('Fe','K').energy}
  const a=thickness(v)
  close(v.line,6403.84)
  close(a.k,attenuation('Fe',7112,1)+attenuation('Fe',6403.84))
  close(1-Math.exp(-a.k*a.m),0.1)
  close(thickness({...v,incidence:30,exit:30}).total,a.total/2)
  const b=thickness({...v,percent:90})
  close(b.bn/b.m,9)
  assert.throws(()=>thickness({...v,exit:0}))
  assert.throws(()=>thickness({...v,signal:100}))
  assert.throws(()=>thickness({...v,line:7200}))
})

test('平均自由行程と出射角、圧力、抵抗率への依存性',()=>{
  const run=(id,opt={})=>meanPath(id,{...Object.fromEntries(modes[id].fields.map(([k,,x])=>[k,x])),...opt}).rows.map(r=>r[1])
  close(run('gas')[0],67.208,.001)
  const beam=run('beam')
  close(beam[0],27.61298)
  close(beam[1]+beam[2],100)
  close(run('beam',{pressure:1})[0],beam[0]/2)
  close(run('beam',{length:160})[1],beam[1]**2/100)
  close(run('beam',{pressure:1e-7})[0],138064.9)
  close(run('gas',{pressure:202650})[0],run('gas')[0]/2)
  close(run('metal')[0],39.154,.001)
  close(run('metal',{rho:3.36})[0],run('metal')[0]/2)
  close(run('imfp')[0],2.367,.001)
  close(run('imfp',{angle:60})[1],run('imfp')[1]/2)
  assert.throws(()=>run('imfp',{energy:12}))
})

test('体心立方 Fe で 100 消滅・110 多重度・角度・欠損による出現',()=>{
  const base=basis([2.87,2.87,2.87,90,90,90])
  const atoms=[[0,0,0],[.5,.5,.5]].map(p=>({s:'Fe',p}))
  const opt={wave:1.54056,low:10,high:90,width:.15}
  const {lines,curve}=powder({base,atoms},opt)
  assert.equal(lines.length,3)
  assert.deepEqual(lines[0].hkl,[1,1,0])
  assert.equal(lines[0].count,12)
  close(lines[0].angle,44.613,.001)
  close(Math.max(...curve),100)
  assert.deepEqual(powder({base,atoms:atoms.slice(1)},opt).lines[0].hkl,[1,0,0])
  assert.throws(()=>powder({base,atoms},{...opt,wave:0}))
})

test('ePDF の NaCl 最近接ピーク、スーパーセル不変性、差分の基準',()=>{
  const base=basis([5.64,5.64,5.64,90,90,90])
  const atoms=[[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]].flatMap(p=>[{s:'Na',p},{s:'Cl',p:p.map(x=>(x+.5)%1)}])
  const run=m=>transform(modelProfile(pairs(m),qGrid(.5,18)),true)
  const g=run({base,atoms})
  const big=run(supercell({base,atoms},[2,2,2]))
  const peaks=maxima(g).map(i=>g[i])
  close(peaks[0][0],2.82,.02)
  close(peaks[1][0],5.64/Math.SQRT2,.02)
  g.forEach(([,y],i)=>close(y,big[i][1]))
  assert.notEqual(run({base,atoms:atoms.slice(1)})[141][1],g[141][1])
})

test('ePDF は非等間隔の実測 S(Q) と F(Q) を変換でき、重複や欠測は除外',()=>{
  const q=Array.from({length:801},(_,i)=>.5+20*(i/800)**1.2)
  const profile=parseProfile('Q,S\n'+q.map(x=>x+','+(1+Math.sin(2.5*x)/x)).join('\n'))
  const f=experimental(profile,'S',null,.5,20.5).points
  const g=transform(f,true)
  close(g.reduce((a,b)=>a[1]>b[1]?a:b)[0],2.5,.02)
  const same=experimental(f,'F',null,.5,20.5).points
  same.forEach(([x,y])=>close(y,Math.sin(2.5*x)))
  assert.throws(()=>parseProfile('1,1\n1,2'))
  assert.throws(()=>experimental([[0,1],[3,1]],'F',null,0,3))
})
