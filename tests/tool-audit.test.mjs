import test from 'node:test'
import assert from 'node:assert/strict'
import { damping, resonance } from '../.vitepress/theme/tools/fmr.mjs'
import { crystals, magnetostriction } from '../.vitepress/theme/tools/magnetostriction.mjs'
import { mixing, binary } from '../.vitepress/theme/tools/mixing.mjs'
import { thickness, edgeOptions, fluorescenceLine, attenuation } from '../.vitepress/theme/tools/xafs.mjs'
import { weights } from '../.vitepress/theme/tools/weights.mjs'
import { indicesOf, basis, viewDirection, supercell } from '../src/public/tools/crystal/cell.mjs'
import { powder } from '../src/public/tools/crystal/powder.mjs'
import table from '../.vitepress/theme/tools/janaf.json' with {type:'json'}
import { compare, families, presets, reaction, unit } from '../.vitepress/theme/tools/ellingham.mjs'
import data from '../.vitepress/theme/tools/elements.json' with {type:'json'}
import { readElements } from '../.vitepress/theme/tools/element-properties.mjs'
import { levels, references, search } from '../.vitepress/theme/tools/xps.mjs'
import binding from '../.vitepress/theme/tools/binding.json' with {type:'json'}

const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('FMR は同じ周波数の繰り返しを区別し、低周波でも逆算できる',()=>{
  const r=damping({data:'2 3\n4 4\n4 4',gamma:28,shape:'full',unit:'mT'})
  close(r.alpha,.007)
  assert.equal(r.frequencies,2)
  assert.equal(r.rows[3][1],'判定保留')
  const opt={geometry:'in',frequency:1e-7,meff:1,gamma:28}
  const field=resonance({...opt,byFrequency:true}).rows[0][1]
  close(resonance({...opt,field}).rows[0][1],opt.frequency,1e-18)
})

test('磁歪の方向成分は空欄をゼロに変換しない。六方晶の等価な軸で値が一致する',()=>{
  const {stiffness,coupling:input}=crystals.hex
  const run=axis=>magnetostriction({system:'hex',stiffness,input,axis,magnet:axis})
  for(const axis of ['1,0,','1,,0,0','0 0 0'])assert.throws(()=>run(axis))
  const a=run('1 0 0'),b=run('−0.5, 0.8660254037844386, 0')
  close(a.elongation,b.elongation)
  close(a.energy,b.energy)
})

test('混合エンタルピーは原子比の尺度によらず、探索範囲外を識別する',()=>{
  const run=k=>mixing(['Fe','Cu'].map((s,i)=>({s,amount:k*(i?1:3),low:40,high:60})))
  const r=run(50)
  assert.equal(r.outside,true)
  close(r.h,run(1).h)
  close(r.h,.75*binary('Fe','Cu'))
  close(r.max.h,binary('Fe','Cu'))
})

test('全対象の K・L 吸収端で透過法と収録蛍光線の計算を照合する',()=>{
  let edges=0,lines=0
  for(const target of Object.keys(weights))for(const edge of edgeOptions(target)){
    const v={target,formula:target,edge,density:5,diameter:10,bn:0,cap:2.5,step:1}
    const r=thickness(v)
    assert.ok(r.above>r.below && r.below>0 && r.total>0,target+edge)
    close(r.m*(r.above-r.below),1)
    edges++
    const line=fluorescenceLine(target,edge)
    if(!line)continue
    const f=thickness({...v,mode:'fluorescence',line:line.energy,percent:0,signal:10,incidence:45,exit:45})
    close(1-Math.exp(-f.k*f.m),.1)
    lines++
  }
  assert.ok(edges>100 && lines>100)
  assert.throws(()=>thickness({formula:'H2'}),/吸収端/)
})

test('遷移金属の端前後を NIST と照合し、Cr は両表が一致する 6 keV も確認する',()=>{
  // https://physics.nist.gov/PhysRefData/XrayMassCoef/tab3.html, μ/ρ in cm²/g
  const ref={Ti:[83.80,687.8],Mn:[58.03,452],Fe:[53.19,407.6],Co:[47.10,355.5],
    Ni:[44.28,329.4],Cu:[38.29,278.4],Pt:[78.44,194.6]}
  for(const [target,[a,b]] of Object.entries(ref)){
    const r=thickness({target,formula:target,edge:target==='Pt'?'L3':'K',density:1,diameter:10,bn:0,cap:2.5,step:1})
    close(r.below/a,1,.001)
    close(r.above/b,1,.001)
  }
  close(attenuation('Cr',5989,0),65.74,.01)
  close(attenuation('Cr',5989,1),515.87,.01) // Elam, not NIST's 597.7 at 5989.2 eV
  close(attenuation('Cr',6000),516,.2)
})

test('電子配置と XPS 逆引きの基準を確認する',()=>{
  const atoms=readElements(data)
  for(const a of atoms){
    const core=atoms.find(b=>a.config.startsWith('['+b.symbol+']'))?.z??0
    const count=[...a.config.matchAll(/[spdf]([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g)].reduce((sum,m)=>sum+Number(m[1].normalize('NFKC')),core)
    assert.equal(count,a.z,a.symbol)
  }
  assert.match(atoms[102].config,/7p¹/)
  const list=atoms.map(a=>({...a,lines:levels(binding,a.symbol,1486.6),chemical:references(a.symbol)}))
  assert.ok(!search(list,13.6,1,1486.6).some(a=>a.z===1))
  assert.ok(search(list,543,1,1486.6).some(a=>a.z===8 && a.name.includes('真空')))
})

test('非等倍のスーパーセルの方位と粉末 XRD の代表指数',()=>{
  const cell={base:basis([2.8665,2.8665,2.8665,90,90,90]),atoms:[{s:'Fe',p:[0,0,0]},{s:'Fe',p:[.5,.5,.5]}]}
  const expanded=supercell(cell,[2,1,1])
  const v=viewDirection(cell.base,indicesOf('2 1 0'))
  viewDirection(expanded.base,indicesOf('1, 1, 0')).forEach((a,i)=>close(a,v[i]))
  assert.throws(()=>viewDirection(cell.base,indicesOf('1,1,')))
  const result=powder(cell,{wave:1.5406,low:10,high:110,width:.1})
  assert.deepEqual(result.lines[0].hkl,[1,1,0])
  assert.equal(result.lines[0].count,12)
})

test('酸化物・窒化物・ホウ化物の反応式と基準量、比較範囲',()=>{
  const row=id=>reaction(table,id)
  const list=Object.values(families).flatMap(([, ...ids])=>ids)
  for(const ids of Object.values(presets)){
    assert.ok(ids.length<=6 && ids.every(id=>list.includes(id)))
  }
  close(row('ZrO2').value(800,'gas'),-944.709)
  close(row('Ta2O5').value(800),-1690.059/5)
  close(row('Ti2O3').value(800),-1293.726/3)
  close(row('TiO').value(800),-464.793)
  close(row('VN0.465').value(800),-94.86/.465)
  close(row('FeB').value(800),-60.7)
  close(row('Fe2B').value(800),-70.4646)
  close(row('TiB2').value(800,'gas'),-141.5)
  assert.equal(unit('B','gas'),'B')
  assert.match(row('Ti3B4').equation,/4 B/)
  close(row('Mn3N2').value(800),(-395247+620.2885*800-50.26978*800*Math.log(800)+.0472275*800**2)/4000)
  assert.equal(row('Mn4N').value(901),null)
  const rows=['TiO2','ZrO2','MnN','FeB'].map(row)
  const r=compare(rows,'atom',800,'TiO2')
  close(r[1].delta,-73.385)
  assert.equal(r[2].delta,null)
  assert.ok(compare(rows,'atom',950,'MnN').every(a=>a.delta==null))
})
