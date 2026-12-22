// Chemeleon2 MP-20 v0.0.1 (Hyunsoo Park, MIT), one unpadded crystal per call.
// Time embeddings and adaLN conditioning are fixed for the 50-step DDIM grid.
const array=n=>new Float32Array(n)
const base='mp20-v1/'
export async function loadModel(read,progress=()=>{}){
  const {meta:{alpha,std},tensors,linear}=await loadWeights(read,base,progress)
  return network(alpha,std,tensors,linear)
}
export async function loadWeights(read,folder,progress){
  const meta=JSON.parse(new TextDecoder().decode(await read(folder+'manifest.json')))
  const {chunks}=meta
  const {instance:{exports:{memory,dot}}}=await WebAssembly.instantiate(await read('linear.wasm'))
  const total=chunks.reduce((s,c)=>s+c.size,0)
  memory.grow(Math.ceil(total/65536))
  const input=new Int16Array(memory.buffer,0,3072), sums=new Int32Array(memory.buffer,8192,4*3072)
  const tensors={}, matrices={}
  let offset=65536
  for(const {name,size,sha,tensors:layout} of chunks){
    const data=await read(folder+name)
    const digest=await crypto.subtle.digest('SHA-256',data)
    if(data.byteLength!==size||Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')!==sha)
      throw Error('weights')
    new Uint8Array(memory.buffer,offset,size).set(new Uint8Array(data))
    for(const [key,[start,shape,quant]] of Object.entries(layout)){
      const length=shape.reduce((a,b)=>a*b), pos=offset+start
      if(!quant)tensors[key]=new Float32Array(memory.buffer,pos,length)
      if(shape.length===2)matrices[key]={pos,end:pos+length,shape,quant}
    }
    offset+=size
    progress((offset-65536)/total)
  }
  function linear(x,key){
    const w=key+'.weight', b=tensors[key+'.bias'],scale=tensors[w+'.scale']
    const {pos,end,shape:[rows,cols],quant}=matrices[w]
    const out=array(x.length/cols*rows)
    for(let i=0,y=0;i<x.length;i+=cols){
      if(quant){
        let peak=1e-20
        for(let j=0;j<cols;j++)peak=Math.max(peak,Math.abs(x[i+j]))
        const step=peak/16000
        for(let j=0;j<cols;j++)input[j]=Math.round(x[i+j]/step)
        dot(pos,end,cols*2)
        for(let r=0,k=0;r<rows;r++,k+=4)
          out[y++]=(sums[k]+sums[k+1]+sums[k+2]+sums[k+3])*step*scale[r]+(b?.[r]??0)
      }else{
        const weights=tensors[w]
        for(let r=0,k=0;r<rows;r++){
          let v=b?.[r]??0
          for(let j=0;j<cols;j++)v+=x[i+j]*weights[k++]
          out[y++]=v
        }
      }
    }
    return out
  }
  return {meta,tensors,linear}
}
function network(alpha,std,tensors,linear){
  function attention(x,d,key){
    const qkv=linear(x,key+'.in_proj'), n=x.length/d, y=array(x.length), scores=array(n)
    for(let i=0;i<n;i++)for(let h=0;h<d;h+=64){
      let max=-Infinity, sum=0
      for(let j=0;j<n;j++){
        let s=0, q=i*3*d+h, k=j*3*d+d+h
        for(let z=0;z<64;z++)s+=qkv[q++]*qkv[k++]
        scores[j]=s/8
        max=Math.max(max,scores[j])
      }
      for(let j=0;j<n;j++)sum+=(scores[j]=Math.exp(scores[j]-max))
      for(let j=0;j<n;j++){
        const weight=scores[j]/sum
        let v=j*3*d+2*d+h, p=i*d+h
        for(let z=0;z<64;z++)y[p++]+=weight*qkv[v++]
      }
    }
    return linear(y,key+'.out_proj')
  }
  function norm(x,d,key,mod,start=0){
    const scale=tensors[key+'.weight'],bias=tensors[key+'.bias'],y=array(x.length)
    for(let i=0;i<x.length;i+=d){
      let mean=0,v=0
      for(let j=0;j<d;j++)mean+=x[i+j]
      mean/=d
      for(let j=0;j<d;j++)v+=(x[i+j]-mean)**2
      const r=1/Math.sqrt(v/d+(mod?1e-6:1e-5))
      for(let j=0;j<d;j++){
        const t=(x[i+j]-mean)*r
        y[i+j]=mod?t*(1+mod[start+d+j])+mod[start+j]:t*scale[j]+bias[j]
      }
    }
    return y
  }
  function mlp(x,first,last){
    const t=linear(x,first)
    for(let i=0;i<t.length;i++){
      const a=t[i]
      t[i]=.5*a*(1+Math.tanh(.7978845608028654*(a+.044715*a*a*a)))
    }
    return linear(t,last)
  }
  function residual(x,y,gate,offset){
    for(let i=0;i<x.length;i++)x[i]+=y[i]*(gate?gate[offset+i%768]:1)
    return x
  }
  function noise(z,t){
    const d=768,x=residual(linear(z,'input'),tensors.pos)
    for(let i=0;i<12;i++){
      const k='d'+i, mod=tensors[k+'.mod'],p=t*d*6
      residual(x,attention(norm(x,d,null,mod,p),d,k+'.attn'),mod,p+2*d)
      residual(x,mlp(norm(x,d,null,mod,p+3*d),k+'.mlp.fc1',k+'.mlp.fc2'),mod,p+5*d)
    }
    // Match upstream reshape [1,N,16] -> [1,2N,8] and split on axis 1.
    return linear(norm(x,d,null,tensors.mod,t*d*2),'output').subarray(0,z.length)
  }
  function decode(z){
    const d=512,n=z.length/8, x=residual(linear(z.map(v=>v*std),'post'),tensors.vpos)
    for(let i=0;i<8;i++){
      const k='v'+i
      residual(x,attention(norm(x,d,k+'.norm1'),d,k+'.attn'))
      residual(x,mlp(norm(x,d,k+'.norm2'),k+'.linear1',k+'.linear2'))
    }
    const f=norm(x,d,'norm'),mean=array(d), logits=linear(f,'atom'),atom=[]
    for(let i=0;i<n;i++){
      let best=0
      for(let j=1;j<100;j++)if(logits[i*100+j]>logits[i*100+best])best=j
      atom.push(best||1)
      for(let j=0;j<d;j++)mean[j]+=f[i*d+j]/n
    }
    return {atom,lattice:Array.from(linear(mean,'lattice')),coords:Array.from(linear(f,'coords'))}
  }
  function sample(n,seed,onStep=()=>{}){
    if(!Number.isInteger(n)||n<1||n>20||!Number.isInteger(seed))throw Error('input')
    const normal=gaussian(seed),z=array(n*8),frames=[]
    for(let i=0;i<z.length;i++)z[i]=normal()
    for(let t=49;t>=0;t--){
      const e=noise(z,t),a=alpha[t],prev=alpha[t-1]??1
      const sigma=Math.sqrt((1-prev)/(1-a)*(1-a/prev))
      for(let i=0;i<z.length;i++){
        const clean=(z[i]-Math.sqrt(1-a)*e[i])/Math.sqrt(a)
        z[i]=Math.sqrt(prev)*clean+Math.sqrt(1-prev-sigma*sigma)*e[i]+sigma*normal()
      }
      const step=50-t
      const snapshot=t%5===0||t===49?{...decode(z),step}:undefined
      if(snapshot)frames.push(snapshot)
      onStep(step,snapshot)
    }
    return frames
  }
  return {noise,decode,sample}
}

export function random(seed){
  let state=seed>>>0
  return function uniform(){
    let t=state=(state+0x6D2B79F5)>>>0
    t=Math.imul(t^t>>>15,t|1)
    t^=t+Math.imul(t^t>>>7,t|61)
    return (((t^t>>>14)>>>0)+.5)/4294967296
  }
}
export function gaussian(seed){
  const uniform=random(seed)
  return ()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform())
}
