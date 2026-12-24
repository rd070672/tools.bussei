import {weights} from '../weights.mjs'
import {shells} from './spinor.mjs'
import {ha} from '../dft/crystal.mjs'
import {dot,norm,unit} from '../../../../src/public/tools/crystal/cell.mjs'

// Include the structure, path and settings in the filename to catch mixed runs.
function tag(data){
  let h=2166136261
  for(const c of JSON.stringify(data))h=Math.imul(h^c.charCodeAt(0),16777619)
  return (h>>>0).toString(16)
}
export function inputs({base,atoms},path,yig,{moment,k,ry,lambda}){
  if(!(moment>0&&moment<=1000&&lambda>0&&lambda<=100&&Number.isInteger(k)&&k>=1&&k<=100&&ry>=10&&ry<=1000))
    throw Error('磁気モーメント・拘束強度・k 点・カットオフの範囲を確認してください。')
  const label=a=>yig&&a.s==='Fe'?'Fe'+a.site:a.s
  const species=[...new Map(atoms.map(a=>[label(a),a.s]))]
  if(!species.some(([,s])=>shells[s]))throw Error('初期偏極には Cr、Mn、Fe、Co、Ni のいずれかが必要です。')
  if(species.some(([,s])=>!weights[s]))throw Error('未対応の元素が含まれています。')
  const positions=atoms.map(a=>label(a)+' '+a.p.join(' ')).join('\n')
  const id=tag([base,positions,path,moment,k,ry,lambda])
  return path.map(({m},i)=>{
    const name='mae_'+id+'_'+String(i+1).padStart(3,'0')
    const initial=species.map(([type,s],j)=>{
      if(!shells[s])return ''
      const [x,y,z]=m.map(t=>type==='Fe1'?-t:t)
      const theta=Math.acos(Math.min(1,Math.max(-1,z)))*180/Math.PI
      const phi=(Math.atan2(y,x)*180/Math.PI+360)%360
      return ' starting_magnetization('+(j+1)+')=0.5, angle1('+(j+1)+')='+theta+', angle2('+(j+1)+')='+phi+','
    })
    return {name,text:[
      '&CONTROL'," calculation='scf', prefix='"+name+"', pseudo_dir='./pseudo/', outdir='./',"," disk_io='none',",'/',
      '&SYSTEM',' ibrav=0, nat='+atoms.length+', ntyp='+species.length+',',
      ' ecutwfc='+ry+', ecutrho='+8*ry+',',
      " occupations='smearing', smearing='fd', degauss=0.002,",
      ' noncolin=.true., lspinorb=.true., nosym=.true., noinv=.true.,',
      ...initial," constrained_magnetization='total', lambda="+lambda+',',
      ...m.map((t,j)=>' fixed_magnetization('+(j+1)+')='+(moment*t).toFixed(12)+','),'/',
      '&ELECTRONS',' conv_thr=1.0d-10, electron_maxstep=200, mixing_beta=0.2,','/',
      'ATOMIC_SPECIES',...species.map(([type,s])=>type+' '+weights[s]+' '+s+'.UPF'),
      'CELL_PARAMETERS angstrom',...base.map(v=>v.join(' ')),
      'ATOMIC_POSITIONS crystal',positions,'K_POINTS automatic',[k,k,k,0,0,0].join(' '),''
    ].join('\n')}
  })
}
export function parseOutput(text,m){
  const matches=[...text.matchAll(/^\s*!\s+total energy\s*=\s*([-+.0-9Ee]+)\s+Ry/gm)]
  const last=[...text.matchAll(/total magnetization\s*=\s*([-+.0-9Ee]+)\s+([-+.0-9Ee]+)\s+([-+.0-9Ee]+)/gi)].at(-1)
  if(matches.length!==1||!text.includes('JOB DONE.')||!text.includes('convergence has been achieved')||text.includes('convergence NOT achieved'))
    throw Error('収束済みの単一 SCF の出力を指定してください。')
  const v=last?.slice(1).map(Number)
  if(!v||!(norm(v)>0&&dot(unit(v),m)>=Math.cos(Math.PI/90)))throw Error('最終磁化の向きを確認してください（許容差 2°）。')
  const energy=Number(matches[0][1])*ha/2
  if(!Number.isFinite(energy))throw Error('全エネルギーを読み取れません。')
  return energy
}
