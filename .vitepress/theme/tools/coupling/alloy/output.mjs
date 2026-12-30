import {save} from '../front/io.mjs'
import {pack} from './archive.mjs'
import {tags} from './electronic.mjs'
export const outputs={history:'全ステップ履歴 CSV',pf:'PF 全格子 CSV',
   cells:'電子状態一覧 CSV',rho:'選択セルの密度 CSV',
   levels:'選択セルの固有値 CSV',scf:'選択セルの SCF 履歴 CSV',
   dos:'状態密度 CSV',archive:'再生用データ一式'}
export async function output(kind,p,bank,rows,row,fields,cell,spectrum){
 const name='DFT-PF-'+row.stats.index+'-'+kind
 if(kind==='archive'){
   const stream=new Blob([pack(p,bank,rows)]).stream().pipeThrough(new CompressionStream('gzip'))
   return save(name+'.dpf',await new Response(stream).blob())
 }
 const lines=[]
 const add=(...v)=>lines.push(v.join(','))
 if(kind==='history'){
   const keys=Object.keys(rows[0].stats)
   add(...keys)
   for(const r of rows)add(...keys.map(k=>k==='wave'&&(!r.stats.wave||r.stats.std<1e-14)?'':r.stats[k]))
 }else if(kind==='pf'){
   const a=Object.values(fields),h=p.length/p.n
   add('x_nm','y_nm','Ge','mu_eV','interface_eV','filtered_Ge','displacement_mu_eV','displacement_F_eV_atom','local_mu_eV','mix_eV_atom','curvature_eV','grad_nm-1','flux_nm_s','rate_s-1','Ge_change')
   for(let i=0;i<row.c.length;i++)add((i%p.n+.5)*h,(Math.floor(i/p.n)+.5)*h,...a.map(v=>v[i]))
 }else if(kind==='cells'){
   if(p.method==='nep'){
     add('Ge','a_A','cell','E_eV_atom','P_GPa','max_abs_force_component_eV_A')
     for(const k of row.model.keys)for(const t of bank[k].cells)if(t)
       add(bank[k].x,bank[k].a,tags[t.j],t.F,t.pressure,t.maxForce)
   }else{
   add('Ge','a_A','cell','F_eV_atom','Ef_eV','gap_eV','ne','iterations','residual')
   for(const k of row.model.keys)for(const t of bank[k].cells)if(t)
     add(bank[k].x,bank[k].a,tags[t.j],t.F,t.ef,t.gap,t.ne,t.it,t.residual)
   }
 }else if(kind==='rho'){
   add('u_primitive','v_primitive','w_primitive','rho_e_A-3')
   const [a,b,c]=cell.grid
   cell.rho.forEach((v,i)=>add(Math.floor(i/b/c)/a,Math.floor(i/c)%b/b,i%c/c,v))
 }else if(kind==='levels'){
   add('E_minus_Ef_eV','weight','occupation','band','kx','ky','kz')
   for(const v of cell.levels)add(...v)
 }else if(kind==='scf'){
   add('iteration','F_eV_atom','residual')
   cell.history.forEach((v,i)=>add(i+1,...v))
 }else if(kind==='dos'){
   add('E_minus_Ef_eV','Ge_poor_per_eV_cell','Ge_rich_per_eV_cell')
   spectrum.x.forEach((e,i)=>add(e,spectrum.other[i],spectrum.y[i]))
 }
 save(name+'.csv',lines.join('\r\n'),'text/csv;charset=utf-8')
}
