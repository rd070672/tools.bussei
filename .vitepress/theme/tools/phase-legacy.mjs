import {parameters,settings} from './solidification.mjs'
import {defaults,validate} from './phase-models.mjs'

// Decode v1 positional links using their original field and option orders.
// New energy terms retain their default coefficients.
const modes=['solid','grain','spinodal','precip','recrystal','martensite','order','crack','corrosion']
const initial={
 grain:'layout count boundary gamma width boost pins pinRadius',
 recrystal:'layout count nuclei stored boundary gamma width',
 spinodal:'mean noise well kappa',precip:'count radius matrix well kappa',
 martensite:'a noise well kappa',order:'a noise well kappa',
 crack:'law gc length load notch',corrosion:'pit drive barrier diffusion'
}
const choices={
 layout:['random','bimodal','circle'],boundary:['periodic','closed'],well:['fourth','sixth'],
 law:['at1','at2'],elastic:['off','fixed','periodic'],n:[64,128]
}
export function readLegacy(cells){
 let i=0
 function read(options){
  const [kind,value]=cells[i++]
  if(options&&kind==='s'&&Number.isInteger(value)&&options[value]!=null)return options[value]
  if(!options&&kind==='n'&&typeof value==='string'&&value.trim()&&Number.isFinite(+value))return +value
  throw Error('Invalid settings')
 }
 const legacy=/^snnnnns(n{8})?n?c$/.test(cells.map(c=>c[0]).join(''))
 const mode=legacy?'solid':read(modes)
 if(mode==='solid'){
  const p=parameters(read(['NiCu','SiAs']))
  for(const k of ['c0','under','anis','angle','steps'])p[k]=read()
  p.n=read([64,96,128,160,192])
  if(cells.length-i>=9)for(const k of ['tm','slope','k','D','diff','heat','noise','seed'])p[k]=read()
  if(legacy&&cells.length-i===2)read() // playback slider
  if(cells.length!==i+1||cells[i][0]!=='c'||![0,1].includes(cells[i][1]))throw Error('Invalid settings')
  settings(p)
  return {p,adaptive:!!cells[i][1]}
 }
 const p=defaults(mode)
 for(const k of [...initial[mode].split(' '),'elastic','strength','mobility','n','steps','seed']){
  if(!(k in p)||k==='strength'&&p.elastic==='off'||k==='pinRadius'&&!p.pins||k==='count'&&p.layout==='circle')continue
  p[k]=read(choices[k])
 }
 if(i!==cells.length)throw Error('Invalid settings')
 validate(p)
 return {p}
}
