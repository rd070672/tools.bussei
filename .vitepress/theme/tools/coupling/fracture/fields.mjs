import {downloadResult} from '../../../measure.mjs'
export const common={vm:['ミーゼス応力','GPa'],sx:['σₓ','GPa'],sy:['σᵧ','GPa'],tau:['τₓᵧ','GPa'],ex:['εₓ','%'],ey:['εᵧ','%'],gamma:['γₓᵧ','%'],energy:['弾性エネルギー密度','MJ/m³']}
export const crystal={rss:['最大分解せん断応力','GPa'],plane:['111 面群の最大引張応力','GPa'],
 pressure:['静水圧応力（引張正）','GPa'],stiff:['接線剛性 Cₓₓ','GPa'],ez:['εz','%'],
 b:['等方伸縮 η','%'],d:['直交伸縮 d','%'],s:['せん断成分 t','%'],
 hydro:['体積項','MJ/m³'],ortho:['偏差垂直項','MJ/m³'],shear:['せん断項','MJ/m³']}
export const joints={opening:['界面開口','Å'],traction:['界面反力','GPa'],damage:['損傷変数',''],maximum:['最大開口履歴','Å'],loss:['界面散逸','J/m²']}
export const metrics={
 load:['負荷',''],res:['最大節点残差','N/m'],iter:['平衡反復回数',''],work:['外部仕事 / 幅','nJ/m'],defect:['エネルギー収支差 / 幅','nJ/m'],
 K:['体積弾性率','GPa'],c11:['C₁₁','GPa'],c12:['C₁₂','GPa'],c44:['C₄₄','GPa'],anisotropy:['Zener 異方性比',''],young:['荷重軸のヤング率','GPa'],
 nominal:['公称応力','GPa'],peak:['最大ミーゼス応力','GPa'],maxSlip:crystal.rss,concentration:['ミーゼス応力集中比',''],points:['エネルギー標本数',''],energy:['弾性エネルギー / 幅','nJ/m'],
 calls:['新規微視計算数',''],reaction:['端部反力 / 幅','N/m'],crack:['き裂長さ','nm'],advance:['き裂進展量','nm'],active:['損傷進行域の長さ','nm'],maxT:['界面の最大反力','GPa'],first:['初期き裂先端の開口','Å'],maxGap:['最大開口','Å'],
 stored:['界面蓄積エネルギー / 幅','nJ/m'],diss:['累積界面散逸 / 幅','nJ/m'],bulk:['梁の弾性エネルギー / 幅','nJ/m'],forceError:['界面と端部の力の差','N/m'],strength:['到達した最大結合力','GPa'],separation:['到達開口までの仕事','J/m²']
}
export function png(canvas,name){
 const a=document.createElement('a')
 a.href=canvas.toDataURL();a.download=name+'.png';downloadResult(a)
}
export function strainAt(f,i){
 const mean=(f.ex[i]+f.ey[i])/200
 return [mean+f.d[i]/100,mean-f.d[i]/100,f.ez[i]/100,f.s[i]/100]
}
