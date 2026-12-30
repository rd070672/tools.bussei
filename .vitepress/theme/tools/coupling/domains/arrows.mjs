// Sample the in-plane projection on the same cell centres as MapView.
export function arrows(m){
 return ctx=>{
   const n=Math.sqrt(m.length/3),skip=Math.max(1,Math.round(n/16)),scale=760/n
   ctx.save()
   ctx.lineWidth=2.3;ctx.strokeStyle='#fff';ctx.shadowBlur=3;ctx.shadowColor='#061028'
   ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath()
   for(let y=Math.floor(skip/2);y<n;y+=skip)for(let x=Math.floor(skip/2);x<n;x+=skip){
     const i=3*(y*n+x),u=m[i],v=m[i+1],a=30+scale*(x+.5),b=30+scale*(y+.5)
     const r=.33*scale*skip,X=a+u*r,Y=b+v*r
     ctx.moveTo(a-u*r,b-v*r);ctx.lineTo(X,Y)
     ctx.lineTo(X-r*(.65*u+.37*v),Y-r*(.65*v-.37*u))
     ctx.moveTo(X,Y);ctx.lineTo(X-r*(.65*u-.37*v),Y-r*(.65*v+.37*u))
   }
   ctx.stroke();ctx.restore()
 }
}
