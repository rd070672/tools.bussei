// Preserve floating-point statistics and MC observations. Quantize display
// maps only, with an independent range in each saved frame.
export function pack(p,frames){
  const chunks=[],meta=[]
  for(const {maps,fresh,...row} of frames){
    const fields={}
    for(const [k,a] of Object.entries(maps)){
      let lo=Infinity,hi=-Infinity
      for(const v of a){lo=Math.min(lo,v);hi=Math.max(hi,v)}
      fields[k]=[lo,hi]
      const q=Uint16Array.from(a,v=>Math.round(65535*(v-lo)/(hi-lo||1)))
      chunks.push(new Uint8Array(q.buffer))
    }
    for(const [,spins] of fresh)chunks.push(new Uint8Array(spins.buffer))
    meta.push({...row,fields,keys:fresh.map(([key])=>key)})
  }
  const header=new TextEncoder().encode(JSON.stringify({p,meta})+'\n')
  return [header,...chunks]
}

export function unpack(bytes,expected){
  const end=bytes.indexOf(10)
  const {p,meta}=JSON.parse(new TextDecoder().decode(bytes.subarray(0,end)))
  if(JSON.stringify(p)!==JSON.stringify(expected)||meta.length!==p.blocks+1)throw Error('archive')
  let offset=end+1
  function read(n){
    const arr=bytes.slice(offset,offset+n)
    offset+=n
    if(arr.length!==n)throw Error('archive')
    return arr
  }
  const frames=meta.map(({keys,fields,...row},i)=>{
    if(row.step!==i)throw Error('archive')
    const maps={}
    for(const [k,[lo,hi]] of Object.entries(fields)){
      const q=new Uint16Array(read(2*p.n*p.n).buffer)
      maps[k]=Float32Array.from(q,v=>lo+v*(hi-lo)/65535)
    }
    return {...row,maps,fresh:keys.map(key=>[key,new Int8Array(read(p.mc*p.mc).buffer)])}
  })
  if(offset!==bytes.length)throw Error('archive')
  return frames
}
