import {parse} from '../../../src/public/tools/crystal/parse.mjs'
import {norm} from '../../../src/public/tools/crystal/cell.mjs'
import {sitesOf} from '../../../src/public/tools/crystal/rietveld.mjs'
import {exportCIF} from '../../../src/public/tools/crystal/export.mjs'
import {symbols} from '../../../src/public/tools/crystal/cell.mjs'

export function importedModel(text,settings={}){
 const {wave=1.54056,width=.15,low=10,high=90}=settings
 if(!(wave>=.2&&wave<=5&&width>=.02&&width<=3&&low>=1&&high<=175&&low<high))throw Error('回折条件を確認してください。')
 const {base,atoms}=parse(text)
 if(!atoms.length||atoms.some(a=>!symbols.slice(0,98).includes(a.s)))throw Error('散乱因子は H〜Cf に対応しています。')
 const names=[...new Set(atoms.map(a=>a.s))]
 return {id:'import',name:names.join('–')+'（入力構造）',group:'P1',base,wave,width,range:[low,high],
   sites:atoms.map(({s,p,occ})=>[s,...p,occ??1]),
   initial:{a:norm(base[0]),zero:0,W:Math.min(2,width)**2,V:0,U:0,eta:.5,B:.4}}
}

export function refinedCIF(s,p){
 const {a,b=a,c=a}=p
 const base=s.base?s.base.map(row=>row.map(x=>x*a/s.initial.a)):[[a,0,0],[0,b,0],[0,0,c]]
 const atoms=s.base?s.sites.map(([s,x,y,z,occ])=>({s,p:[x,y,z],occ})):
  sitesOf(s,p.pos).flatMap(({s,occ,points})=>points.map(p=>({s,p,occ})))
 return exportCIF({base,atoms})
}
