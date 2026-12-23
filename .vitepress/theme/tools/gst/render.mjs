export const colors={Ge:'#55cdf8',Sb:'#ffad52',Te:'#c39afb',V:'#ffdf55',FCC:'#42e1b1'}
export const groups=[[17,59,273,196,295,182],[60,209,58,69,34,48],[167,198,217,241,67,163]].map(a=>a.map(i=>i-1))
const avg=pts=>[0,1,2].map(k=>pts.reduce((s,r)=>s+r[k],0)/pts.length)
const dist=(a,b)=>Math.hypot(...a.map((x,k)=>x-b[k]))
export function render(ctx,atoms,r,mode,q,v,rc,teCut,az,alt){
 const index=atoms.map(a=>a.el),atom=i=>index[i]+' #'+(i+1),pos=atoms.map(a=>a.r),t=r.t
 const points=[],edges=[]
 const add=(i,label=true,dim=false,mark=false)=>points.push({r:pos[i],color:colors[index[i]],name:label?atom(i):'',dim,mark})
 const link=(i,j,color='#829cb5',dash=false)=>edges.push([pos[i],pos[j],color,dash])
 if(mode===0){
  const near=pos.flatMap((x,i)=>i!==q&&dist(x,pos[q])<rc?[i]:[])
  const blanks=r.sites.filter(s=>s.label==='V'&&s.ids.includes(q))
  const te=pos.flatMap((x,i)=>i!==q&&index[i]==='Te'&&dist(x,pos[q])<teCut?[i]:[])
  for(const i of te)if(!near.includes(i))add(i,false,true)
  add(q,true,false,r.fcc.includes(q))
  for(const i of near){link(q,i);add(i)}
  for(const s of blanks){
   edges.push([pos[q],s.c,colors.V,true]);points.push({r:s.c,color:colors.V,name:'V ?',vac:true})
  }
 }else if(mode===1){
  const active=new Set(r.fcc)
  for(const s of r.sites){
   if(s.k!=null){
    active.add(s.k)
    for(const i of s.ids)link(i,s.k,'#41647a')
   }else if(s.label==='V')points.push({r:s.c,color:colors.V,name:'',vac:true})
  }
  pos.forEach((_,i)=>add(i,false,!active.has(i),active.has(i)))
 }else{
  for(let i=0;i<6;i++){
   const a=v[i],b=v[(i+1)%6]
   add(a,true,false,r.fcc.includes(a)||r.sites.some(s=>s.k===a))
   if(dist(pos[a],pos[b])<rc)link(a,b,'#bad5e4')
  }
  for(let i=0;i<3;i++)if(!i||dist(pos[v[i]],pos[v[i+3]])<rc)link(v[i],v[i+3],'#ffda56',dist(pos[v[i]],pos[v[i+3]])>=rc)
 }
 draw(ctx,points,edges,mode===0?pos[q]:avg(points.map(x=>x.r)),mode,az,alt,t)
}
function draw(ctx,points,edges,center,mode,az,alt,t){
 ctx.setTransform(2,0,0,2,0,0)
 ctx.fillStyle="#102235";ctx.fillRect(0,0,620,420)
 const radius=Math.max(...points.map(o=>dist(o.r,center))),zoom=170/Math.max(1,radius)
 const project=r=>{
  const [x,y,z]=r.map((a,i)=>a-center[i])
  const u=x*Math.cos(az)-y*Math.sin(az),v=x*Math.sin(az)+y*Math.cos(az)
  return [310+zoom*u,210+zoom*(v*Math.sin(alt)-z*Math.cos(alt)),v*Math.cos(alt)+z*Math.sin(alt)]
 }
 ctx.font='bold 15px system-ui';ctx.fillStyle='#d4e6f1';ctx.fillText('F '+t,15,25)
 for(const [a,b,c,d] of edges){
  ctx.beginPath();ctx.moveTo(...project(a));ctx.lineTo(...project(b));ctx.lineWidth=mode===1?1:4
  ctx.strokeStyle=c;ctx.setLineDash(d?[6,5]:[]);ctx.stroke()
 }
 ctx.setLineDash([])
 const labels=[]
 for(const o of points.map(q=>({...q,p:project(q.r)})).sort((a,b)=>Number(b.dim)-Number(a.dim)||a.p[2]-b.p[2])){
  const [x,y]=o.p,s=mode===1?o.dim?5:9:o.dim?10:17
  ctx.globalAlpha=o.dim?.32:1
  ctx.beginPath();ctx.arc(x,y,s,0,2*Math.PI)
  const g=ctx.createRadialGradient(x-s*.3,y-s*.4,0,x,y,s)
  g.addColorStop(0,'#ffffff');g.addColorStop(.47,o.color);g.addColorStop(1,o.color+'92')
  ctx.fillStyle=o.vac?'#102235':g;ctx.fill()
  if(o.mark||o.vac){ctx.strokeStyle=o.vac?colors.V:colors.FCC;ctx.lineWidth=mode===1?2:3;ctx.stroke()}
  if(o.name)labels.push({x,y,label:o.name})
 }
 ctx.globalAlpha=1
 ctx.font='bold 16px system-ui';ctx.textAlign='center'
 const placed=[]
 for(const {x,y,label} of labels){
  let u=x,v=y-25
  for(const [dx,dy] of [[0,-25],[0,35],[47,5],[-47,5],[25,-30],[-25,36],[0,50]]){
   if(y+dy<18||y+dy>414)continue
   if(placed.some(([a,b])=>Math.abs(x+dx-a)<80&&Math.abs(y+dy-b)<21))continue
   if(labels.some(p=>Math.abs(x+dx-p.x)<44&&Math.abs(y+dy-5-p.y)<17))continue
   u=x+dx;v=y+dy;break
  }
  placed.push([u,v])
  ctx.strokeStyle='#102235';ctx.lineWidth=5;ctx.strokeText(label,u,v);ctx.fillStyle='white';ctx.fillText(label,u,v)
 }
 ctx.textAlign='left'
}
