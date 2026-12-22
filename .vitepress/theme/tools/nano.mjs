// Cell centres are the sampling points. IDs start at 1, with 0 outside the specimen.
export const defaults = {
  mode:'nano', shape:'square', width:200, height:200, resolution:512, boundary:'xy',
  count:200, seed:42, spacing:0, relax:0, band:1,
  rate:1, distribution:'log', cv:20, radius:0.5, birth:'all', duration:10,
  habit:'circle', ratio:2, amplitude:8, alignment:'random', direction:0, spread:15
}

export function geometry(p) {
  function check(key, min, max, label, integer=false) {
    const v=p[key]
    if (!Number.isFinite(v) || v<min || v>max || (integer && !Number.isInteger(v)))
      throw Error(label+'（'+min+' ～ '+max+'）')
  }
  check('width',1,100000,'横幅')
  const round=['circle','ellipse'].includes(p.shape)
  const w=p.width, h=['square','circle'].includes(p.shape)?w:p.height
  if(h!==w) check('height',1,100000,'縦幅')
  check('resolution',128,2048,'解像度',true)
  check('count',1,10000,'核数',true)
  check('seed',0,4294967295,'乱数シード',true)
  check('spacing',0,Math.max(w,h),'最小距離')
  check('relax',0,50,'緩和回数',true)
  check('band',0,Math.max(w,h),'粒界幅')
  if(p.alignment!=='random') check('direction',0,360,'基準方位')
  if(p.alignment==='texture') check('spread',0,180,'方位の標準偏差')
  if(p.mode==='nano'){
    check('rate',0.0001,10000,'平均成長速度')
    check('radius',0,Math.max(w,h),'初期核半径')
    if(p.distribution!=='fixed') check('cv',0,p.distribution==='uniform'?57:p.distribution==='two'?99:100,'変動係数')
    if(p.birth!=='all') check('duration',0,100000,'核生成期間')
    if(p.habit==='ellipse') check('ratio',1,20,'長短軸比')
    if(['four','six'].includes(p.habit)) check('amplitude',0,40,'異方性')
  }
  const nx=Math.round(p.resolution*w/Math.max(w,h)), ny=Math.round(p.resolution*h/Math.max(w,h))
  if(Math.min(nx,ny)<8) throw Error('短辺が8画素以上になるように解像度を上げてください。')
  return {w,h,nx,ny,dx:w/nx,dy:h/ny,round,px:!round&&p.boundary!=='open',py:!round&&p.boundary==='xy'}
}

function random(seed) {
  return ()=>{
    seed=(seed+0x6D2B79F5)>>>0
    let t=Math.imul(seed^(seed>>>15),seed|1)
    t^=t+Math.imul(t^(t>>>7),t|61)
    return ((t^(t>>>14))>>>0)/4294967296
  }
}
const normal=r=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r())
const wrap=(x,n)=>(x%n+n)%n
const delta=(x,n,periodic)=>periodic?x-Math.round(x/n)*n:x
const inside=(x,y,g)=>!g.round||((x+.5)/g.nx*2-1)**2+((y+.5)/g.ny*2-1)**2<=1

function speed(p,r){
  if(p.distribution==='fixed'||!p.cv) return p.rate
  const c=p.cv/100
  if(p.distribution==='uniform')return p.rate*(1+Math.sqrt(3)*c*(2*r()-1))
  if(p.distribution==='two')return p.rate*(r()<.5?1-c:1+c)
  if(p.distribution==='normal'){
    let v
    do v=1+c*normal(r); while(v<=0)
    return p.rate*v
  }
  const s=Math.sqrt(Math.log1p(c*c))
  return p.rate*Math.exp(s*normal(r)-s*s/2)
}

// A balanced 2-D tree keeps uniform growth and Lloyd iterations independent
// of the number of pixels per grain. Query periodic images only near a seam.
function nearestSite(sites,g){
  const {dx,dy,w,h,px,py}=g
  function tree(a,axis){
    if(!a.length)return null
    a.sort((s,t)=>axis?s.y-t.y:s.x-t.x)
    const i=a.length>>1
    return {s:a[i],axis,left:tree(a.slice(0,i),!axis),right:tree(a.slice(i+1),!axis)}
  }
  const root=tree(sites.slice(),false)
  let best,id
  function visit(node,x,y){
    if(!node)return
    const {s,axis,left,right}=node, a=(x-s.x)*dx,b=(y-s.y)*dy,d=a*a+b*b
    if(d<best||d===best&&s.id<id){best=d;id=s.id}
    const gap=axis?b:a
    visit(gap<0?left:right,x,y)
    if(gap*gap<=best)visit(gap<0?right:left,x,y)
  }
  return (x,y)=>{
    best=Infinity
    visit(root,x,y)
    const sx=x<g.nx/2?g.nx:-g.nx,sy=y<g.ny/2?g.ny:-g.ny
    const tx=px&&Math.min(x*dx,w-x*dx)**2<=best
    if(tx)visit(root,x+sx,y)
    if(py&&Math.min(y*dy,h-y*dy)**2<=best){
      visit(root,x,y+sy)
      if(tx)visit(root,x+sx,y+sy)
    }
    return id
  }
}

function nuclei(p,g){
  const {nx,ny,px,py,dx,dy}=g
  const position=random(p.seed), rates=random(p.seed^0x96721), angles=random(p.seed^0x58af2), times=random(p.seed^0x81ef1)
  const sites=[], used=new Set()
  // Buckets are at least one exclusion radius wide, including across a seam.
  const bx=Math.max(1,Math.floor(g.w/Math.max(p.spacing,dx)))
  const by=Math.max(1,Math.floor(g.h/Math.max(p.spacing,dy)))
  const buckets=new Map()
  function available(x,y){
    if(!inside(x,y,g)||used.has(y*nx+x))return false
    if(!p.spacing)return true
    const u=Math.floor(x*bx/nx),v=Math.floor(y*by/ny)
    for(let i=u-1;i<=u+1;i++)for(let j=v-1;j<=v+1;j++){
      if(!px&&(i<0||i>=bx)||!py&&(j<0||j>=by))continue
      for(const s of buckets.get(wrap(i,bx)+bx*wrap(j,by))||[]){
        if((delta(x-s.x,nx,px)*dx)**2+(delta(y-s.y,ny,py)*dy)**2<p.spacing**2)return false
      }
    }
    const key=u+bx*v
    if(!buckets.has(key))buckets.set(key,[])
    buckets.get(key).push({x,y})
    return true
  }
  for(let attempt=0;sites.length<p.count;attempt++){
    if(attempt>p.count*100+2000)throw Error('核を配置できません。最小距離や核数を減らすか、解像度を上げてください。')
    const x=Math.floor(position()*nx),y=Math.floor(position()*ny)
    if(!available(x,y))continue
    used.add(y*nx+x)
    const angle=wrap(p.alignment==='random'?angles()*360:p.direction+(p.alignment==='texture'?normal(angles)*p.spread:0),360)
    const theta=angle*Math.PI/180
    const birth=p.mode==='voronoi'||p.birth==='all'||!sites.length?0:times()*p.duration
    const v=p.mode==='voronoi'?1:speed(p,rates)
    sites.push({x,y,id:sites.length+1,v,birth,angle,cos:Math.cos(theta),sin:Math.sin(theta)})
  }
  // Sample the centroids on a coarser mesh for large specimens.
  const step=Math.max(1,Math.ceil(Math.sqrt(nx*ny/Math.max(65536,p.count*24))))
  for(let k=0;k<p.relax;k++){
    const nearest=nearestSite(sites,g)
    const sum=sites.map(()=>[0,0,0])
    for(let y=0;y<ny;y+=step)for(let x=0;x<nx;x+=step){
      if(!inside(x,y,g))continue
      const i=nearest(x,y)-1,s=sites[i],a=sum[i]
      a[0]+=delta(x-s.x,nx,px);a[1]+=delta(y-s.y,ny,py);a[2]++
    }
    let changed=false
    for(const s of sites){
      const [a,b,n]=sum[s.id-1]
      if(!n)continue
      const x=wrap(s.x+Math.round(a/n),nx),y=wrap(s.y+Math.round(b/n),ny)
      if(!inside(x,y,g)||used.has(y*nx+x))continue
      used.delete(s.y*nx+s.x);used.add(y*nx+x)
      s.x=x;s.y=y;changed=true
    }
    if(!changed)break
  }
  return sites
}

// Advance only through a grain's own connected front. A buried candidate
// nucleus loses its queued pixel and cannot grow through an existing grain.
function advance(p,g,sites,owner,time){
  const {nx,ny,dx,dy,px,py}=g
  const heap=new Int32Array(owner.length), pos=new Int32Array(owner.length).fill(-1)
  let size=0
  function put(k,i){heap[k]=i;pos[i]=k}
  function offer(i,t,id){
    if(t>=time[i])return
    time[i]=t;owner[i]=id
    let k=pos[i]<0?size++:pos[i]
    while(k>0){
      const parent=(k-1)>>1
      if(time[heap[parent]]<=t)break
      put(k,heap[parent]);k=parent
    }
    put(k,i)
  }
  function take(){
    const first=heap[0],last=heap[--size]
    let k=0
    while(2*k+1<size){
      let j=2*k+1
      if(j+1<size&&time[heap[j+1]]<time[heap[j]])j++
      if(time[last]<=time[heap[j]])break
      put(k,heap[j]);k=j
    }
    if(size)put(k,last)
    pos[first]=-2
    return first
  }
  for(const s of sites)offer(s.y*nx+s.x,s.birth,s.id)
  const folds=p.habit==='four'?4:p.habit==='six'?6:0
  // The nearest periodic image in Euclidean distance need not arrive first.
  // For a rotated ellipse, minimize the quadratic form along one lattice
  // direction analytically, enumerating only feasible shifts on the other.
  const extents=p.habit==='ellipse'?sites.map(({cos:c,sin:t})=>[
    Math.hypot(p.ratio*c,t),Math.hypot(p.ratio*t,c)
  ]):null
  function ellipse(rx,ry,s){
    const {cos:c,sin:t}=s,R=p.ratio
    const norm=(x,y)=>Math.hypot((x*c+y*t)/R,y*c-x*t)
    let best=norm(rx,ry)
    if((!px&&!py)||R===1)return best
    const [sx,sy]=extents[s.id-1]
    if((!px||best*sx<=g.w/2)&&(!py||best*sy<=g.h/2))return best
    const cross=(R*R-1)*c*t
    if(!px||py&&sx/g.w<=sy/g.h){
      const a=px?Math.ceil((-best*sx-rx)/g.w):0,b=px?Math.floor((best*sx-rx)/g.w):0
      for(let i=a;i<=b;i++){
        const x=rx+i*g.w,y=ry+g.h*Math.round((cross*x/(sx*sx)-ry)/g.h)
        best=Math.min(best,norm(x,y))
      }
    }else{
      const a=py?Math.ceil((-best*sy-ry)/g.h):0,b=py?Math.floor((best*sy-ry)/g.h):0
      for(let j=a;j<=b;j++){
        const y=ry+j*g.h,x=rx+g.w*Math.round((cross*y/(sy*sy)-rx)/g.w)
        best=Math.min(best,norm(x,y))
      }
    }
    return best
  }
  function faceted(rx,ry,s){
    const amp=p.amplitude/100
    const norm=(x,y)=>Math.hypot(x,y)/(1+amp*Math.cos(folds*(Math.atan2(y,x)-s.angle*Math.PI/180)))
    let best=norm(rx,ry)
    const r=best*(1+amp)
    if((!px||r<=g.w/2)&&(!py||r<=g.h/2))return best
    const x0=px?Math.ceil((-r-rx)/g.w):0,x1=px?Math.floor((r-rx)/g.w):0
    const y0=py?Math.ceil((-r-ry)/g.h):0,y1=py?Math.floor((r-ry)/g.h):0
    for(let i=x0;i<=x1;i++)for(let j=y0;j<=y1;j++)if(i||j)best=Math.min(best,norm(rx+i*g.w,ry+j*g.h))
    return best
  }
  // Tabulate the exact wrapped distances for the integer pixel offsets.
  const axis=(n,periodic,scale)=>Float64Array.from({length:2*n-1},(_,k)=>delta(k-n+1,n,periodic)*scale)
  const distX=axis(nx,px,dx),distY=axis(ny,py,dy)
  // Heap times never decrease. For the same nucleus and target pixel,
  // a later predecessor cannot improve max(predecessor time, arrival).
  while(size){
    const i=take(),s=sites[owner[i]-1],x=i%nx,y=(i/nx)|0
    for(let v=y-1;v<=y+1;v++)for(let u=x-1;u<=x+1;u++){
      if(!px&&(u<0||u>=nx)||!py&&(v<0||v>=ny))continue
      const a=u<0?nx-1:u===nx?0:u,b=v<0?ny-1:v===ny?0:v,j=b*nx+a
      if(pos[j]===-2||owner[j]<0||owner[j]===s.id||time[j]<=time[i])continue
      const rx=distX[a-s.x+nx-1],ry=distY[b-s.y+ny-1]
      const d=p.habit==='ellipse'?ellipse(rx,ry,s):folds?faceted(rx,ry,s):Math.sqrt(rx*rx+ry*ry)
      offer(j,Math.max(time[i],s.birth+(d-p.radius)/s.v),s.id)
    }
  }
}

// Contact is a segment between two different grain IDs. Mark both sides
// only from the instant of impingement, never the crystal/amorphous front.
function boundaries(g,owner,time,width){
  const {nx,ny,dx,dy,px,py}=g
  const starts=new Float32Array(owner.length).fill(Infinity)
  if(!width)return starts
  const r=width/2
  let budget=120000000
  function edge(i,j,vertical){
    if(owner[j]<=0||owner[i]===owner[j])return
    const t=Math.max(time[i],time[j])
    const halfX=vertical?0:0.5,halfY=vertical?0.5:0
    const cx=i%nx+halfY,cy=Math.floor(i/nx)+halfX
    const lx=Math.ceil(cx-r/dx-halfX),hx=Math.floor(cx+r/dx+halfX)
    const ly=Math.ceil(cy-r/dy-halfY),hy=Math.floor(cy+r/dy+halfY)
    budget-=(hx-lx+1)*(hy-ly+1)
    if(budget<0)throw Error('粒界の計算範囲が大きすぎます。粒界幅か解像度を下げてください。')
    for(let y=ly;y<=hy;y++){
      if(!py&&(y<0||y>=ny))continue
      const d=Math.max(0,Math.abs(y-cy)-halfY)*dy
      for(let x=lx;x<=hx;x++){
        if(!px&&(x<0||x>=nx))continue
        const k=wrap(y,ny)*nx+wrap(x,nx)
        if(starts[k]<=t||owner[k]!==owner[i]&&owner[k]!==owner[j])continue
        const e=Math.max(0,Math.abs(x-cx)-halfX)*dx
        if(e*e+d*d<=r*r)starts[k]=t
      }
    }
  }
  for(let i=0;i<owner.length;i++)if(owner[i]>0){
    if(i%nx<nx-1)edge(i,i+1,true)
    else if(px)edge(i,i+1-nx,true)
    if(i+nx<owner.length)edge(i,i+nx,false)
    else if(py)edge(i,i+nx-owner.length,false)
  }
  return starts
}

export function simulate(p){
  const g=geometry(p), {nx,ny,dx,dy,px,py}=g
  const sites=nuclei(p,g), owner=new Int32Array(nx*ny), time=new Float64Array(nx*ny).fill(Infinity)
  const uniform=p.mode==='voronoi'||(p.habit==='circle'&&(p.distribution==='fixed'||!p.cv)&&p.birth==='all')
  const nearest=uniform?nearestSite(sites,g):null
  let area=0
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const i=y*nx+x
    if(!inside(x,y,g)){owner[i]=-1;continue}
    area++
    if(!uniform)continue
    const s=sites[nearest(x,y)-1]
    owner[i]=s.id
    const d=Math.hypot(delta(x-s.x,nx,px)*dx,delta(y-s.y,ny,py)*dy)
    time[i]=p.mode==='voronoi'?d:Math.max(0,(d-p.radius)/p.rate)
  }
  if(!uniform)advance(p,g,sites,owner,time)
  const arrival=Float32Array.from(time)
  const contact=boundaries(g,owner,arrival,p.band)
  const sorted=arrival.slice().sort().subarray(0,area)
  if(!Number.isFinite(sorted[area-1]))throw Error('領域を充填できませんでした。条件を変更してください。')
  return {p,g,sites,owner,arrival,contact,sorted,area,end:sorted[area-1]}
}

export function targetTime(model,percent){
  if(!Number.isFinite(percent)||percent<0||percent>100)throw Error('結晶化率は0～100%で指定してください。')
  return percent===0?-1:model.sorted[Math.ceil(percent*model.area/100)-1]
}

export function fraction(m,t){
  let lo=0,hi=m.area
  while(lo<hi){
    const mid=(lo+hi)>>1
    if(m.sorted[mid]<=t)lo=mid+1
    else hi=mid
  }
  return lo/m.area
}

export function measure(m,t){
  const total=new Int32Array(m.sites.length+1), core=new Int32Array(total.length)
  let filled=0,edges=0
  for(let i=0;i<m.owner.length;i++){
    if(m.arrival[i]>t)continue
    const id=m.owner[i]
    total[id]++;filled++
    if(m.contact[i]<=t)edges++
    else core[id]++
  }
  const cell=m.g.dx*m.g.dy
  const grains=[]
  let sum=0,squares=0,min=Infinity,max=0
  for(const s of m.sites){
    const n=total[s.id]
    if(!n)continue
    const d=2*Math.sqrt(n*cell/Math.PI)
    grains.push({...s,d,area:n*cell,core:core[s.id]*cell})
    sum+=d;squares+=d*d;min=Math.min(min,d);max=Math.max(max,d)
  }
  const count=grains.length,mean=sum/(count||1)
  return {grains,count,filled,edges,mean,min:count?min:0,max,sd:Math.sqrt(Math.max(0,squares/(count||1)-mean*mean))}
}
