import test from 'node:test'
import assert from 'node:assert/strict'
import { basis, cell, primitive, supercell, parameters, det, standard, systemOf, numeric } from '../src/public/tools/crystal/cell.mjs'
import hafnia from '../.vitepress/theme/tools/dft/ifc/HfO2.json' with {type:'json'}
import { samples, metrics } from '../src/public/tools/crystal/samples.mjs'
import { withVacancies, vacancyGroups } from '../src/public/tools/crystal/vacancy.mjs'
import { parse } from '../src/public/tools/crystal/parse.mjs'
import { exportCIF, exportPOSCAR } from '../src/public/tools/crystal/export.mjs'

const mixed=cell(basis([4,5,6,76,88,109]),[
  {s:'Li',p:[0,0,0]},{s:'O',p:[0.1,0.8,1/3]},
  {s:'Li',p:[.5,.5,.5]},{s:'O',p:[0.6,.3,5/6]}
])
const positions=model=>model.atoms.map(a=>a.s+' '+a.p.map(v=>v.toFixed(9)).join(' ')).sort()
const formats=[exportCIF,exportPOSCAR,model=>exportPOSCAR(model,'Cartesian')]
test('HfO₂ の代表例は NIMS mp-685097 の Pca2₁ 全12位置と一致し、ZrO₂ は単斜晶を維持する',()=>{
  const [name,n,lengths,sites]=samples.find(([name])=>name.endsWith(' HfO₂'))
  assert.match(name,/斜方晶 Pca2₁/)
  assert.equal(n,29)
  assert.equal(standard[n-1].hm,'Pca21')
  const model=cell(basis([...lengths,90,90,90]),sites.map(([s,...p])=>({s,p})),standard[n-1].ops)
  const ref=hafnia.structure
  assert.equal(model.atoms.length,12)
  assert.deepEqual(positions(model),positions({atoms:ref.sites.map(([s,p])=>({s,p}))}))
  model.base.forEach((v,i)=>v.forEach((x,j)=>assert.ok(Math.abs(x-hafnia.a*ref.A[i][j])<1e-8)))
  assert.equal(samples.find(([name])=>name.endsWith(' ZrO₂'))[1],14)
})

test('全構造例と欠損セルの CIF・POSCAR を再読込する',()=>{
  assert.equal(samples.length,45)
  for (const [name,n,lengths,sites] of samples) {
    const labels=metrics[systemOf(n)],keys=[...new Set(labels.filter(k=>typeof k==='string'))]
    const params=labels.map(k=>typeof k==='number'?k:lengths[keys.indexOf(k)])
    const model=cell(basis(params),sites.map(([s,...p])=>({s,p:p.map(v=>numeric(String(v)))})),standard[n-1].ops)
    const formula=name.split(' ').at(-1)
    const totals={'Fe₃GeTe₂':12,'HfO₂':12,'ZrO₂':12,'SnSe':8,'LiFePO₄':28,'LiCoO₂':12,'LiNbO₃':30,'CuFeS₂':16,'MoS₂':6}
    if(totals[formula])assert.equal(model.atoms.length,totals[formula],formula)
    if(formula==='Fe₃GeTe₂'){
      const groups=vacancyGroups(model,true)
      assert.equal(groups.get('Fe1').length,4)
      assert.equal(groups.get('Fe2').length,2)
    }
    if(name.includes('Fe₄N'))assert.equal(model.atoms.filter(a=>a.s==='Fe').length,4)
    const expanded=supercell(model,[2,2,2])
    const defect=withVacancies(expanded,new Map([[sites[0][0],15]]),923).model
    for(const cell of [model,primitive(model),expanded,defect])for(const output of formats){
      const result=parse(output(cell))
      assert.deepEqual(positions(result),positions(cell),name)
      parameters(cell.base).forEach((v,i)=>assert.ok(Math.abs(v-parameters(result.base)[i])<1e-9))
    }
  }
})
test('出力したユニットセル、原始胞、スーパーセルを再読込する', () => {
  for (const model of [mixed,primitive(mixed),supercell(mixed,[3,2,1])]) {
    for (const output of formats) {
      const result=parse(output(model))
      assert.deepEqual(positions(result),positions(model))
      parameters(model.base).forEach((p,i)=>assert.ok(Math.abs(parameters(result.base)[i]-p)<1e-9))
    }
  }
  assert.match(exportPOSCAR(mixed),/Li O\n2 2\nDirect/)
  assert.match(exportCIF(mixed),/_space_group_IT_number 1\n/)
})
test('左手系の格子は分率座標と同時に軸を交換する', () => {
  const input=cell([[2,0,0],[0,0,3],[0,4,0]],[{s:'Fe',p:[0.2,0.8,0.3]}])
  for (const output of formats) {
    const result=parse(output(input))
    assert.ok(det(result.base)>0)
    result.atoms[0].p.forEach((x,i)=>assert.ok(Math.abs(x-[0.8,0.2,0.3][i])<1e-12))
  }
})
test('元素行のない POSCAR では仮の元素を CIF に書き込まない', () => {
  const old=parse(exportPOSCAR(mixed).replace('Li O\n',''))
  assert.throws(()=>exportCIF(old),/元素記号/)
  assert.deepEqual(positions(parse(exportPOSCAR(old))),positions(old))
})
