<script setup>
import { computed, ref } from 'vue'
import { useData } from 'vitepress'
import ResetButton from './ResetButton.vue'
defineProps({ confirmReset: String, hideSources: Boolean })
defineEmits(['reset'])
const button = ref()
defineExpose({ restore: () => button.value.restore() })
const { frontmatter } = useData()
const refs = computed(() => frontmatter.value.toolReferences || [])
const id = computed(() => frontmatter.value.tool || frontmatter.value.toolPath?.split('/').filter(Boolean).at(-1))
const tips = {
  feff:'構造例を選ぶと FEFF10 の計算結果を読み込みます。散乱経路を選んで振動とフーリエ変換を比較してください。',
  particles:'粒子モデルを選んで計算を開始してください。同じシードで条件を一つ変え、配置と時系列を比較できます。',
  fem:'モデルと条件を選んで計算します。分布図をタップすると、その要素の値と断面を読み取れます。',
  mae: '物質と経路の点数を選んで計算します。グラフ上の点を選ぶと、結晶上の磁化方向とエネルギーを確認できます。',
  'local-structure': '物質と中心原子を選び、フレーム間で局所構造を比較します。図をドラッグすると回転します。',
  'reaction-path': '例題を選ぶか、初状態と終状態を入力してください。各点の構造を確認してから計算を開始します。',
  rietveld: '実測図と構造を指定します。相が不明な場合は「相候補を検索」、既知の場合は構造モデルを選びます。',
  'monte-carlo':'モデルを選び、計算後にスライダーで変化を確認します。同じ条件でシードを変え、結果のばらつきを比べてください。',
  plasma:'モデルを選び、磁場、密度、バイアスなどを変えて結果を比較します。各モデルの近似と単位を下に示します。',
  fdtd:'モデルを選んで計算し、図の観測位置を変えて波形を比べます。多層膜では膜厚と周波数をまとめて走査できます。',
  electromagnetics:'モデルを選んで計算し、図をタップして断面を読み取ります。分割数を変えて結果の精度も確認してください。',
  'nucleation-growth': '再生すると核から結晶が広がります。乱数シードを変えずにモードを切り替え、同じ核配置で粒の形を比べてください。',
  'alloy-order': '組成と原子配置を選び、近接原子の組み合わせから短距離秩序を比較します。',
  dft: '入力構造と格子定数を確認してから計算を開始します。構造が決まっている場合は「電子状態」を選んでください。',
  trajectory: '再生すると原子配置と解析結果が連動します。原子をクリックすると近傍と移動を調べられます。',
  md: 'モデルと材料系を選び、計算を開始してください。初期条件をそろえて温度やポテンシャルを変えると、原子の動きを比較できます。',
  'phase-field': '「計算開始」を押し、スライダーで初期組織と比較してください。図をタップすると同じ位置の値を読み取れます。',
  brillouin: '経路の区間を選び、図をドラッグして高対称点が面・辺・頂点のどこにあるかを確認してください。',
  demag: 'まず球、薄膜、細線で係数を比較してください。寸法の単位は3方向でそろえます。',
  micromagnetics: '構造・材料・相互作用を選び、外部磁場の波形と周波数を設定します。初期例は Fe 自由膜に 1 GHz の正弦波を 1 周期加えます。',
  kinetics: '連続昇温はKissinger、等温保持はJMAKを選びます。2列のデータを貼り付けると自動計算します。',
  'magnetic-units': 'まず磁化 M、磁場 H、磁束密度 B のどれを換算するか選びます。質量あたりの磁化と体積あたりの磁化の換算には密度が必要です。',
  'domain-wall': '交換スティフネスと飽和磁化を固定し、有効異方性定数だけを変えると、磁壁幅の変化を比較できます。',
  'skin-depth': '抵抗率と比透磁率を変えずに周波数を 1 MHz から 4 MHz にすると、表皮深さは半分になります。',
  composition: '最初の例は Fe 75 at.%、Ni 25 at.% です。換算後の質量比を逆変換すると、元の原子比を確認できます。',
  fmr: '「線幅から α」では、周波数（GHz）と線幅を 2 列で貼り付けます。線幅の定義と単位は測定条件に合わせてください。',
  magnetostriction: '先に結晶系を選び、次に材料定数を入力します。結晶系を変えると入力値がその結晶系の計算例に戻ります。',
  'mean-free-path': 'XPS の光電子には「非弾性散乱」、金属の電気伝導には「伝導電子」を選びます。成膜時の圧力の影響は「成膜粒子」で調べられます。',
  'film-stress': '成膜前後の反りを同じ符号規約で入力します。基板の厚さは µm、膜厚は nm で指定してください。',
  mixing: '初期組成の Fe–Ni–Cu 合金で各元素の割合を変え、混合エンタルピーの符号と大きさを比較できます。',
  'xafs-thickness': '最初の例は酸化鉄の Fe K 吸収端です。測定方法を選び、試料の組成と測定する吸収端を確認してください。',
  xray: '周期表で元素を選ぶと、吸収端と蛍光 X 線のエネルギーを確認できます。表示単位は eV と keV で切り替えられます。',
  xps: '結合エネルギーの逆引きには、例えば 710.8 eV を入力します。候補が複数あるときは、ほかのピークと照合してください。',
  'clebsch-gordan': 'XMCD の例では、円偏光の向きを切り替えて遷移強度を比較できます。一般の角運動量の合成には量子数を指定します。',
  elements: '周期表から元素を選び「比較用に固定」を押すと、別の元素に切り替えても物性値を並べて比較できます。',
  ellingham: 'まず反応を選び、比較したい温度を指定します。値を読み比べるときは、何を 1 mol とするかを確認してください。',
  'pole-figure': '表示例を選んでから面指数を変えると、極点の配置がどう変わるかを確認できます。',
  'crystal-ai': '生成中は格子と原子の配置が変わる様子を立体表示します。計算後は「再生」で振り返り、選んだ構造を別のツールで開けます。',
  crystal: 'CIF・POSCAR・XYZ を読み込むか、格子と原子位置を入力します。構造を回転させて原子の並びを確認できます。',
  xrd: '結晶構造を指定し、実験に使った X 線の波長を選びます。波長を変えると同じ面の回折角がどう変わるかを比較できます。',
  tem: '結晶構造を指定し、電子線の入射方向を変えてみてください。実空間の原子配列と回折斑点の対応を確認できます。',
  interface: '基板と薄膜の材料、接合する結晶面を順に選び、面内の格子不整合を比較します。'
}
const destinations={
 particles:['粒子配置','.answers'],
 crystal:['構造を開く','iframe'],xrd:['回折図を開く','iframe'],tem:['像・回折図を開く','iframe'],interface:['界面モデルを開く','iframe'],
 xray:['吸収端・蛍光線','.report'],xps:['検索結果','.panel:nth-of-type(2)'],elements:['物性を比較','.panel'],
 'clebsch-gordan':['係数と遷移','.cg:last-of-type'],ellingham:['反応を選ぶ','.panel:not(.chart)'],
 trajectory:['軌跡・原子配置','.answers'],md:['原子配置','.answers'],'nucleation-growth':['組織像','.answers'],
 'crystal-ai':['候補と構造','.answers'],'local-structure':['原子配置','.answers'],'alloy-order':['原子配置','.answers'],
 rietveld:['回折図','.answers'],brillouin:['逆格子','.answers'],'pole-figure':['極点図','.answers']
}
const target=computed(()=>destinations[id.value]||['結果を見る','.answers'])
function go(event,selector){
 const root=event.currentTarget.closest('main')
 const el=[...root.querySelectorAll(selector)].find(node=>node.getClientRects().length)||
   root.querySelector('.drop,[role="alert"],.problem,.workbench,iframe,.panel')
 if(!el)return
 if(el.tagName==='IFRAME'){
  el.contentWindow?.postMessage({showResult:true},'*')
  return
 }
 if(el.tagName==='DETAILS')el.open=true
 el.scrollIntoView({block:'start'})
 if(!el.hasAttribute('tabindex'))el.setAttribute('tabindex','-1')
 el.focus({preventScroll:true})
}
function jump(event){
 go(event,'.notes,.dft-theory')
}
function conditions(event){
 const root=event.currentTarget.closest('main')
 if(!root)return
 const first=[...root.querySelectorAll('input:not([type=hidden]),select,textarea,iframe,button[aria-pressed]')]
   .find(el=>!el.disabled&&!el.closest('.tool-guide,.notes,.related,.tool-footer')&&el.getClientRects().length)
 if(!first)return go(event,'.controls,.workbench,.panel,.answers')
 const dest=first.closest('label,fieldset,.controls,.panel,.settings,.conditions,.workbench')||first
 first.scrollIntoView({block:first.offsetHeight>window.innerHeight/2?'start':'center'})
 if(!dest.hasAttribute('tabindex')&&!dest.matches('input,select,textarea,button,iframe'))dest.tabIndex=-1
 dest.focus({preventScroll:true})
}
</script>

<template>
  <div class="tool-guide">
    <div>
      <div class="guide-jumps primary-links" data-playback>
        <button type="button" @click="conditions">条件を設定</button>
        <button type="button" @click="go($event,target[1])">{{target[0]}}</button>
      </div>
      <details class="guide-more">
        <summary>使い方・出典</summary>
        <p>{{ tips[id] }}</p>
        <div class="guide-jumps" data-playback>
          <button type="button" @click="jump">原理・適用範囲</button>
          <button type="button" @click="go($event,'.related,.tool-footer')">関連ツール</button>
        </div>
        <p v-if="id==='alloy-order'">Fe–Si では5配置の α を比較できます。Co₂MnAl では規則度の異なる3配置について、第2近接までの α をペア別に比較できます。</p>
        <p v-if="id==='micromagnetics'">「磁気弾性」を有効にして自由膜と基板拘束を比較できます。色の成分を選ぶと対応する垂直ひずみの時系列も切り替わります。</p>
        <p v-if="id==='dft'">カットオフは使用する GTH 擬ポテンシャルに対する試算値です。構造と k 点を固定してカットオフを増やし、比較したい量が安定するか確認します。</p>
        <p v-if="id==='rietveld'">手元の構造では軸比を固定し格子全体を一様に伸縮します。公開実測例のモデルでは試料別の変数を選べます。</p>
        <p>「入力条件を戻す」で初期設定に戻ります。保存したファイルは変更されません。</p>

      <p v-if="refs.length&&!hideSources" class="sources">
        <a v-if="refs.length > 2" href="#tool-sources">参考文献・データ出典（{{refs.length}}件）</a>
        <template v-else>出典　<template v-for="(ref,i) in refs" :key="ref.href"><span v-if="i"> ・ </span><a :href="ref.href">{{ref.label}}</a></template></template>
      </p>
      </details>
    </div>
    <ResetButton ref="button" :confirm-reset="confirmReset" @reset="$emit('reset')" />
  </div>
</template>

<style src="./workspace.css"></style>
<style scoped>
.tool-guide>div{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 18px;min-width:0}
.tool-guide .primary-links{margin-top:0}
.guide-more{font-size:14px;max-width:100%}
.guide-more summary{cursor:pointer;padding:6px 0}
.guide-more p{margin:6px 0}
.guide-more[open]{flex-basis:100%}
.sources {margin-top:4px;overflow-wrap:anywhere}
.sources a {color:var(--vp-c-brand-1);text-decoration:underline;text-underline-offset:3px}
.tool-guide {
  display:flex; align-items:center; justify-content:space-between; gap:12px 24px;
  margin-bottom:14px; padding:6px 16px; font-size:14px; line-height:1.75;
  color:var(--vp-c-text-2); background:var(--vp-c-bg); border:1px solid var(--vp-c-divider);
  border-radius:12px;
}
@media(max-width:680px) {
  .tool-guide {flex-wrap:wrap;padding:4px 12px}
  .tool-guide>div{gap:0 12px}
  .tool-guide .guide-more,.tool-guide .primary-links{font-size:13px}
  .tool-guide .guide-more summary,.tool-guide .primary-links button{min-height:40px}
}
</style>
