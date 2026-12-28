// Used both by the static build and by interactive labels on the English pages.
const japanese=/[\u3041-\u30fa\u3400-\u9fff]/
function normalize(s){return s.trim().replace(/\s+/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>')}
function pieces(s){
 return normalize(s).split(/(?<=[。！？])\s*/u).flatMap(x=>x.length>360?x.split(/(?<=、)/):[x])
}
// Sentences with live values, one sentence each. $1, $2 ... are kept; a function translates its parts.
const live=[
 // Fixed sentences that share a paragraph with a live value.
 [/^M = m₁ \+ m₂ を満たす各 J の係数を示します。$/,"Coefficients are listed for each J that satisfies M = m₁ + m₂."],
 [/^セルの大きさや格子によって指定値に届かない場合があります。$/,"Some targets cannot be reached for a given cell size and lattice."],
 [/^0 で該当する全環を表示。$/,"Enter 0 to show all matching rings."],
 [/^最短経路で閉じた環を重複なく集計します。$/,"Rings closed by shortest paths are counted once each."],
 [/^選択原子の近傍を頂点とする凸包を重ねます。$/,"The convex hull of the neighbors of the selected atom is overlaid."],
 [/^「薄膜近似に対する蛍光強度」は、減衰を無視した同じ厚さの試料を 100 % とした値です。$/,"“Fluorescence relative to the thin-film approximation” takes a sample of the same thickness without attenuation as 100%."],
 [/^化合物の場合は化学式を変更し、試料密度を確認してください。$/,"For a compound, change the formula and check the sample density."],
 [/^目標 Δμt を保つと総吸収の目安を超えます。$/,"Keeping the target Δμt exceeds the guideline for total absorption."],
 [/^(\S+) 端 j = (\S+)$/,'$1 edge, j = $2'],
 [/^(\S+) 端のスピン別寄与 q = (\S+)$/,'Contributions by spin at the $1 edge, q = $2'],
 [/^合成可能な J は (\S+) から (\S+) まで 1 刻みです。$/,'J runs from $1 to $2 in steps of 1.'],
 [/^係数が 0 以外になるには M = m₁ \+ m₂ = (\S+) が必要です。$/,'A nonzero coefficient requires M = m₁ + m₂ = $1.'],
 [/^\|C\|² の合計は (\S+) です。$/,'The values of |C|² add up to $1.'],
 [/^膜面 ↑ (\S+) (\S+) MPa$/,(t,a,x)=>'Film side ↑ '+t(a)+' '+x+' MPa'],
 [/^成膜前（破線）(\S+) µm → (.+) (\S+) µm$/,(t,a,s,x)=>'Before deposition (dashed) '+a+' µm → '+t(s)+' '+x+' µm'],
 [/^温度が 1 K 上がると膜応力は (\S+) MPa 変化します。$/,'The film stress changes by $1 MPa for each 1 K rise in temperature.'],
 [/^(\S+) 単体を仮定しています。$/,'Pure $1 is assumed.'],
 [/^同じ組成で十分厚い試料の (\S+) % の蛍光強度となる厚さです。$/,'At this thickness, the fluorescence reaches $1% of that from a very thick sample of the same composition.'],
 [/^BN を約 (\S+) mg 以下に減らしてください。$/,'Reduce BN to about $1 mg or less.'],
 [/^端直前 (\S+) 端直後 (\S+)$/,'Just below the edge $1, just above $2'],
 [/^組成から決まる下限 (\S+?)。$/,'Lower limit set by the composition: $1.'],
 [/^目標 (\S+) 絶対誤差 (\S+)$/,'Target $1, absolute error $2'],
 [/^表示する環（(\d+) 個）$/,'Ring to display ($1 found)'],
 [/^(\d+) 面 「近傍を強調」で周囲を薄くできます。$/,'$1 faces. Use “Highlight neighbors” to fade the other atoms.'],
 [/^隣接する空孔候補 (\d+)$/,'Neighboring vacancy candidates $1'],
 [/^関連する八面体の中心と最近接距離 \((\d+)\)$/,'Centers and nearest distances of related octahedra ($1)'],
 [/^直角に近い4員環 (\d+)$/,'Nearly square 4-membered rings $1'],
 [/^F(\d+) → F(\d+) · 環を含めて NEB 用に切り出す$/,'F$1 → F$2 · Extract with the ring for NEB'],
 [/^結合 (\S+) Å · Te CNA (\S+) Å · 持続 (\d+) フレーム$/,'Bonds $1 Å · Te CNA $2 Å · Lasting $3 frames'],
 [/^全フレームを解析中 (\d+) \/ (\d+)$/,'Analyzing all frames $1 / $2'],
 [/^表示中の原子 #(\S+) と (.*)F(\d+) を使う$/,'Use the displayed atom #$1 and $2F$3'],
 [/^第(\d+)近接まで · (\S+) Å$/,'Up to shell $1 · $2 Å'],
 [/^PBE · 200 eV · Γ 点で推定 (\S+) MB \/ 点$/,'PBE · 200 eV · Γ point: about $1 MB per image'],
 [/^表示範囲は 300～(\d+) K（1 K 刻み）です。$/,'The range is 300–$1 K in steps of 1 K.'],
 [/^(\d+) K を表示しています。$/,'Showing $1 K.']
]
function makeEnglish(dict,missing=()=>{},found=()=>{}){
 function phrase(key){
   if(key.match(/^arXiv 投稿日：/))return key.replace('arXiv 投稿日：','Submitted to arXiv · ')
   if(key.match(/^記事公開日 \d{4}-/))return key.replace('記事公開日','Published')
   if(key==='DOI：')return 'DOI · '
   if(!japanese.test(key))return key==='Favorite'?'Favorites':key
   if(key.startsWith('/ '))return '/ '+translate(key.slice(2))
   let m
   if(m=key.match(/^記事更新日? (\d{4}-\d\d-\d\d)$/))return 'Updated '+m[1]
   if(m=key.match(/^(\d+) 記事$/))return m[1]+' articles'
   if(m=key.match(/^(\d{4})年(\d+)月$/))return ['January','February','March','April','May','June','July','August','September','October','November','December'][+m[2]-1]+' '+m[1]
   if(m=key.match(/^(.+?) · 配位数 (\d+)$/))return m[1]+' · Coordination number '+m[2]
   if(m=key.match(/^分野別記事 ([\d,]+)件 ・ 新しい順$/))return m[1]+' articles · Newest first'
   if(Object.hasOwn(dict,key)){found(key,dict[key]);return dict[key]}
   for(const [pattern,out] of live)if(m=key.match(pattern))return typeof out==='string'?out.replace(/\$(\d)/g,(_,i)=>m[i]):out(translate,...m.slice(1))
   // Simulation summaries contain live counts, tolerances and material names.
   if(m=key.match(/^表示原子のCSVを保存[（(]([\d,]+)[）)]$/))return 'Save visible atoms as CSV ('+m[1]+')'
   if(m=key.match(/^最大 ([\d,]+) 回 · しきい値 (\S+)(?: · 混合率 (\S+))?$/))return 'Max iterations '+m[1]+' · Tolerance '+m[2]+(m[3]?' · Mixing ratio '+m[3]:'')
   if(m=key.match(/^順方向 \/ 逆方向 (.+)$/))return 'Forward / reverse '+m[1]
   if(m=key.match(/^既約 k 点 (\d+) · バンド (\d+) · 約 ([\d,.]+) MB$/))return 'Irreducible k points '+m[1]+' · Bands '+m[2]+' · Approx. '+m[3]+' MB'
   if(m=key.match(/^(.+) · (.+) · (\d+) ステップまで$/))return translate(m[1])+' · '+m[2]+' · Through step '+m[3]
   if(m=key.match(/^測定順のまま ([\d,]+) 点を結んでいます。$/))return 'The curve connects '+m[1]+' points in measurement order.'
   if(m=key.match(/^CSV の列名は T_K, x_(\w+), dG_eV_atom, phase。$/))return 'CSV columns: T_K, x_'+m[1]+', dG_eV_atom, phase.'
   if(m=key.match(/^matminer ([\d.]+) の組成特徴量を使用しました。$/))return 'Composition features use matminer '+m[1]+'.'
   if(m=key.match(/^投稿日[：:]\s*(\d{4}-\d{2}-\d{2})$/))return 'Submitted '+m[1]
   if(m=key.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日\s+(\d{1,2}:\d{2})\s*集計（日本時間）$/))return 'Updated '+translate(m[1]+'年'+m[2]+'月'+m[3]+'日')+' at '+m[4]+' JST'
   if(m=key.match(/^いいね\s*([\d,]+)\s*件$/))return m[1]+(m[1]==='1'?' like':' likes')
   if(m=key.match(/^(\d+)位$/))return '#'+m[1]
   if(m=key.match(/^(\d{4})年$/))return m[1]
   if(m=key.match(/^(?:表示中の)?([\d,]+)件をCSVで保存$/))return 'Export '+m[1]+' rows as CSV'
   if(m=key.match(/^さらに\s*([\d,]+)\s*件を表示$/))return 'Show '+m[1]+' more'
   if(m=key.match(/^(.+) ごと$/))return 'By '+translate(m[1])
   if(m=key.match(/^(.+) のモル分率（%）$/))return 'Mole fraction of '+m[1]+' (%)'
   if(m=key.match(/^(.+?) ペア ([\d,]+) 本（理想ランダム ([\d.]+) 本）$/))return m[1]+' pairs: '+m[2]+' (random: '+m[3]+')'
   if(m=key.match(/^(\S+) の第(\d+)近接に (\S+) がある確率 (.+)$/))return 'P('+m[3]+' | '+m[1]+', shell '+m[2]+') = '+m[4]
   if(m=key.match(/^シード値を指定（現在 (.+)）$/))return 'Set seed (current: '+m[1]+')'
   if(m=key.match(/^(.+) の大きい順$/))return translate(m[1])+' (descending)'
   if(m=key.match(/^(.+) の散布図。?$/))return 'Scatter plot: '+translate(m[1])
   if(m=key.match(/^(.+) と (.+)$/))return translate(m[1])+' and '+translate(m[2])
   if(m=key.match(/^(.+?) ・ ([A-Za-z][\w.%-]+)$/))return translate(m[1])+' · '+m[2]
   if(m=key.match(/^説明変数と (.+) の相関を確認$/))return 'Feature correlations with '+m[1]
   if(m=key.match(/^説明変数を選ぶ ([\d,]+) 列$/))return 'Select features ('+m[1]+') '
   if(m=key.match(/^全 ([\d,]+) 行 有効 ([\d,]+) 行 除外 ([\d,]+) 行$/))return m[1]+' rows · '+m[2]+' valid · '+m[3]+' excluded'
   if(m=key.match(/^主成分得点 ([\d,]+) 件$/))return 'PCA scores ('+m[1]+')'
   if(m=key.match(/^第(\d+)主成分までの累積寄与率は ([\d.]+)% です。$/))return 'The first '+m[1]+' components explain '+m[2]+'% of the variance.'
   if(m=key.match(/^出典 (.+)$/))return 'Source: '+translate(m[1])
   if(m=key.match(/^(.+) ほか$/))return m[1].replaceAll('、',', ')+', …'
   if(m=key.match(/^座標（(.+)）$/))return 'Coordinates ('+m[1]+')'
   if(m=key.match(/^(.+?) 座標（(.+)）$/))return m[1]+' · Coordinates ('+m[2]+')'
   if((m=key.match(/^(.+?) \((eV|GPa|K|Pa|T|A\/m|V\/m|mm|µm|Hz|GHz|THz)\)$/))&&japanese.test(m[1]))return translate(m[1])+' ('+m[2]+')'
   if(m=key.match(/^([A-Za-z0-9-]+) (\d+)件$/))return m[1]+' ('+m[2]+')'
   if(m=key.match(/^計算中(.*)$/))return 'Calculating'+m[1]
   if(m=key.match(/^選んだ元素で次元削減（(\d+)件）$/))return 'Analyze selected spectra ('+m[1]+')'
   if(m=key.match(/^下の解析対象は現在 ([\d,]+) 件です。$/))return m[1]+' spectra selected.'
   if(m=key.match(/^Permalink to "(.+)"$/))return 'Permalink to "'+translate(m[1])+'"'
   if(m=key.match(/^(\d{4})年(\d+)月(\d+)日(更新)?$/))return (m[4]?'Updated ':'')+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m[2]-1]+' '+Number(m[3])+', '+m[1]
   if(m=key.match(/^([\d,]+(?:\s*\/\s*[\d,]+)?)\s*件$/))return m[1]+(m[1]==='1'?' result':' results')
   if(m=key.match(/^(.+?)\s*([→↗])$/))return translate(m[1])+' '+m[2]
   if(m=key.match(/^(.+?)\s+\|\s+([^ぁ-ヶ一-龯]*Bussei[^ぁ-ヶ一-龯]*)$/))return translate(m[1])+' | '+m[2]
   if(m=key.match(/^(.+?)（(Materials Project [\d.]+)）$/))return translate(m[1])+' ('+m[2]+')'
   if(m=key.match(/^(.+?)から ([,\d]+) 行を引き継ぎました。$/))return 'Imported '+m[2]+' rows from '+translate(m[1])+'.'
   if(m=key.match(/^(.+?) ・ 選択した ([,\d]+) 行$/))return translate(m[1])+' · '+m[2]+' selected rows'
   if(m=key.match(/^(.+?) — (.+)$/))return translate(m[1])+' — '+translate(m[2])
   missing(key)
   return key
 }
 function translate(s){
   if(!japanese.test(s)&&!['Favorite','DOI：'].includes(s.trim()))return s
   let key=normalize(s)
   let value=Object.hasOwn(dict,key)||key.startsWith('/ ')?phrase(key):pieces(key).map(phrase).join(' ')
   value=value.replace(/\s+([.,;])/g,'$1')
   return s.match(/^\s*/)[0]+value+s.match(/\s*$/)[0]
 }
 return translate
}
let articleLists={}
let currentOrigin=''
function configureArticles(lists,host){articleLists=lists;currentOrigin=host}
function hasEnglish(url){
 const list=articleLists[url.origin]
 return !list||!/^\/(?:focus|topic|calc|sys|data|elem|lab|exp|other)\//.test(url.pathname)||list.includes(url.pathname.replace(/\/$/,''))
}
function localizeLink(href){
 if(!href||!/^\/(?!\/)|^https:\/\/(?:(?:notes|review|tools|ai|llm)\.)?bussei\.jp(?:\/|$)/i.test(href))return href
 const url=new URL(href,currentOrigin||'https://bussei.jp')
 if(!hasEnglish(url))return href
 if(/^\/(?:en|images|assets|thermo|downloads|figures)(\/|$)|\.[a-z0-9]{1,8}$/i.test(url.pathname))return href
 return (href.startsWith('/')?'':url.origin)+'/en'+url.pathname+url.search+url.hash
}

// exports
export {configureArticles,hasEnglish,makeEnglish,localizeLink,japanese,normalize}
