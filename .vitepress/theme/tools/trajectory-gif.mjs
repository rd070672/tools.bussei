// GIF89a, one global color table and independent full-frame LZW streams.
function compress(indices){
 const bytes=[],table=new Map()
 let bits=0,buffer=0,width=9,next=258
 function emit(code){
  buffer|=code<<bits;bits+=width
  while(bits>=8){bytes.push(buffer&255);buffer>>>=8;bits-=8}
  // The decoder adds its dictionary entry one code later than the encoder.
  if(next===1<<width&&width<12)width++
 }
 emit(256)
 let prefix=indices[0]
 for(let i=1;i<indices.length;i++){
  const k=prefix*256+indices[i],code=table.get(k)
  if(code!==undefined){prefix=code;continue}
  emit(prefix)
  if(next<4096)table.set(k,next++)
  else{emit(256);table.clear();width=9;next=258}
  prefix=indices[i]
 }
 emit(prefix);emit(257)
 if(bits)bytes.push(buffer&255)
 return Uint8Array.from(bytes)
}
const word=x=>[x&255,x>>8]
export function gifEncoder(width,height,fps){
 const header=[71,73,70,56,57,97,...word(width),...word(height),247,0,0]
 for(let i=0;i<216;i++)header.push(Math.floor(i/36)*51,Math.floor(i/6)%6*51,(i%6)*51)
 // Reserve extra levels for the navy background gradient.
 for(let i=0;i<40;i++)header.push(11+Math.round(22*i/39),21+Math.round(32*i/39),40+Math.round(43*i/39))
 header.push(33,255,11,...new TextEncoder().encode('NETSCAPE2.0'),3,1,0,0,0)
 const parts=[Uint8Array.from(header)]
 let frame=0
 return {
  add(rgba){
   const pixels=new Uint8Array(width*height)
   for(let i=0;i<pixels.length;i++){
    const r=rgba[4*i],g=rgba[4*i+1],b=rgba[4*i+2]
    pixels[i]=b>=40&&b<=83&&Math.abs(g-(b-40)*32/43-21)<3&&Math.abs(r-(b-40)*22/43-11)<3
     ?216+Math.round((b-40)*39/43):36*Math.round(r/51)+6*Math.round(g/51)+Math.round(b/51)
   }
   const delay=Math.round(100*(frame+1)/fps)-Math.round(100*frame/fps)
   frame++
   parts.push(Uint8Array.of(33,249,4,4,...word(delay),0,0,44,0,0,0,0,...word(width),...word(height),0,8))
   const data=compress(pixels),blocks=new Uint8Array(data.length+Math.ceil(data.length/255)+1)
   for(let p=0,j=0;p<data.length;p+=255){
    const block=data.subarray(p,p+255)
    blocks[j++]=block.length;blocks.set(block,j);j+=block.length
   }
   parts.push(blocks)
   return blocks.length+19
  },
  finish:()=>new Blob([...parts,Uint8Array.of(59)],{type:'image/gif'})
 }
}
