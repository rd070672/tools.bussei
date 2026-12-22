import {standard} from './cell.mjs'

// spglib 2.8.0 international_short, first Hall setting per number as in standard.
// The compact hm field omits underscores. Digits alone are ambiguous (P422 vs P4_2).
const screw={
  4:'P2_1',11:'P2_1/m',14:'P2_1/c',17:'P222_1',18:'P2_12_12',19:'P2_12_12_1',
  20:'C222_1',24:'I2_12_12_1',26:'Pmc2_1',29:'Pca2_1',31:'Pmn2_1',33:'Pna2_1',
  36:'Cmc2_1',76:'P4_1',77:'P4_2',78:'P4_3',80:'I4_1',84:'P4_2/m',
  86:'P4_2/n',88:'I4_1/a',90:'P42_12',91:'P4_122',92:'P4_12_12',93:'P4_222',
  94:'P4_22_12',95:'P4_322',96:'P4_32_12',98:'I4_122',101:'P4_2cm',102:'P4_2nm',
  105:'P4_2mc',106:'P4_2bc',109:'I4_1md',110:'I4_1cd',113:'P-42_1m',114:'P-42_1c',
  131:'P4_2/mmc',132:'P4_2/mcm',133:'P4_2/nbc',134:'P4_2/nnm',135:'P4_2/mbc',136:'P4_2/mnm',
  137:'P4_2/nmc',138:'P4_2/ncm',141:'I4_1/amd',142:'I4_1/acd',144:'P3_1',145:'P3_2',
  151:'P3_112',152:'P3_121',153:'P3_212',154:'P3_221',169:'P6_1',170:'P6_5',
  171:'P6_2',172:'P6_4',173:'P6_3',176:'P6_3/m',178:'P6_122',179:'P6_522',
  180:'P6_222',181:'P6_422',182:'P6_322',185:'P6_3cm',186:'P6_3mc',193:'P6_3/mcm',
  194:'P6_3/mmc',198:'P2_13',199:'I2_13',208:'P4_232',210:'F4_132',212:'P4_332',
  213:'P4_132',214:'I4_132'
}
export function spaceSymbol(group){
  const hm=typeof group==='number'?(screw[group]??standard[group-1]?.hm):group
  return hm?.replace(/_([1-5])/g,(_,n)=>'₀₁₂₃₄₅'[n])??''
}
export function withSpaceGroup(label,group){
  const hm=spaceSymbol(group)
  return hm?label+'（'+hm+'）':label
}
