<script setup>
import { computed, onMounted, onUnmounted, shallowRef } from 'vue'
import { withBase } from 'vitepress'
import { studies as experiments } from './coupling/models.mjs'
import { models, modelForHash, simulatorFor } from './multiscale.mjs'
import ScaleIllustration from './ScaleIllustration.vue'
import ToolFooter from './ToolFooter.vue'

const current = shallowRef(models[0])
const catalog = Object.keys(experiments).map(id => ({link:'/tools/' + id}))
const simulator = computed(() => simulatorFor(current.value, catalog))
const experiment = computed(() => experiments[current.value.id])
function restore() { current.value = modelForHash(location.hash) }
function select(id) {
  location.hash = id
  restore()
}
onMounted(() => {
  restore()
  window.addEventListener('hashchange', restore)
})
onUnmounted(() => window.removeEventListener('hashchange', restore))
</script>

<template>
  <div class="physics-tool">
    <header class="tool-hero"><div class="tool-wrap">
      <p class="tool-label">Tools</p>
      <h1>マルチスケール計算</h1>
      <p class="tool-desc">対象現象を選ぶと、電子・原子から材料組織や構造体まで、二つの計算がやり取りする物理量と検証方法を確認できます。</p>
    </div></header>
    <main class="tool-wrap tool-body">
      <div class="workbench">
        <section class="editor">
          <div class="bar"><h2 id="phenomena">対象現象</h2><span class="index">{{ String(models.indexOf(current) + 1).padStart(2, '0') }} / {{ String(models.length).padStart(2, '0') }}</span></div>
          <div class="choices" role="group" aria-labelledby="phenomena">
            <button v-for="m in models" :key="m.id" type="button" :aria-pressed="m.id === current.id"
              aria-controls="coupling" @click="select(m.id)">
              <span>{{ m.topic }}</span><b>{{ m.pair }}</b><span aria-hidden="true">›</span>
            </button>
          </div>
          <select aria-labelledby="phenomena" :value="current.id" @change="select($event.target.value)">
            <option v-for="m in models" :key="m.id" :value="m.id">{{ m.topic }} · {{ m.pair }}</option>
          </select>
        </section>
        <section id="coupling" class="answers" aria-live="polite" aria-atomic="true">
          <div class="headline">
            <strong>{{ current.pair }}</strong>
            <a v-if="simulator" :href="withBase(simulator)">連成計算を開く →</a>
            <span v-else>構想段階</span>
          </div>
          <h2>{{ experiment?.title || current.title }}</h2>
          <p v-if="experiment" class="example">{{ experiment.description }}</p>
          <details class="proposal" v-if="experiment"><summary>発展モデルの構想</summary><strong>{{ current.title }}</strong><p>{{ current.example }}</p>
            <div class="steps">
              <div><h3>局所計算</h3><p>{{ current.sample }}</p></div>
              <div><h3>反復と収束</h3><p>{{ current.update }}</p></div>
              <div><h3>検証方法</h3><p>{{ current.check }}</p></div>
            </div>
          </details>
          <p v-else class="example">{{ current.example }}</p>
          <div class="circuit">
            <div class="solver">
              <ScaleIllustration :model="current.id" :method="current.left.code"/>
              <strong>{{ current.left.code }}</strong>
              <span>{{ current.left.name }}</span>
            </div>
            <div class="exchange">
              <div>{{ experiment ? experiment.exchange[0] : current.outgoing }}<i>→</i></div>
              <div><i>←</i>{{ experiment ? experiment.exchange[1] : current.incoming }}</div>
            </div>
            <div class="solver">
              <ScaleIllustration :model="current.id" :method="current.right.code"/>
              <strong>{{ current.right.code }}</strong>
              <span>{{ current.right.name }}</span>
            </div>
          </div>
          <div v-if="experiment" class="steps">
            <div><h3>物理モデル</h3><p>{{ experiment.limit }}</p></div>
            <div><h3>検証方法</h3><p>{{ experiment.check }}</p></div>
          </div>
        </section>
      </div>
      <section class="basis">
        <h2>双方向連成の原理</h2>
        <p>一つの計算の中で、全体の状態を仮に進め、局所の応答を求めて全体を解き直します。図は交換する物理量の模式図です。各ツールで物理モデルと軽量モデルを切り替えられます。</p>
        <ol>
          <li><h3>代表点の選択</h3><p>界面やき裂先端など、状態の変化が大きい場所を抽出します。局所計算には温度、方位、境界条件や履歴も渡します。</p></li>
          <li><h3>局所応答の反映</h3><p>各手法に適した時間刻みで計算します。原子の揺らぎは時間平均し、力やエネルギーは単位と基準体積をそろえて全体に戻します。</p></li>
          <li><h3>状態の確定</h3><p>両方の計算が収束した場合に限り、時刻や荷重を進めます。未収束の場合は直前の確定状態に戻り、増分を小さくして再計算します。</p></li>
        </ol>
      </section>
      <details class="papers">
        <summary>連成手法と先行研究</summary>
        <ul>
          <li><a href="https://doi.org/10.1103/PhysRevB.67.092101">E, Engquist &amp; Huang (2003)</a><span>局所計算によるマクロモデルの補完</span></li>
          <li><a href="https://arxiv.org/abs/cond-mat/0112163">Bragard et al. (2002)</a><span>原子計算による界面異方性と凝固組織</span></li>
          <li><a href="https://www.sciencedirect.com/science/article/abs/pii/S135964540400134X">Vaithyanathan et al. (2004)</a><span>第一原理計算と Al–Cu 合金の析出形態</span></li>
          <li><a href="https://doi.org/10.1016/j.ijmecsci.2009.09.035">Toda et al. (2010)</a><span>第一原理計算に基づくダイヤモンドの押込み解析</span></li>
          <li><a href="https://doi.org/10.1103/PhysRevB.60.2391">Broughton et al. (1999)</a><span>原子領域と連続体領域の接続によるき裂解析</span></li>
        </ul>
        <p>各論文は連成の一部または基礎手法を扱っています。各ツールの近似と参考文献は計算画面の下に示します。</p>
      </details>
      <ToolFooter />
    </main>
  </div>
</template>

<style scoped src="./tools.css"></style>
<style scoped>
.proposal {margin:14px 0;font-size:14px} .proposal summary {cursor:pointer;font-weight:600;color:var(--accent);margin-bottom:8px}
.workbench { grid-template-columns: minmax(315px, 32%) minmax(0,1fr); }
.index { font-variant-numeric: tabular-nums; font-size: 13px; color: var(--muted); }
.choices { display: grid; gap: 4px; }
.choices button {
  display: grid; grid-template-columns: 1fr auto 10px; align-items: center; gap: 12px;
  text-align: left; padding: 12px 13px; border: 1px solid transparent; border-radius: 9px;
  font-size: 15px; line-height: 1.45; font-weight: 600;
}
.choices b { color: var(--muted); font: 600 13px/1.4 var(--vp-font-family-mono); }
.choices button span:last-child { color: var(--muted); font-size: 20px; line-height: 1; }
.choices button:hover { background: var(--vp-c-bg-soft); }
.choices button[aria-pressed="true"] {
  background: var(--vp-c-brand-soft); border-color: color-mix(in srgb, var(--accent) 40%, transparent); color: var(--accent);
}
.choices button[aria-pressed="true"] > * { color: inherit; }
button:focus-visible, select:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.editor select { display: none; }
.headline { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.headline strong { color: var(--accent); letter-spacing: .045em; font: 650 16px/1.5 var(--vp-font-family-mono); }
.headline span { font-size: 12px; border: 1px solid var(--line); background: var(--vp-c-bg); padding: 2px 10px; color: var(--muted); border-radius: 20px; }
.headline a, .papers a { color: var(--accent); font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.answers h2, .basis h2 { font-weight: 700; font-size: clamp(20px, 2vw, 24px); line-height: 1.45; margin: 10px 0 5px; }
.example { color: var(--muted); font-size: 14px; line-height: 1.6; }
.circuit { display: grid; grid-template-columns: 1fr 1.26fr 1fr; gap: 18px; margin: 23px auto; max-width: 610px; text-align: center; }
.solver { min-width: 0; line-height: 1.4; }
.solver strong { display: block; margin-top: 8px; font-size: 16px; }
.solver span { color: var(--muted); font-size: 13px; }
.exchange { font-weight: 600; font-size: 14px; line-height: 1.45; display: grid; align-self: center; gap: 16px; padding-bottom: 32px; color: var(--accent); }
.exchange div + div { color: light-dark(#08786f,#64ddcc); }
.exchange i { display: block; font-size: 0; border-top: 2px solid; position: relative; margin: 11px 1px; }
.exchange i::after { content: ''; position: absolute; top: -6px; right: 1px; width: 10px; height: 10px; transform: rotate(45deg); border-top: 2px solid; border-right: 2px solid; }
.exchange div + div i { transform: rotate(180deg); }
.steps > div { display: grid; grid-template-columns: 6.5em 1fr; gap: 12px; border-top: 1px solid var(--line); padding: 13px 0; }
.steps > div:last-child { padding-bottom: 0; }
h3 { font-weight: 650; font-size: 15px; line-height: 1.75; }
.steps p, .basis li p, .papers { font-size: 14px; line-height: 1.8; }
.basis { margin: 40px 0 24px; }
.basis > p { margin-top: 12px; line-height: 1.85; }
.basis ol { list-style: none; counter-reset: step; display: grid; grid-template-columns: repeat(3, 1fr); gap: 26px; padding: 0; margin-top: 24px; }
.basis li { counter-increment: step; border-top: 2px solid var(--line); padding-top: 14px; }
.basis h3::before { content: counter(step, decimal-leading-zero); color: var(--accent); margin-right: 12px; font-family: var(--vp-font-family-mono); }
.basis li p, .papers { color: var(--muted); margin-top: 6px; }
.papers { border-block: 1px solid var(--line); padding: 15px 0; margin-bottom: 36px; }
summary { cursor: pointer; font-size: 16px; font-weight: 600; color: var(--vp-c-text-1); }
.papers ul { list-style: none; padding: 0; margin: 12px 0; }
.papers li { display: flex; gap: 12px; flex-wrap: wrap; }
@media(max-width: 940px) {
  .workbench { grid-template-columns: 1fr; }
  .editor { padding: 18px; }
  .bar { margin-bottom: 10px; }
  .choices { display: none; }
  .editor select { display: block; width: 100%; border: 1px solid var(--line); border-radius: 8px; padding: 10px; font-size: 16px; appearance: auto; color: var(--vp-c-text-1); background: var(--vp-c-bg-soft); }
  .answers { border: 0; border-top: 1px solid var(--line); }
}
@media(max-width: 670px) {
  .circuit { gap: 9px; grid-template-columns: 1fr 1.4fr 1fr; margin-block: 19px; }
  .solver span, .exchange { font-size: 12px; }
  .solver strong { font-size: 14px; }
  .exchange { gap: 3px; padding-bottom: 0; overflow-wrap: anywhere; }
  .steps > div, .basis ol { grid-template-columns: 1fr; }
  .steps > div { gap: 4px; }
  .basis ol { gap: 14px; }
  .papers li { gap: 0 10px; margin-bottom: 10px; }
}
</style>
