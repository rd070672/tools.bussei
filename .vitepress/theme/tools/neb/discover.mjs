import {kB} from './path.mjs'
// Four basins coupled by xy. Energy in eV, coordinates in Å.
export function surface([x,y]){
 const a=.42,b=.32,c=.12
 const energy=a*(1-x*x)**2+b*(1-y*y)**2+c*x*y
 const g=[4*a*x*(x*x-1)+c*y,4*b*y*(y*y-1)+c*x]
 const h=4*a*(3*x*x-1),j=4*b*(3*y*y-1)
 return {energy,g,h,j,c,det:h*j-c*c,low:(h+j-Math.hypot(h-j,2*c))/2}
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function minimum(p){
 for(let i=0;i<600;i++){
  const {g,h,det}=surface(p)
  if(Math.hypot(...g)<1e-7)return h>0&&det>0?p:null
  p=p.map((v,k)=>v-.12*g[k])
 }
 return null
}
function stationary(p){
 for(let i=0;i<60;i++){
  const {g,h,j,c,det,low}=surface(p)
  if(Math.abs(det)<1e-8)return
  if(Math.hypot(...g)<1e-8){
   if(det>=0)return
   // Verify both downhill branches along the negative Hessian eigenvector.
   const axis=[c,low-h],dr=.04/Math.hypot(...axis)
   const ends=[-1,1].map(sign=>minimum(p.map((v,k)=>v+sign*dr*axis[k])))
   if(ends.every(Boolean)&&dist(...ends)>.1)return {peak:p,ends}
   return
  }
  const delta=[(j*g[0]-c*g[1])/det,(h*g[1]-c*g[0])/det]
  const scale=Math.min(1,.35/Math.hypot(...delta))
  p=p.map((v,k)=>v-scale*delta[k])
 }
}
export function discover(temperature,steps,seed,trials){
 if(![temperature,steps,seed,trials].every(Number.isFinite)||![steps,seed,trials].every(Number.isInteger)
  ||temperature<250||temperature>1200||steps<1||steps>500||trials<1||trials>500)throw Error('range')
 let state=seed>>>0,time=0,x=minimum([-1,-1])
 const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)+.5)/4294967296
 const cache=[],events=[]
 for(let i=0;i<steps;i++){
  let list=cache.find(a=>dist(a.x,x)<1e-4)
  if(!list){
   const exits=[]
   for(let j=0;j<trials;j++){
    const angle=2*Math.PI*random(),r=.65+.85*random()
    const s=stationary([x[0]+r*Math.cos(angle),x[1]+r*Math.sin(angle)])
    if(!s||exits.some(a=>dist(a.peak,s.peak)<1e-4))continue
    const side=s.ends.findIndex(p=>dist(x,p)<1e-4)
    if(side<0)continue
    const barrier=surface(s.peak).energy-surface(x).energy
    exits.push({peak:s.peak,to:s.ends[1-side],barrier,k:1e13*Math.exp(-barrier/(kB*temperature))})
   }
   if(!exits.length)throw Error('search')
   list={x,exits}
   cache.push(list)
  }
  const total=list.exits.reduce((a,b)=>a+b.k,0)
  let pick=total*random()
  const exit=list.exits.find(a=>(pick-=a.k)<0)||list.exits.at(-1)
  const wait=-Math.log(random())/total
  time+=wait
  events.push({from:x,...exit,exits:list.exits,computed:cache.length,time,wait})
  x=exit.to
 }
 return events
}
