// Only fixed event names leave this module. The site tag is absent in previews.
export function measure(detail){
  if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('bussei:metric',{detail}))
}
export function runMeter(){
  let running=false
  function end(reason='cancel'){
    if(!running)return
    running=false
    measure('simulation_'+reason)
  }
  function start(){
    end()
    running=true
    measure('simulation_start')
  }
  return {start,end}
}
export function downloadResult(anchor){
  anchor.click()
  if(!anchor.download)return
  measure(/\.csv$/i.test(anchor.download)?'csv_download':/\.(png|svg|webp|jpe?g)$/i.test(anchor.download)?'image_download':'data_download')
}
