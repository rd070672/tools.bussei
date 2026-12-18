<script setup>
import { computed, ref } from 'vue'
import { useData } from 'vitepress'
import ToolGuide from './ToolGuide.vue'
import ToolFooter from './ToolFooter.vue'
import PeriodicTable from './PeriodicTable.vue'
import data from './xray-data.json'
import { elementData, energyText, selection } from './xray.mjs'

const { frontmatter } = useData()
const elements = data.map(elementData).map(a=>({...a,missing:!a.levels.length}))
const number = ref(26)
const unit = ref('eV')
const edgeId = ref('K')
const rayId = ref('Ka1')
const atom = computed(() => elements[number.value-1])
const selected = computed(() => selection(atom.value, edgeId.value, rayId.value))
const edge = computed(() => selected.value.edge)
const ray = computed(() => selected.value.ray)
const scale = computed(() => Math.max(edge.value?.energy ?? 0, ray.value?.energy ?? 0))
const display = item => energyText(item.energy,unit.value)
const diagrams = ref()
const selectedNumber = computed({get: () => number.value, set: choose})
function choose(z) {
  number.value=z
  edgeId.value=edge.value?.id ?? 'K'
  rayId.value=ray.value?.id
}
function revealDiagram() {
  const panel=diagrams.value
  if(panel.getBoundingClientRect().top<80)
    panel.scrollIntoView({block:'start'})
}
function selectEdge(item) {
  edgeId.value=item.id
  rayId.value=ray.value?.id
  revealDiagram()
}
function selectRay(item) {
  edgeId.value=item.to
  rayId.value=item.id
  revealDiagram()
}
</script>

<template>
  <div class="physics-tool xray">
    <header class="tool-hero">
      <div class="tool-wrap">
        <p class="tool-label">Tools</p>
        <h1>{{ frontmatter.title }}</h1>
        <p class="tool-desc">{{ frontmatter.description }}</p>
      </div>
    </header>
    <main class="tool-wrap tool-body">
      <ToolGuide @reset="number=26; unit='eV'; edgeId='K'; rayId='Ka1'" />
      <section class="periodic" aria-label="元素の選択">
        <div class="bar">
          <select aria-label="原子番号と元素名" v-model.number="selectedNumber">
            <option v-for="a in elements" :key="a.z" :value="a.z">{{ a.z }}　{{ a.symbol }}　{{ a.name }}</option>
          </select>
          <div class="switch" role="group" aria-label="エネルギー単位">
            <button v-for="u in ['eV','keV']" :key="u" :aria-pressed="unit===u" @click="unit=u">{{ u }}</button>
          </div>
        </div>
        <div class="scroll" ref="periodic">
          <div class="periods">
            <button v-for="a in elements" :key="a.z" :data-z="a.z" :aria-label="a.symbol+' '+a.name"
              :aria-pressed="a.z===number" :title="a.z+' '+a.name+(a.levels.length?'':'（未収録）')"
              :class="{ missing: !a.levels.length, inner: a.row>7, metal: a.col>=3 && a.col<=12 && a.row<=7 }"
              :style="{gridRow:a.row,gridColumn:a.col}" @click="choose(a.z)">
              <small>{{ a.z }}</small>{{ a.symbol }}
            </button>
            <span class="lanth">57–71</span><span class="act">89–103</span>
            <div class="focus">
              <strong>{{ atom.symbol }}</strong><span>{{ atom.name }}<small>原子番号 {{ number }}</small></span>
            </div>
          </div>
        </div>
        <p class="guide"><span class="swipe">周期表は左右にスクロールできます。 </span>薄い文字はデータ未収録の元素です。</p>
      </section>

      <section class="report" aria-label="エネルギーと電子遷移">
        <div class="summary" aria-live="polite" aria-atomic="true">
          <h2>{{ atom.symbol }}　{{ atom.name }}</h2>
          <span v-if="edge">{{ edge.label }} 吸収端 {{ display(edge) }} {{ unit }}<template v-if="ray">　／　{{ ray.label }} 線 {{ display(ray) }} {{ unit }}</template></span>
          <span v-else>この元素の吸収端と蛍光線は未収録です。</span>
        </div>
        <template v-if="edge">
          <div class="diagrams" ref="diagrams">
            <figure class="absorb">
              <h3>吸収 <b>{{ edge.label }} 端</b></h3>
              <div class="value">{{ display(edge) }} <small>{{ unit }}</small></div>
              <div class="meter"><i :style="{width:edge.energy/scale*100+'%'}"></i></div>
              <svg viewBox="0 0 200 164" role="img" :aria-label="edge.label+'の電子が連続状態へ移る'">
                <path d="M8 17H192 M8 23H192 M8 29H192" class="continuum"/>
                <text x="12" y="50">連続状態</text>
                <path class="level" d="M8 128H192"/>
                <text x="12" y="154">{{ edge.label }}　{{ edge.orbital }}</text>
                <g class="process">
                  <path d="M130 116V37 M122 47L130 37L138 47"/>
                  <circle class="electron" cx="130" cy="23" r="7"/>
                  <circle class="hole" cx="130" cy="128" r="7"/>
                  <path d="M14 78q6 -15 12 0t12 0t12 0t12 0t12 0t12 0h20m-8 -6l8 6l-8 6"/>
                </g>
                <text class="ink" x="12" y="109">入射光</text>
              </svg>
              <figcaption>{{ edge.label }} に空孔ができる</figcaption>
            </figure>
            <figure class="emit">
              <h3>蛍光 <b>{{ ray ? ray.label+' 線' : '未収録' }}</b></h3>
              <template v-if="ray">
                <div class="value">{{ display(ray) }} <small>{{ unit }}</small></div>
                <div class="meter"><i :style="{width:ray.energy/scale*100+'%'}"></i></div>
                <svg viewBox="0 0 200 164" role="img" :aria-label="ray.source+'から'+ray.target+'へ電子が移り、蛍光X線を放出する'">
                  <path class="level" d="M8 23H192 M8 128H192"/>
                  <text x="8" y="50">{{ ray.source }}　{{ ray.orbital }}</text>
                  <text x="8" y="154">{{ edge.label }}　{{ edge.orbital }}</text>
                  <g class="process">
                    <path d="M133 34L42 116 M44 105L42 116L53 115"/>
                    <circle class="electron" cx="144" cy="23" r="7"/>
                    <circle class="hole" cx="32" cy="128" r="7"/>
                    <path d="M102 78q6 -15 12 0t12 0t12 0t12 0t12 0t12 0h16m-8 -6l8 6l-8 6"/>
                  </g>
                  <text class="ink" x="110" y="109">蛍光X線</text>
                </svg>
                <figcaption>{{ ray.source }} → {{ edge.label }} に電子が移る</figcaption>
              </template>
              <p v-else class="empty">{{ edge.label }} の空孔を埋める線は、この表にはありません。</p>
            </figure>
          </div>
          <p v-if="ray && ray.energy>=edge.energy" class="key">異なる資料の代表値が近接または逆転しています。エネルギー差から準位を推定しないでください。</p>
          <p class="key">● 電子　○ 空孔　吸収端は内殻電子を取り出すしきい値、蛍光線は空孔を埋める際に放出される光子のエネルギーです。棒の長さは共通の尺度で、準位間隔は模式的です。</p>
          <p class="tip">下の表で吸収端または蛍光線を選ぶと、図と対応する行が変わります。</p>
          <div class="lists">
            <div class="absorb">
              <h3>吸収端 <small>（{{ unit }}）</small></h3>
              <button v-for="e in atom.levels" :key="e.id" class="entry" :data-edge="e.id"
                :aria-pressed="edge.id===e.id" @click="selectEdge(e)">
                <b>{{ e.label }}</b><span>{{ e.orbital }}</span><strong>{{ display(e) }}</strong>
              </button>
            </div>
            <div class="emit">
              <h3>蛍光X線 <small>（{{ unit }}）</small></h3>
              <button v-for="r in atom.rays" :key="r.id" class="entry" :data-ray="r.id"
                :aria-pressed="ray?.id===r.id" @click="selectRay(r)">
                <b>{{ r.label }}</b><span>{{ r.source }} → {{ r.target }}</span><strong>{{ display(r) }}</strong>
              </button>
              <p v-if="!atom.rays.length" class="empty">この元素の蛍光線は未収録です。</p>
            </div>
          </div>
        </template>
      </section>
      <div class="vp-doc notes"><slot /></div>
      <ToolFooter />
    </main>
  </div>
</template>

<style scoped src="./tools.css"></style>

<style scoped>
.report {
  border:1px solid var(--line);
  background:var(--vp-c-bg);
  box-shadow:var(--vp-shadow-2);
  border-radius:14px;
  padding:20px 24px;
}
.switch { margin:0; width:min(36%,150px) }
.key,.empty,h3 small,.value small,.entry span { color:var(--muted); font-weight:400 }
.tip,.key,.empty { font-size:13px; line-height:1.65; margin-top:10px }
.report { margin-top:20px; font-variant-numeric:tabular-nums }
.summary { display:flex; align-items:center; gap:4px 24px; flex-wrap:wrap }
.summary h2 { font-size:21px; font-weight:700 }
.summary span { color:var(--muted); font-size:14px }
.diagrams,.lists { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:24px; margin-top:18px }
.diagrams { scroll-margin-top:110px }
.absorb { --color:var(--accent) }
.emit { --color:var(--vp-c-green-1) }
figure {
  margin:0; text-align:center; border-radius:10px; padding:16px;
  background:color-mix(in srgb,var(--color) 6%,var(--vp-c-bg));
}
h3 { font-size:17px; font-weight:600; color:var(--color) }
h3 b { margin-left:6px }
.value { font-size:clamp(18px,3.2vw,28px); font-weight:650; line-height:1.5 }
.value small { font-size:14px }
.meter { background:var(--vp-c-divider); height:4px; border-radius:2px; margin:8px auto; max-width:300px }
.meter i { display:block; height:100%; border-radius:inherit; background:var(--color) }
figure svg { display:block; width:min(100%,222px); margin:6px auto; font-size:16px; fill:currentColor }
.process,.level,.continuum { stroke:currentColor; stroke-width:2; fill:none; stroke-linecap:round; stroke-linejoin:round }
.continuum { opacity:.4; stroke-width:1.4 }
.level { stroke:var(--muted) }
.process { color:var(--color); stroke-width:2.6 }
.ink,.electron { fill:var(--color) }
.hole { fill:var(--vp-c-bg) }
figcaption { font-size:14px; font-weight:500; margin-top:8px }
.tip { margin-top:22px; font-size:14px }
.lists h3 { padding-bottom:8px }
.entry {
  display:grid; grid-template-columns:18% 40% 42%; width:100%; padding:10px 14px;
  align-items:center; text-align:left; border-top:1px solid var(--line); line-height:1.5;
}
.entry span { font-size:14px }
.entry strong { text-align:right; font-weight:600 }
.entry:hover { background:var(--vp-c-bg-soft) }
.entry[aria-pressed=true] {
  background:color-mix(in srgb,var(--color) 10%,var(--vp-c-bg));
  box-shadow:inset 3px 0 var(--color); color:var(--color);
}
@media (max-width:767px) {
  .report { padding:14px 12px }
  .diagrams { gap:8px }
  .lists { grid-template-columns:1fr }
  .entry { padding-inline:10px }
  .summary h2 { font-size:18px }
  .summary span { font-size:13px }
  figure { padding:10px 4px }
  figure h3,figcaption { font-size:13px; line-height:1.4 }
  figure h3 b { margin-left:2px }
  .value small { font-size:12px }
  .meter { margin-inline:4px }
}
@media (max-width:375px) {
  .tool-wrap { width:calc(100% - 20px) }
  figure svg { font-size:18.5px }
  .value { font-size:16px }
  .summary span { font-size:12px }
  figcaption { font-size:12px }
}
</style>
