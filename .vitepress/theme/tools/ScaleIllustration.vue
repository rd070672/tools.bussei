<script setup>
defineProps({ model: { type: String, required: true }, method: { type: String, required: true } })

// Schematic sections only. Fixed geometry keeps hydration deterministic.
const lattice = Array.from({ length: 48 }, (_, i) => {
  const row = Math.floor(i / 8), col = i % 8
  const solid = col < 3 + Math.sin(row * 1.3) * 0.9
  return {
    x: 9 + col * 21 + (row % 2) * 9 + (solid ? 0 : 6 * Math.cos(i * 2.6)),
    y: 5 + row * 19 + (solid ? 0 : 6 * Math.sin(i * 4.1)),
    solid
  }
})
const mesh = Array.from({ length: 24 }, (_, i) =>
  [16, 24, 39, 61, 86, 108].map(radius => {
    const t = i * Math.PI / 12
    return [84 + radius * Math.cos(t), 50 + radius * Math.sin(t)]
  })
)
const cells = mesh.flatMap((line, i) => line.slice(1).flatMap((p, j) => {
  const next = mesh[(i + 1) % mesh.length]
  return [[line[j], p, next[j]], [p, next[j + 1], next[j]]].map(vertices => ({
    points: vertices.join(' '),
    level: Math.max(0, Math.round(5 * Math.sin((i + .5) * Math.PI / 12) ** 2 - j * 1.6))
  }))
}))
</script>

<template>
  <svg viewBox="0 0 168 100" aria-hidden="true" class="micro">
    <rect width="168" height="100" fill="#101e38"/>
    <g v-if="method === 'MC' && model !== 'md-mc'">
      <rect v-for="k in 153" :key="k" :x="8+(k-1)%17*9" :y="10+Math.floor((k-1)/17)*9" width="8" height="8" rx="1.4"
       :fill="Math.sin(k*.67)+Math.cos(Math.floor(k/17)*.97)>.05?'#f49a60':'#28b6b4'"/>
    </g>
    <g v-else-if="model === 'md-mc'" transform="translate(84 50)">
      <g v-for="k in 5" :key="k">
        <circle v-for="i in (k===1?1:6*(k-1))" :key="i" :transform="'rotate('+(60*i/(k-1||1))+')'" :cy="(k-1)*10" r="4.6"
          :fill="(method==='MD'?(k+i)%3===0:k===5)?'#f79959':'#48c9c5'"/>
      </g>
    </g>
    <g v-else-if="method === 'MD' && model !== 'md-pf'">
      <g v-for="i in 54" :key="i" :transform="'translate('+(11 + 18*((i-1)%9) + 6*(Math.floor((i-1)/9)%2))+' '+(7+17*Math.floor((i-1)/9))+')'">
        <circle v-if="model === 'dft-md' && i === 23" r="6.8" fill="none" stroke="#ffe7a8" stroke-dasharray="3 3"/>
        <g v-else :transform="model === 'md-fem' ? 'translate(0 '+((i<=27?-1:1)*Math.max(0,11-1.8*((i-1)%9)))+')' : ''">
          <circle r="7" :fill="model === 'md-fem' && i>27 ? '#61d9d4' : '#899dfa'"/>
          <circle r="3" cx="-2" cy="-2" fill="white" opacity=".36"/>
        </g>
      </g>
      <path v-if="model === 'dft-md'" d="M108 58 Q98 47 84 58 M86 51 L83 59 92 59" stroke="#ffcf77" stroke-width="2.5" fill="none"/>
      <path v-else d="M0 44 L96 49 L0 55Z" fill="#ffbc72"/>
    </g>
    <g v-else-if="method === 'MD'">
      <path d="M66 0 Q90 23 68 47 T62 100" stroke="#c4deff" stroke-dasharray="3 4" fill="none" opacity=".65"/>
      <g v-for="(p,i) in lattice" :key="i" :transform="'translate('+p.x+' '+p.y+')'">
        <circle r="7.3" :fill="p.solid ? '#36bfb7' : '#7182ec'"/>
        <circle cx="-1.4" cy="-1.7" r="5.5" :fill="p.solid ? '#66e1d2' : '#96abff'"/>
        <circle cx="-3" cy="-3.2" r="2.1" fill="white" opacity=".57"/>
      </g>
    </g>
    <g v-else-if="method === 'PF' && model === 'dft-pf'" transform="rotate(-15 84 50)">
      <rect width="220" height="150" x="-25" y="-25" fill="#294787"/>
      <g v-for="(p,i) in [[28,19,34],[87,17,18],[117,38,24],[47,62,22],[102,83,30],[149,76,12]]" :key="i"
        :transform="'translate('+p[0]+' '+p[1]+') rotate('+(i%2*90)+')'">
        <ellipse :rx="p[2]+5" ry="9" fill="#4189b3"/>
        <ellipse :rx="p[2]" ry="4" fill="#8ff4d6"/>
      </g>
    </g>
    <g v-else-if="method === 'PF' && model === 'pf-llg'">
      <path v-for="i in 6" :key="i" :transform="'translate('+(i*32-52)+' 0)'" fill="none" stroke="#5ddbd3" stroke-width="15"
        :d="i%2 ? 'M0 -8 C38 32 -22 60 14 108' : 'M0 -8 C38 32 -22 60 14 108 M4 50 Q30 80 50 58'"/>
    </g>
    <g v-else-if="method === 'PF' && model === 'pf-fem'">
      <rect width="168" height="100" fill="#305287"/>
      <path d="M0 18L33 0 64 23 53 46 23 50Z M70 22L105 0 120 33 105 62 66 48Z M128 29L168 11V64L141 57Z M46 100L51 59 89 66 99 100Z M4 82L21 56 40 64 32 99Z M119 99L114 73 148 64 166 87 157 100Z" fill="#72d9c5"/>
    </g>
    <g v-else-if="method === 'PF'" transform="translate(84 50) rotate(-20)">
      <g v-for="a in [0,90,180,270]" :key="a" :transform="'rotate('+a+') scale('+(a%180 ? .76 : 1)+' 1)'">
        <path d="M-5 0 Q-9 -17 -5 -37 Q0 -60 5 -37 Q9 -17 5 0Z" fill="#8beadb"/>
        <g v-for="s in [-1,1]" :key="s" :transform="'scale('+s+' 1)'">
          <path d="M2 -5 Q18 -16 36 -12 Q27 -6 4 -3 M3 -16 Q14 -24 29 -21 Q21 -15 3 -13 M2 -26 Q11 -32 20 -30 Q15 -26 2 -23 M1 -34 L12 -37 L1 -32" fill="#8beadb"/>
          <path d="M3 -7 L29 -11 M3 -17 L21 -20 M3 -26 L14 -29 M19 -10 L20 -17 M26 -11 L28 -16" stroke="#39c7bf" stroke-width="1.8"/>
        </g>
        <path d="M0 0V-39" stroke="#e4ffdf" stroke-width="3"/>
      </g>
    </g>
    <g v-else-if="method === 'DFT'" transform="translate(84 50) rotate(-26)">
      <g v-for="s in [-1,1]" :key="s" :transform="'translate('+s*32+' 0)'">
        <ellipse v-for="r in [36,30,24,18,12]" :key="r" :rx="r" :ry="r*.91" stroke="#64d6e8" stroke-width=".85" fill="#41b8ea" fill-opacity=".13"/>
        <circle r="6" fill="#ffcc71"/>
      </g>
      <ellipse v-for="r in [46,51,56]" :key="r" :rx="r*1.5" :ry="r*.78" fill="none" stroke="#829bfa" stroke-opacity=".67"/>
      <ellipse rx="15" ry="10" fill="#9cf5e0" opacity=".7"/>
    </g>
    <g v-else-if="method === 'FEM' && model !== 'dft-fem'">
      <g v-for="i in 144" :key="i" :transform="'translate('+((i-1)%16*11-4)+' '+(Math.floor((i-1)/16)*12-4)+')'">
        <rect width="11" height="12" :fill="model === 'md-fem' ?
          ['#ff7866','#ffc56e','#82dab3','#459ed6','#5476c9'][Math.min(4,Math.floor(Math.hypot((i-1)%16-8,Math.floor((i-1)/16)-4)))] :
          ['#5e7cc9','#53acc8','#7fd7c4','#f7cd75'][Math.floor(1.99+Math.sin(i*.77)*Math.sin(i*.122)*1.99)]"/>
        <path d="M0 12V0H11L0 12" stroke="#121f40" stroke-width=".8" fill="none"/>
      </g>
      <path v-if="model === 'md-fem'" d="M-1 40L85 50 -1 60Z" fill="#101e38"/>
    </g>
    <g v-else-if="method === 'FEM'" stroke="#121f40" stroke-width=".85">
      <polygon v-for="(c,i) in cells" :key="i" :points="c.points" :fill="['#587eca','#52a6d8','#42d1c6','#cbdf8b','#f4b760','#ff775f'][c.level]"/>
    </g>
    <g v-else>
      <g v-for="i in 45" :key="i" :transform="'translate('+(12+18*((i-1)%9))+' '+(10+20*Math.floor((i-1)/9))+')'">
        <path d="M-6 0H6 M1 -4L6 0L1 4" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"
          :stroke="(i-1)%9 < 4 ? '#6be3d2' : (i-1)%9 === 4 ? '#ffd272' : '#a2afff'"
          :transform="'rotate('+(90*Math.tanh(((i-1)%9-4)*.84) + 12*Math.sin(i*.72))+')'"/>
      </g>
    </g>
  </svg>
</template>

<style scoped>
.micro { width: 100%; display: block; border-radius: 9px; overflow: hidden; }
</style>
