import {withSpaceGroup} from '../../../../src/public/tools/crystal/space-symbol.mjs'
import examples from './examples.json' with {type:'json'}
import {build,metrics,subscript} from './analysis.mjs'

export const materials=Object.keys(examples)
export function exampleRows(material){
  return examples[material].map((info,i)=>{
    const model=build(info)
    model.name=withSpaceGroup(subscript(material),info.group)+' · AI 候補 '+(i+1)
    model.credit='Chemeleon-DNG CSP Alex-MP-20 '+material+' #'+(i+1)+' seed '+(info.seed??20261204)+' | unrelaxed'
    return {model,stats:metrics(model),info}
  })
}
