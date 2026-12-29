import {cell,transform} from './crystal.mjs'
export function dftXYZ(settings){
 const {A,atoms}=cell(settings)
 if(atoms.some(a=>a.parts))throw Error('仮想結晶は、実際の元素を配置したセルに置き換えてください。')
 const base=[[1,0,0],[0,1,0],[0,0,1]].map(v=>transform(A,v,settings.a))
 const rows=atoms.map(({symbol,p})=>[symbol,...transform(A,p,settings.a)].join(' '))
 return [atoms.length,'Lattice="'+base.flat().join(' ')+'"',...rows].join('\n')
}
