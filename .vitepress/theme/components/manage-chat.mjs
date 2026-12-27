// Keep generated assistant bundles replaceable. Ignore the inline LLM application.
export function manageChat(unmount) {
  const host=document.querySelector('#bussei-chat:not([data-inline])')
  const root=host?.shadowRoot
  if(!root)return unmount
  const panel=root.querySelector('.panel')
  // Expose the floating controls to brand.css without styling the inline app.
  root.querySelector('.launch')?.part.add('ask-site')
  root.querySelector('.launch .icon')?.part.add('ask-icon')
  panel?.part.add('ask-panel')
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
  return ()=>{controller.abort();clearTimeout(timer);unmount?.()}
}
