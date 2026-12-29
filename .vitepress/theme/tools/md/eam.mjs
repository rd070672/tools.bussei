// DYNAMO funcfl, setfl and Finnis–Sinclair tables in LAMMPS metal units.
// Keep the numerical tables out of the application and worker bundles.
const cuNi=['CuNi.eam.alloy',6.394332378]
export const tables={
 Cu:cuNi,Ni:cuNi,CuNi:cuNi,Fe:['Fe_mm.eam.fs',5.3],CuZr:['CuZr_mm.eam.fs',7.6],
 Ag:['Ag_u3.eam',5.550000000000011],Au:['Au_u3.eam',5.550000000000011],
 Al:['Al_jnp.eam',6],NiAl:['NiAlH_jea.eam.alloy',5.65]
}
const atomicNumbers={13:'Al',26:'Fe',28:'Ni',29:'Cu',40:'Zr',47:'Ag',79:'Au'}
const fail=()=>{throw Error('EAM の形式・元素・単位・格子点数を確認してください。')}
function spline(y,dx){
 const n=y.length,d=new Float64Array(n)
 d[0]=y[1]-y[0];d[n-1]=y[n-1]-y[n-2]
 for(let i=1;i<n-1;i++)d[i]=i===1||i===n-2?(y[i+1]-y[i-1])/2:
  (8*(y[i+1]-y[i-1])+y[i-2]-y[i+2])/12
 return (x,out)=>{
  const t=x/dx,i=Math.max(0,Math.min(n-2,Math.floor(t))),u=t-i
  if(u>1||u<0){
   // One radial bin may precede the stated cutoff. No uncontrolled
   // extrapolation into the very high density regime.
   if(u>2.000001||u< -1)throw Error('電子密度が EAM 表の範囲外です。')
   const j=u<0?0:n-1
   out[0]=y[j]+(t-j)*d[j];out[1]=d[j]/dx
   return
  }
  const delta=y[i+1]-y[i],a=3*delta-2*d[i]-d[i+1],b=d[i]+d[i+1]-2*delta
  out[0]=y[i]+u*(d[i]+u*(a+u*b))
  out[1]=(d[i]+u*(2*a+3*u*b))/dx
 }
}
export function parseEam(name,text){
 const single=/\.eam$/i.test(name),fs=/\.eam\.fs$/i.test(name)
 if(!single&&!fs&&!/\.eam\.alloy$/i.test(name)||text.length>12*1024*1024)fail()
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/)
 if(/UNITS:\s*(?!\s*metal\b)\S/i.test(lines[0]))fail()
 const tokens=lines.slice(single?1:3).join(' ').trim().split(/\s+/)
 let at=0
 function number(){
  const v=Number(tokens[at++]?.replace(/[dD]/,'e'))
  if(!Number.isFinite(v))fail()
  return v
 }
 function element(){
  const z=number(),mass=number(),a=number()
  if(!Number.isInteger(z)||mass<=0||a<0||!tokens[at++])fail()
  return atomicNumbers[z]
 }
 const count=single?1:number()
 if(!Number.isInteger(count)||count<1||count>16)fail()
 const symbols=single?[element()]:tokens.slice(at,at+=count)
 if(new Set(symbols).size!==count||symbols.some(s=>!s||!(/^[A-Z][a-z]?$/.test(s))))fail()
 const nf=number(),df=number(),nr=number(),dr=number(),cut=number()
 if(![nf,nr].every(n=>Number.isInteger(n)&&n>=5&&n<=500000)||df<=0||dr<=0||
    cut<=0||cut>Math.min(20,nr*dr*1.000001)||
    tokens.length-at!==count*(nf+(single?0:4)+nr*(fs?count:1))+nr*count*(count+1)/2)fail()
 const read=n=>Float64Array.from({length:n},number)
 const F=[],rho=[],pair=Array.from(symbols,()=>[])
 for(let i=0;i<count;i++){
  if(!single){
   const s=element()
   if(s&&symbols[i]!==s)fail()
  }
  F.push(spline(read(nf),df))
  if(single)pair[0][0]=spline(read(nr).map(z=>27.2*.529*z*z),dr)
  // File block i is the emitting species. Column j is the receiving site.
  rho.push(fs?Array.from(symbols,()=>spline(read(nr),dr)):Array(count).fill(spline(read(nr),dr)))
 }
 if(!single)for(let i=0;i<count;i++)for(let j=0;j<=i;j++)pair[i][j]=pair[j][i]=spline(read(nr),dr)
 return {symbols,cut,F,rho,pair}
}
const cache=new Map()
let lastInput,lastTable
export function eamTable(p,species){
 const custom=p.potential==='customEam'
 if(custom&&lastInput!==p.eamInput){
  lastTable=parseEam(p.eamInput.name,p.eamInput.text)
  lastInput=p.eamInput
 }
 const t=custom?lastTable:cache.get(tables[p.material][0])
 if(!t)throw Error('EAM の係数を読み込んでください。')
 const idx=species.map(s=>t.symbols.indexOf(s))
 if(idx.includes(-1))fail()
 const subset=matrix=>idx.map(i=>idx.map(j=>matrix[i][j]))
 return {F:idx.map(i=>t.F[i]),rho:subset(t.rho),pair:subset(t.pair),cut:t.cut}
}
export function needsEam(p){
 return p.potential==='eam'&&!cache.has(tables[p.material][0])
}
export async function loadEam(p,read=async name=>{
 const response=await fetch('/tools/eam/'+name)
 if(!response.ok)throw Error('EAM の係数を取得できません。')
 return response.text()
}){
 if(!needsEam(p))return
 const [name,cut]=tables[p.material],table=parseEam(name,await read(name))
 if(Math.abs(table.cut-cut)>1e-10)fail()
 cache.set(name,table)
}
