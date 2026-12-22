// Chemeleon-DNG CSP Alex-MP-20 v0.0.2. A single periodic, fully connected graph.
import {loadWeights,gaussian,random} from './chemeleon.mjs'
export const cspSteps=[64,128,256]
const array=n=>new Float32Array(n)
function silu(x){
  for(let i=0;i<x.length;i++)x[i]/=1+Math.exp(-x[i])
  return x
}
function matrix(a,b,transpose=false){
  const out=array(9)
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)for(let k=0;k<3;k++)
    out[3*i+j]+=a[3*i+k]*b[transpose?3*j+k:3*k+j]
  return out
}
export async function loadCSP(read,progress=()=>{}){
  const {meta:{alpha,sigma,sn},tensors:w,linear}=await loadWeights(read,'csp-v1/',progress)
  const d=512,stride=1808
  function norm(x,key){
    const gain=w[key+'.weight'],bias=w[key+'.bias'], y=array(x.length)
    for(let i=0;i<x.length;i+=d){
      let m=0,v=0
      for(let j=0;j<d;j++)m+=x[i+j]
      m/=d
      for(let j=0;j<d;j++)v+=(x[i+j]-m)**2
      const scale=1/Math.sqrt(v/d+1e-5)
      for(let j=0;j<d;j++)y[i+j]=(x[i+j]-m)*scale*gain[j]+bias[j]
    }
    return y
  }
  function predict(atom,t,p,L){
    const n=atom.length,x=array(n*d),edges=array(n*n*stride),nodes=array(n*2*d)
    const gram=matrix(L,L,true)
    for(let i=0;i<n;i++){
      for(let h=0;h<d;h++)x[i*d+h]=w.elements[atom[i]*d+h]+w.time[t*d+h]
      for(let j=0;j<n;j++){
        const k=(i*n+j)*stride+2*d
        edges.set(gram,k)
        for(let a=0;a<3;a++){
          const diff=p[3*j+a]-p[3*i+a],q=diff-Math.floor(diff)
          for(let f=0;f<128;f++){
            const angle=Math.fround(q*w.frequencies[f]),idx=k+9+a*128+f
            edges[idx]=Math.sin(angle)
            edges[idx+384]=Math.cos(angle)
          }
        }
      }
    }
    for(let layer=0;layer<6;layer++){
      const key='csp_layer_'+layer+'.'
      const y=norm(x,key+'layer_norm')
      for(let i=0;i<n;i++)for(let j=0;j<n;j++){
        const k=(i*n+j)*stride
        edges.set(y.subarray(i*d,(i+1)*d),k)
        edges.set(y.subarray(j*d,(j+1)*d),k+d)
      }
      const messages=silu(linear(silu(linear(edges,key+'edge_mlp.0')),key+'edge_mlp.2'))
      nodes.fill(0)
      for(let i=0;i<n;i++){
        nodes.set(y.subarray(i*d,(i+1)*d),i*2*d)
        for(let j=0;j<n;j++)for(let h=0;h<d;h++)
          nodes[i*2*d+d+h]+=messages[(i*n+j)*d+h]/n
      }
      const update=silu(linear(silu(linear(nodes,key+'node_mlp.0')),key+'node_mlp.2'))
      for(let k=0;k<x.length;k++)x[k]+=update[k]
    }
    const y=norm(x,'final_layer_norm'),mean=array(d)
    for(let i=0;i<y.length;i++)mean[i%d]+=y[i]/n
    return {coords:linear(y,'coord_out'),lattice:matrix(linear(mean,'lattice_out'),L)}
  }
  function sample(atom,seed,steps,onStep=()=>{}){
    if(!Array.isArray(atom)||!atom.length||atom.length>20||atom.some(k=>!Number.isInteger(k)||k<1||k>99)||
       !cspSteps.includes(steps)||!Number.isInteger(seed))throw Error('input')
    const normal=gaussian(seed),frames=[]
    const L=array(9).map(normal),p=array(atom.length*3).map(random(seed^0x492ffb))
    // Preserve the high-noise end of the cosine schedule. On skipped steps
    // use the exact cumulative lattice alpha ratio and fractional sigma interval.
    const time=i=>i<8?256-i:Math.round(248*(steps-i)/(steps-8))
    for(let i=0;i<steps;i++){
      const t=time(i),u=time(i+1),a=alpha[t]/alpha[u]
      const out=predict(atom,t,p,L)
      const sd=Math.sqrt((1-a)*(1-alpha[u])/(1-alpha[t]))
      for(let k=0;k<L.length;k++)
        L[k]=(L[k]-(1-a)*out.lattice[k]/Math.sqrt(1-alpha[t]))/Math.sqrt(a)+sd*normal()
      const ds=sigma[t]**2-sigma[u]**2
      const step=(score,size,stdev)=>{
        for(let k=0;k<p.length;k++){
          const f=p[k]-size*sn[t]*score[k]+(u?stdev*normal():0)
          p[k]=f-Math.floor(f)
        }
      }
      step(out.coords,ds,sigma[u]*Math.sqrt(ds)/sigma[t])
      const lr=1e-5*(sigma[t]/sigma[1])**2
      step(predict(atom,t,p,L).coords,lr,Math.sqrt(2*lr))
      // Copy the current cell before the next denoising step modifies L and p.
      const snapshot={atom,base:[0,3,6].map(k=>Array.from(L.subarray(k,k+3))),coords:Array.from(p),step:i+1}
      if(i===0||(i+1)%(steps/8)===0)frames.push(snapshot)
      onStep(i+1,snapshot)
    }
    return frames
  }
  return {sample,predict}
}
