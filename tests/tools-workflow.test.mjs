import {validateComposition} from '../.vitepress/theme/tools/composition-transfer.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {lookup,splitElements,outside,atoms} from '../.vitepress/theme/tools/element-input.mjs'
import {filterProducts} from '../.vitepress/theme/tools/ellingham.mjs'
import {importedModel,refinedCIF} from '../.vitepress/theme/tools/imported-model.mjs'
import {parse} from '../src/public/tools/crystal/parse.mjs'
import {exportCIF} from '../src/public/tools/crystal/export.mjs'
import {powder} from '../src/public/tools/crystal/powder.mjs'
import {refine} from '../src/public/tools/crystal/rietveld.mjs'

test('元素の入力、複数選択、枠外と内側の余白',()=>{
 assert.equal(atoms.length,118)
 for(const a of atoms)for(const key of [a.name,a.symbol.toLowerCase(),String(a.z)])assert.equal(lookup(key),a)
 assert.deepEqual(splitElements('鉄、 Ni　２９').map(s=>lookup(s).symbol),['Fe','Ni','Cu'])
 const target={getBoundingClientRect:()=>({left:20,right:60,top:20,bottom:60})}
 const event={target,currentTarget:target,clientX:25,clientY:35}
 assert.equal(outside(event),false)
 assert.equal(outside({...event,clientX:5}),true)
 assert.ok(filterProducts('C').flatMap(f=>f.ids).every(id=>id.match(/[A-Z][a-z]?/g).includes('C')))
})

test('任意の斜交格子・部分占有の単色粉末図を独立に再現し CIF に戻す',()=>{
 const cell={base:[[4,0,0],[.45,4.2,0],[.2,.12,5.4]],atoms:[{s:'Fe',p:[.35,.12,.24],occ:.8},{s:'O',p:[.65,.42,.02]}]}
 const settings={low:10,high:90,wave:1.78897,width:.16}
 const sample=importedModel(exportCIF(cell),settings)
 const plot=powder(cell,settings)
 const data={x:Array.from(plot.curve,(_,i)=>plot.low+i*plot.step),y:Array.from(plot.curve,y=>20+y)}
 const r=refine({...settings,sample,data,degree:1,ratio:0,params:{...sample.initial,a:4.002,eta:0,B:0},free:['a'],steps:8,weight:'equal'})
 assert.ok(r.history.at(-1)<.05,r.history.join())
 assert.ok(Math.abs(r.p.a-4)<1e-5)
 const after=parse(refinedCIF(sample,r.p))
 assert.equal(after.atoms[0].occ,.8)
 assert.ok(Math.abs(after.base[1][0]-.45)<1e-5)
})

test('組成を元素の順序を保って at.% に規格化し、未収録の組み合わせを渡さない',()=>{
 assert.deepEqual(validateComposition([['Fe',3],['Ni',1]]),[['Fe',75],['Ni',25]])
 assert.throws(()=>validateComposition([['Fe',1],['Fe',2]]))
 assert.throws(()=>validateComposition([['Fe',1],['Og',2]]))
})
