// WebP's lossy VP8 payload is an independent WebM keyframe.
// Use the saved frame indices as the clock even when rendering is slow.
const bytes=(...parts)=>new Uint8Array(parts)
const uint=(n,width=1)=>{
 while(n>=256**width)width++
 return Uint8Array.from({length:width},(_,i)=>Math.floor(n/256**(width-1-i))%256)
}
function size(n){
 let width=1
 while(n>=128**width-1)width++
 return uint(128**width+n,width)
}
function tag(id,...items){
 const payload=new Blob(items.map(v=>typeof v==='number'?uint(v):v))
 return new Blob([uint(id),size(payload.size),payload])
}
export function vp8Frame(data){
 const view=new DataView(data),id=i=>view.getUint32(i,false)
 if(id(0)!==0x52494646||id(8)!==0x57454250)throw Error('WebP に対応したブラウザを使用してください。')
 for(let i=12;i+8<=data.byteLength;){
  const n=view.getUint32(i+4,true)
  if(id(i)===0x56503820&&i+8+n<=data.byteLength)return new Uint8Array(data,i+8,n)
  i+=8+n+n%2
 }
 throw Error('VP8 でフレームを保存できません。')
}
export function webm(frames,width,height,fps){
 const header=tag(0x1a45dfa3,tag(0x4286,1),tag(0x42f7,1),tag(0x42f2,4),tag(0x42f3,8),tag(0x4282,'webm'),tag(0x4287,2),tag(0x4285,2))
 const duration=new ArrayBuffer(8)
 new DataView(duration).setFloat64(0,frames.length*1000/fps,false)
 const info=tag(0x1549a966,tag(0x2ad7b1,1000000),tag(0x4489,duration),tag(0x4d80,'Bussei'),tag(0x5741,'Bussei'))
 const video=tag(0xe0,tag(0xb0,width),tag(0xba,height))
 const track=tag(0x1654ae6b,tag(0xae,tag(0xd7,1),tag(0x73c5,1),tag(0x83,1),tag(0x86,'V_VP8'),tag(0x23e383,Math.round(1e9/fps)),video))
 const clusters=frames.map((data,i)=>tag(0x1f43b675,tag(0xe7,Math.round(i*1000/fps)),tag(0xa3,bytes(0x81,0,0,0x80),data)))
 return new Blob([header,tag(0x18538067,info,track,...clusters)],{type:'video/webm'})
}
export async function capture(canvas){
 const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.88))
 if(!image)throw Error('画像を取得できません。')
 return vp8Frame(await image.arrayBuffer())
}
