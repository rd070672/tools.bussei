import {pack} from './archive.mjs'
import {save} from '../front/io.mjs'
export async function output(type,{p,bank,rows,row,direct,grid}){
 const name=p.kind+'-fem-'+type+'-'+row.stats.step
 if(type==='archive'){
   const stream=new Blob([pack(p,bank,rows,direct)]).stream().pipeThrough(new CompressionStream('gzip'))
   return save(name+'.mfe',await new Response(stream).blob())
 }
 const lines=[]
 const add=a=>lines.push(a.join(','))
 if(type==='history'){
   const keys=Object.keys(row.stats)
   add(keys);for(const r of rows)add(keys.map(k=>k==='concentration'&&!r.stats.nominal?'':r.stats[k]))
 }else if(type==='cells'){
   if(p.kind==='dft'){
     add(['ex','ey','ez','t',p.method==='nep'?'U_eV':'F_eV','volume_A3','mu_eV','gap_eV','charge','iterations','residual','pressure_GPa'])
     for(const c of [...Object.values(bank),...Object.values(direct)])add([...c.strain,c.energy,c.volume,c.mu,c.gap,c.charge,c.it,c.res,c.pressure])
   }else{
     const keys=['k','delta','time','raw','net','scatter','traction','work','surface','temperature','bridges','connected']
     add(keys);for(const a of Object.values(bank))add(keys.map(k=>a[k]))
   }
 }else if(type==='field'){
   const keys=Object.keys(row.fields).filter(k=>k!=='u')
   add(['element','x_nm','y_nm','ux_nm','uy_nm',...keys])
   grid.cells.forEach(({x,y,ids},i)=>add([i+1,x,y,...[0,1].map(k=>ids.reduce((s,j)=>s+row.fields.u[2*j+k]/3,0)),...keys.map(k=>row.fields[k][i])]))
 }else{
   const a=row.joint
   add(['x_nm','delta_A','traction_GPa','damage','maximum_A','loss_J_m2'])
   a.opening.forEach((v,i)=>add([(p.columns+1-a.opening.length+i)*p.length/p.columns,v,a.traction[i],a.damage[i],a.maximum[i],a.loss[i]]))
 }
 save(name+'.csv',lines.join('\r\n'),'text/csv;charset=utf-8')
}
