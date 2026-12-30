// Rows are displayable snapshots. Never select a hidden substep or assume uniform stride.
export function milestones(id,rows,p) {
 const s=rows.map(r=>r.stats),last=s.length-1
 if(last<1)return null
 const series=[],events=[]
 const metric=(key,unit,label,scale=1)=>{
   const values=s.map(t=>Number.isFinite(t[key])?scale*t[key]:NaN)
   if(!values.every(Number.isFinite))return
   const lo=Math.min(...values),hi=Math.max(...values)
   const x=i=>100*((s[i].step??s[i].index)-(s[0].step??s[0].index))/((s[last].step??s[last].index)-(s[0].step??s[0].index)||1)
   const y=i=>hi===lo?16:28-24*(values[i]-lo)/(hi-lo)
   const points=values.map((_,i)=>[x(i),y(i)])
   series.push({key,label,unit,values,points,path:points.map(([a,b])=>a.toFixed(2)+','+b.toFixed(2)).join(' ')})
 }
 function mark(i,label){
   if(i>0&&i<=last&&!events.some(e=>e.i===i))events.push({i,label})
 }
 function peak(fn,...label){
   const v=s.map(fn)
   if(!v.every(Number.isFinite)||Math.max(...v)-Math.min(...v)<1e-12)return
   mark(v.indexOf(Math.max(...v)),...label)
 }
 function change(key){
   return (t,i)=>i?Math.abs(t[key]-s[i-1][key]):0
 }
 function crossings(key,label){
   let sign=0,count=0
   for(const [i,t] of s.entries()){
     const x=t[key]
     if(Math.abs(x)<1e-10)continue
     if(sign*x<0){
       mark(i,label)
       if(++count===2)break
     }
     sign=Math.sign(x)
   }
 }
 let note
 switch(id){
 case 'dft-md':
   metric('dft','eV/Å','電子系の復元力')
   metric('q','Å','光学モードの変位')
   crossings('q','変位の符号反転')
   note='変位に対する復元力を電子状態から補正し、原子の振動を追います。'
   break
 case 'vacancy':
   metric('correction','eV/Å','DFT 補正力')
   metric('progress','%','原子の経路方向変位 / 格子点間隔',100)
   mark(s.findIndex(t=>t.progress>=.5),'経路の中点通過')
   mark(s.findIndex(t=>t.next===1&&t.old===0),'B 占有・A 空位')
   note=p.spring?'ばねで原子を誘導しています。空孔は原子の移動と逆向きに移ります。':'誘導なしの熱運動です。短時間では空孔が移動しない場合があります。'
   break
 case 'dft-pf':
   metric('aHi','Å','高濃度側の格子定数')
   metric('std','','組成の標準偏差')
   peak(t=>-t.std,'組成分散の最小')
   peak(change('std'),'σ の最大変化')
   note='代表組成のセルから混合自由エネルギーを更新し、相分離に伴う組成の広がりを追います。'
   break
 case 'dft-fem':
   metric('points','','結晶の変形標本数')
   metric('peak','GPa','最大ミーゼス応力')
   mark(s.findIndex(t=>t.points>s[0].points),'標本の追加')
   peak(t=>t.peak,'最大応力')
   note='局所ひずみが標本範囲を超えると、結晶の変形エネルギーを追加評価します。'
   break
 case 'dft-llg':
   metric('exchange','MJ/m³','交換エネルギー密度')
   metric('projection','','磁場軸への磁化投影')
   crossings('projection','磁化反転')
   if(!events.length)peak(change('projection'),'磁化の最大変化')
   note='交換スティフネス A が磁化の空間変化を制約します。高トルク点の磁化方向で異方性を再評価します。'
   break
 case 'md-pf':
   metric('Q','','平均結晶秩序 Q')
   metric('solid','%','固相率',100)
   peak(change('solid'),'固相率の最大変化')
   peak(t=>t.interfaceT,'界面温度の最高点')
   note='Q の傾きから界面速度を推定し、凝固潜熱を含む界面温度を MD に戻します。横軸は共通の連成ステップです。'
   break
 case 'md-fem':
   metric('strength','GPa','取得済みの最大結合力 / 面積')
   metric('crack','nm','き裂長さ')
   peak(t=>t.reaction,'最大反力')
   mark(s.findIndex(t=>t.advance>1e-8),'き裂進展開始')
   note='MD の開口と結合力の関係を界面に適用します。最大反力とき裂が進み始める時点に注目してください。'
   break
 case 'pf-fem':{
   const stress=p.bc==='shear'?'tau':p.bc==='y'?'sy':'sx'
   metric('phase','%','変態相の面積率',100)
   metric(stress,'MPa','平均応力 '+({sx:'σxx',sy:'σyy',tau:'τxy'})[stress])
   mark(s.findIndex((t,i)=>i&&s[i-1].phase<.5&&t.phase>=.5),'変態相 50% 到達')
   crossings(stress,'応力反転')
   note='変態ひずみが応力分布を変え、弾性エネルギーが次の変態を左右します。'
   break
 }
 case 'pf-llg':
   metric('deviation','','組成の標準偏差')
   metric('overlap','','界面と磁壁の重なり')
   peak(t=>t.overlap,'最大の重なり')
   peak(change('deviation'),'σ の最大変化')
   note='組成による磁気定数の変化と、磁気エネルギーによる組成への寄与を連成しています。'
 }
 if(series.length!==2)return null
 if(!events.length&&last>1)mark(Math.round(last/2),'中間')
 const links=[{i:0,label:'初期'},...events.sort((a,b)=>a.i-b.i)]
 if(!events.some(e=>e.i===last))links.push({i:last,label:'最新'})
 return {series,links,note}
}

// Quantities passed at the displayed step, separate from supplied coefficients.
export function transfer(id,p,s,calc){
 const rows=[]
 const value=(name,v,unit='')=>name+' = '+(Number.isFinite(v)?Number(v.toPrecision(5)):'—')+(unit?' '+unit:'')
 const add=(description,...numbers)=>rows.push({description,numbers})
 switch(id){
 case 'dft-pf':
   if(p.autoGradient){
     add('混合エネルギーと勾配係数の推定値',value('L₀',s.L0,'eV'),value('L₁',s.L1,'eV'),value('κ',s.gradientK,'eV nm²'))
     add('原子移動度',value('M',p.mobility,'nm²/(eV s)'))
     break
   }
   add('混合エネルギーの近似係数',value('L₀',s.L0,'eV'),value('L₁',s.L1,'eV'))
   add('勾配エネルギー係数と原子移動度',value('κ',p.kappa,'eV nm²'),value('M',p.mobility,'nm²/(eV s)'))
   break
 case 'dft-fem':
   add('結晶の変形エネルギーから得た弾性定数',...['11','12','44'].map(k=>value('C'+k,s['c'+k],'GPa')),value('E',s.young,'GPa'))
   add('基準格子定数と結晶方位',value('a',p.a,'Å'),value('θ',p.angle,'°'))
   break
 case 'md-fem':
   if(p.autoElastic){
     add('梁の弾性と界面応答',value('E',s.beamE,'GPa'),value('ν',s.beamNu),value('Tmax',s.strength,'GPa'),value('∫T dδ',s.separation,'J/m²'))
     add('開口セルの格子定数と温度',value('a',p.a,'Å'),value('T',p.temperature,'K'))
     break
   }
   add('取得済みの結合力曲線と開口仕事',value('Tmax',s.strength,'GPa'),value('∫T dδ',s.separation,'J/m²'))
   add('梁のヤング率とポアソン比',value('E',p.young,'GPa'),value('ν',p.nu))
   break
 case 'md-pf':
   if(p.autoHeat){
     add('界面速度と熱源係数の推定値',value('v',s.index?s.speed:null,'m/s'),value('ΔU / (3kᵦ)',s.thermalK,'K'))
     add('熱拡散率と界面緩和係数',value('D',p.diffusivity,'nm²/ps'),value('Mφ',p.mobility,'nm²/ps'))
     break
   }
   add('結晶秩序から求めた界面速度',value('v',s.index?s.speed:null,'m/s'))
   add('熱拡散率・潜熱係数・界面緩和係数',value('D',p.diffusivity,'nm²/ps'),value('L/Cₚ',p.latent,'K'),value('Mφ',p.mobility,'nm²/ps'))
   break
 case 'dft-md':
   add('光学モードの電子系の復元力',value('F',s.dft,'eV/Å'))
   add('原子質量と初期変位',value('mA',p.mA,'u'),value('mB',p.mB,'u'),value('Q₀',p.initial,'Å'))
   break
 case 'vacancy':
   add('移動経路に沿った力の補正',value('ΔF',s.correction,'eV/Å'))
   add('誘導ばねの定数と初期温度',value('k',p.spring,'eV/Å²'),value('T₀',p.temperature,'K'))
   break
 case 'dft-llg':
   add(p.source==='input'?'電子状態からの飽和磁化':p.source==='csv'?'電子状態からの飽和磁化と入力した交換積分からの交換係数':'電子状態からの飽和磁化と交換係数',
     value('Mₛ',s.Ms,'kA/m'),...p.source==='input'?[]:[value('Ax',calc?.ax,'pJ/m'),value('Ay',calc?.ay,'pJ/m')])
   add(p.source==='input'?'減衰定数と交換係数':'磁化の減衰定数',value('α',p.alpha),...p.source==='input'?[value('A',p.stiff,'pJ/m')]:[])
   break
 case 'pf-fem':
   add('応力場と変態相の分率',p.bc==='y'?value('σyy',s.sy,'MPa'):p.bc==='shear'?value('τxy',s.tau,'MPa'):value('σxx',s.sx,'MPa'),value('f',100*s.phase,'%'))
   add('各相の弾性率と変態ひずみ',value('E₀',p.parent,'GPa'),value('E₁',p.product,'GPa'),value('ε₁',p.long,'%'),value('ε₂',p.short,'%'))
   break
 case 'pf-llg':
   add('磁気化学ポテンシャルの標準偏差',value('σ(μmag)',s.muRms,'MJ/m³'))
   add('両端組成の交換係数と減衰定数',value('A₀',p.a0,'pJ/m'),value('A₁',p.a1,'pJ/m'),value('α',p.alpha))
 }
 return rows
}
