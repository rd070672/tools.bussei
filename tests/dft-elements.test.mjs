import test from 'node:test'
import assert from 'node:assert/strict'
import {fromText} from '../.vitepress/theme/tools/dft/import.mjs'
import {cell,projectors} from '../.vitepress/theme/tools/dft/crystal.mjs'

const valence={Zr:12,Nb:13,Sb:5,Nd:14,Sm:16,Gd:18,Bi:5,Pb:4,Hf:12,Ta:13,Ir:17,Rh:17}
test('POSCAR imports use the requested PADE and PBE GTH potentials',()=>{
  for(const [s,q] of Object.entries(valence)){
    const p=fromText(`${s}\n3.6\n1 0 0\n0 1 0\n0 0 1\n${s}\n1\nDirect\n0 0 0\n`)
    const rare=['Nd','Sm','Gd'].includes(s)
    assert.equal(p.spin,rare,s)
    for(const xc of ['LDA','PBE']){
      const c=cell({...p,xc})
      assert.equal(c.ne,q,s)
      assert.equal(c.atoms[0].name,`GTH-${xc==='LDA'?'PADE':'PBE'}-q${q}`)
      assert.equal(c.atoms[0].channels.length,rare?4:3)
    }
  }
})

test('GTH f-channel kernel obeys the l=3 addition theorem, including at Gamma',()=>{
  const atoms=[{p:[0,0,0],channels:[[1,[[-2]],3]]}]
  const dot=(a,b)=>a.reduce((v,x,k)=>v+x*b[k],0)
  const waves=[[0,0,0],[1,0,0],[0,0,-1],[1,-.3,.4],[-.6,.8,1.2]].map(q=>({h:q,q,kin:dot(q,q)/2}))
  const {size,count,beta,betaH}=projectors({atoms,pairs:[0],volume:1},waves)
  assert.equal(count,7)
  const norm2=(2*Math.PI)**3*2/(105*Math.sqrt(Math.PI)/16)
  for(const [i,a] of waves.entries())for(const [j,b] of waves.entries()){
    const d=dot(a.q,b.q)
    const legendre=(5*d**3-3*d*dot(a.q,a.q)*dot(b.q,b.q))/2
    const expected=-2*norm2*Math.exp(-a.kin-b.kin)*7/(4*Math.PI)*legendre
    let actual=0
    for(let m=0;m<count;m++)actual+=beta[i+m*size]*betaH[j+m*size]
    assert.ok(Math.abs(actual-expected)<1e-11)
  }
})
