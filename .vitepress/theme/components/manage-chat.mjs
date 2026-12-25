// Keep generated assistant bundles replaceable. Ignore the inline LLM application.
export function manageChat(unmount) {
  const host=document.querySelector('#bussei-chat:not([data-inline])')
  const root=host?.shadowRoot
  if(!root)return unmount
  const panel=root.querySelector('.panel')
  const style=document.createElement('style')
  style.textContent=[
    ':host{font-family:var(--vp-font-family-base,sans-serif)}',
    '.launch{height:var(--bussei-launch-height,52px);padding:0 19px;font:600 15px/1.5 var(--vp-font-family-base,sans-serif)}',
    '.launch{background:var(--accent,#7c3aed)}',
    '.launch:hover{background:color-mix(in srgb,var(--accent,#7c3aed) 85%,#101923)}',
    '.launch:focus-visible{outline:2px solid var(--vp-c-brand-1);outline-offset:3px}',
    '@media(max-width:639px){.launch{padding-inline:13px}}',
    '@media(max-width:520px){.panel{height:calc(100dvh - 98px);bottom:8px}}',
  ].join('')
  root.append(style)
  const controller=new AbortController()
  const opts={capture:true,signal:controller.signal}
  function close(){
    if(panel&&!panel.hidden)root.querySelector('#close')?.click()
  }
  const outside=e=>{
    if(!e.composedPath().includes(host))close()
  }
  // Let the browser distinguish taps from scrolling and dragging a 3D
  // canvas. A canvas with touch-action:none receives pointerup for both.
  document.addEventListener('click',outside,opts)
  // Bubble after the panel's own Escape handler has revealed the launcher.
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&panel?.hidden&&e.composedPath().includes(panel))
      root.querySelector('.launch')?.focus({preventScroll:true})
  },{signal:controller.signal})
  // Events in a sandboxed structure viewer don't bubble through its iframe.
  let timer
  window.addEventListener('blur',()=>{
    clearTimeout(timer)
    timer=setTimeout(()=>{if(document.activeElement?.tagName==='IFRAME')close()},0)
  },opts)
  return ()=>{controller.abort();clearTimeout(timer);style.remove();unmount?.()}
}
