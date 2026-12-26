<template>
  <div class="result-layout">
    <div class="choose"><h3>表示項目</h3><slot name="views"/></div>
    <div class="figure"><slot/></div>
    <details class="exports"><summary>結果を保存</summary><slot name="save"/></details>
  </div>
</template>
<style scoped>
.result-layout{display:grid;grid-template-columns:minmax(240px,3fr) minmax(0,7fr);grid-template-rows:auto 1fr;gap:20px 24px;align-items:start;margin-top:18px}
summary{cursor:pointer;color:var(--accent);padding-bottom:10px;font-weight:650}
h3{font-size:15px;font-weight:650;margin:0 0 10px}
.figure{grid-column:2;grid-row:1/3;width:100%;min-width:0;border-left:1px solid var(--line);padding-left:22px}
.exports{border-top:1px solid var(--line);padding-top:16px}
.result-layout .choose :deep(> div),.result-layout .exports :deep(> div){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:0;align-items:stretch}
.result-layout .choose :deep(button),.result-layout .exports :deep(button){font-size:13px;line-height:1.45;padding:9px 5px;border-radius:8px;white-space:normal;overflow-wrap:anywhere;min-width:0}
.result-layout .exports :deep(button){border:1px solid var(--line);color:var(--accent);background:transparent}
.result-layout .exports :deep(button:hover),.result-layout .exports :deep(button:focus-visible){background:var(--vp-c-brand-soft);color:var(--vp-c-brand-1)}
@media(max-width:800px){
 .result-layout{display:flex;flex-direction:column;gap:16px}
 .choose,.exports{width:100%}
 .figure{border:0;padding:0}
 .result-layout .choose :deep(> div),.result-layout .exports :deep(> div){grid-template-columns:repeat(auto-fit,minmax(min(120px,45%),1fr))}
}
</style>
