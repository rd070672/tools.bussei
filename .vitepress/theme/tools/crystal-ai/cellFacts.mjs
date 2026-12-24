import {det,parameters,systemOf,systems} from '../../../../src/public/tools/crystal/cell.mjs'
import {spaceSymbol} from '../../../../src/public/tools/crystal/space-symbol.mjs'

export const volume=base=>Math.abs(det(base))
export const siteLabel=w=>w.element+' '+w.m+w.letter
export const crystalColumns='a_A,b_A,c_A,alpha_deg,beta_deg,gamma_deg,volume_A3,estimated_group_number,estimated_group_symbol,crystal_system,wyckoff_standard,requested_tolerance_A,used_tolerance_A,std_a_A,std_b_A,std_c_A,std_alpha_deg,std_beta_deg,std_gamma_deg,std_volume_A3,std_atoms'
export function crystalFields(model,result,tolerance){
  const n=result?.number
  return [...parameters(model.base),volume(model.base),n,spaceSymbol(n),
    n?systems[systemOf(n)]:'',result?.sites?.map(siteLabel).join(' | '),tolerance,result?.precision,
    ...(n?[...parameters(result.base),volume(result.base),result.count]:Array(8).fill(''))]
}

// Compare only what the cards display. The standard setting can still have
// a different origin or atom order, so keep its Wyckoff data and CSV intact.
export function cellCards(model,result){
  const card=(base,count)=>({
    count,volume:volume(base).toFixed(2),
    params:parameters(base).map((x,i)=>x.toFixed(i<3?3:2))
  })
  const first=card(model.base,model.atoms.length)
  if(!result?.number)return [first]
  const std=card(result.base,result.count)
  return first.count===std.count&&first.volume===std.volume&&first.params.every((v,i)=>v===std.params[i])
    ?[first]:[first,std]
}
