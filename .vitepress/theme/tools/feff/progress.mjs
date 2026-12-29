// Order of the sequential executables in feff-local.py. Each site runs both modes.
const modules=[
 ['rdinp','入力条件と原子配置の読み込み'],['dmdw','振動計算の設定確認'],
 ['atomic','原子ポテンシャルの計算'],['pot','自己無撞着場（SCF）の計算'],
 ['ldos','局所状態密度の処理'],['screen','遮蔽の処理'],['crpa','内殻正孔の応答の処理'],
 ['opconsat','光学応答の設定確認'],['xsph','吸収断面積と散乱位相の計算'],
 ['fms','全多重散乱（FMS）の処理'],['mkgtr','グリーン関数の処理'],
 ['path','散乱経路の探索'],['genfmt','散乱振幅と位相の計算'],['ff2x','吸収スペクトルの合成'],
 ['sfconv','スペクトルの畳み込み処理'],['compton','コンプトン散乱の設定確認'],
 ['eels','電子エネルギー損失計算の設定確認'],['rhorrp','最終モジュールの処理']
]
export function stage(step,indices){
 const match=step.match(/^(\d+)\/(\d+)\s+(EXAFS|XANES)\s*·\s*(\w+)$/)
 if(!match)return null
 const [,site,total,mode,name]=match
 const i=modules.findIndex(([id])=>id===name)
 if(i<0||Number(total)!==indices.length||indices[site-1]==null)return null
 const size=modules.length
 const phases=['EXAFS','XANES'].map((label,j)=>{
  const active=label===mode
  const done=active?i:j===0?size:0
  return {label,active,done}
 })
 return {site:Number(site),total:Number(total),atom:indices[site-1]+1,name,mode,
  title:modules[i][1],size,phases}
}
export function elapsed(seconds){
 const sec=Math.max(0,Math.floor(seconds))
 const pad=n=>String(n).padStart(2,'0')
 return (sec>=3600?Math.floor(sec/3600)+':':'')+pad(Math.floor(sec/60)%60)+':'+pad(sec%60)
}
