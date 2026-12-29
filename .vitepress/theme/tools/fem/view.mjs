import {region,labels} from './model.mjs'

export const fmt=v=>Number.isFinite(v)?Number(v.toPrecision(5)):'—'
export function centroids(g,data,field){
 if(!nodalField(g,data,field))return data
 return Float64Array.from(g.cells,({ids:[a,b,c]})=>(data[a]+data[b]+data[c])/3)
}
// Small unstructured meshes can have as many nodes as elements.
const nodalField=(g,data,key)=>g.irregular&&key?key==='ux'||key==='uy':data.length===g.nodes.length
export function section(g,samples,index,vertical){
 if(g.irregular){
  const axis=vertical?1:0,level=vertical?g.cells[index].x:g.cells[index].y
  const cuts=[]
  g.cells.forEach(({ids},i)=>{
   const hits=[]
   ids.forEach((j,k)=>{
    const a=g.nodes[j],b=g.nodes[ids[(k+1)%3]]
    const u=a[1-axis],v=b[1-axis]
    if((u>level)!==(v>level))hits.push(a[axis]+(level-u)/(v-u)*(b[axis]-a[axis]))
   })
   if(hits.length===2&&Math.abs(hits[0]-hits[1])>1e-10)cuts.push([Math.min(...hits),Math.max(...hits),i])
  })
  cuts.sort((a,b)=>a[0]-b[0])
  return cuts.map(([a,b,i],k)=>[(a+b)/2,samples[i],i,k>0&&a-cuts[k-1][1]>1e-8])
 }
 const row=vertical?'i':'j',axis=vertical?'y':'x'
 return g.cells.map((c,i)=>({c,i})).filter(({c})=>c[row]===g.cells[index][row])
  .sort((a,b)=>a.c[axis]-b.c[axis]).map(({c,i})=>[c[axis],samples[i],i])
}
const stops=[[13,23,58],[28,82,158],[15,175,198],[239,213,96],[243,78,56]]
function color(t){
 const v=Math.max(0,Math.min(4,t*4)),i=Math.min(3,Math.floor(v))
 return 'rgb('+stops[i].map((x,j)=>Math.round(x+(v-i)*(stops[i+1][j]-x))).join(',')+')'
}

export function draw(canvas,p,g,{samples,range,selected,profile,mesh,values,amplify,crack,unit='mm'}){
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height
 ctx.fillStyle='#f2f5fa';ctx.fillRect(0,0,w,h)
 const factor=amplify&&values?.ux?amplify:0
 const points=g.nodes.map(([x,y],i)=>[x+(factor?factor*values.ux[i]:0),y+(factor?factor*values.uy[i]:0)])
 const scale=Math.min((w-108)/(p.length*1.1),(h-86)/(p.height*1.12))
 const X=x=>60+x*scale,Y=y=>h-54-y*scale
 const [lo,hi]=range||[0,1],flat=hi-lo<=1e-10*Math.max(1e-16,Math.abs(hi),Math.abs(lo))
 const centers=[]
 const triangle=ids=>{
  ctx.beginPath()
  for(const i of ids)ctx.lineTo(X(points[i][0]),Y(points[i][1]))
  ctx.closePath()
 }
 g.cells.forEach((cell,e)=>{
  const {ids}=cell
  centers.push([0,1].map(k=>ids.reduce((s,i)=>s+points[i][k],0)/3))
  triangle(ids)
  ctx.fillStyle=samples?color(flat ? 0.5 : (samples[e]-lo)/(hi-lo)):['#c6dcf4','#66c8ba','#ff9163','#4d76bb'][region(p,g,cell)]
  ctx.fill();ctx.lineWidth=mesh||!samples?1.15:1
  ctx.strokeStyle=mesh||!samples?'#14264469':ctx.fillStyle;ctx.stroke()
 })
 ctx.strokeStyle='#374966';ctx.lineWidth=2
 ctx.beginPath();ctx.moveTo(X(0),Y(p.height)+1);ctx.lineTo(X(0),Y(0));ctx.lineTo(X(p.length),Y(0));ctx.stroke()
 ctx.fillStyle='#17253f';ctx.font='26px sans-serif'
 ctx.fillText('0',X(0)-22,Y(0)+25)
 const dimension=v=>fmt(v/(unit==='m'?1000:1))+' '+unit
 ctx.fillText('y   '+dimension(p.height),X(0),Math.max(25,Y(p.height)-13-(factor ? 0.08*p.height*scale : 0)))
 ctx.textAlign='right';ctx.fillText('x   '+dimension(p.length),X(p.length),Y(0)+32);ctx.textAlign='left'
 if(p.mode==='crack'){
  const tip=Math.round((crack??p.initial)*g.nx/p.length)
  ctx.beginPath()
  for(let i=0;i<=tip;i++){
   const [x,y]=points[i*g.step];ctx.lineTo(X(x),Y(y))
  }
  ctx.strokeStyle='#d22760';ctx.lineWidth=6;ctx.stroke()
  ctx.fillStyle='#d22760';ctx.beginPath();ctx.arc(X(tip*p.length/g.nx),Y(0),9,0,2*Math.PI);ctx.fill()
 }
 if(samples){
  ctx.beginPath()
  for(const [,,i,gap] of profile)ctx[gap?'moveTo':'lineTo'](X(centers[i][0]),Y(centers[i][1]))
  ctx.strokeStyle='#0d173a';ctx.lineWidth=4;ctx.stroke()
  ctx.strokeStyle='#ffffff';ctx.lineWidth=2;ctx.stroke()
  const [x,y]=centers[selected]
  ctx.beginPath();ctx.arc(X(x),Y(y),8,0,2*Math.PI)
  ctx.fillStyle='#17253f';ctx.fill();ctx.lineWidth=3;ctx.stroke()
 }
 // Hit-test the actual triangles, including the exaggerated displacements.
 return (x,y)=>g.cells.findIndex(({ids})=>ids.every((a,k)=>{
  const b=ids[(k+1)%3],ax=X(points[a][0]),ay=Y(points[a][1])
  return (X(points[b][0])-ax)*(y-ay)-(Y(points[b][1])-ay)*(x-ax)<=1e-7
 }))
}
export function snapshot(canvas,title,[lo,hi]){
 const out=document.createElement('canvas')
 out.width=canvas.width;out.height=canvas.height+118
 const c=out.getContext('2d')
 c.fillStyle='#f2f5fa';c.fillRect(0,0,out.width,out.height);c.drawImage(canvas,0,54)
 c.fillStyle='#17253f';c.font='bold 24px sans-serif';c.fillText(title,30,37,out.width-60)
 const grad=c.createLinearGradient(210,0,out.width-210,0)
 stops.forEach((s,i)=>grad.addColorStop(i/4,'rgb('+s.join(',')+')'))
 c.fillStyle=grad;c.fillRect(210,out.height-45,out.width-420,18)
 c.fillStyle='#17253f';c.fillText(fmt(lo),32,out.height-26,170)
 c.textAlign='right';c.fillText(fmt(hi),out.width-32,out.height-26,170)
 return out
}

export function table(g,values,nodal){
 const keys=Object.keys(values).filter(k=>nodalField(g,values[k],k)===nodal)
 const header=keys.map(k=>labels[k])
 if(nodal)return [['node','x_mm','y_mm',...header],...g.nodes.map(([x,y],i)=>[i,x,y,...keys.map(k=>values[k][i])])]
 return [['element','node_a','node_b','node_c','x_mm','y_mm',...header],...g.cells.map(({ids,x,y},i)=>[i,...ids,x,y,...keys.map(k=>values[k][i])])]
}
