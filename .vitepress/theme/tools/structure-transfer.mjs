import {toolPath} from './tool-routes.mjs'

// Keep each cell in the destination tab only. No coordinates in the URL.
export const destinations = {
  feff:'XAFS（FEFF10）', crystal:'結晶構造Viewer', xrd:'粉末XRD', dft:'第一原理計算（DFT）',
  rietveld:'相同定・リートベルト解析', md:'分子動力学（MD）', tem:'TEM・電子回折'
}
export const viewerSources = ['crystal','crystal-ai','xrd','tem']
export function openStructure(target,structure,source,settings) {
  if(!Object.hasOwn(destinations,target) || typeof structure!=='string' || !structure || structure.length>1_000_000)
    throw Error('invalid structure')
  openInput(target,structure,source,settings)
}
export function openEndpoints(texts,metadata){
  if(!Array.isArray(texts)||texts.length!==2||texts.some(t=>typeof t!=='string'||!t.trim()||t.length>1_000_000))
    throw Error('invalid endpoints')
  openInput('neb',JSON.stringify(metadata?{texts,metadata}:texts),'local-md')
}
function openInput(target,structure,source,settings){
  const next=window.open('about:blank','_blank')
  if(!next)throw Error('popup blocked')
  try {
    next.opener=null
    next.sessionStorage.setItem('bussei:'+target+':input',structure)
    if(target==='feff')next.sessionStorage.setItem('bussei:feff:source',JSON.stringify({...settings,from:source}))
    if(target==='dft'&&source==='neb')next.sessionStorage.setItem('bussei:dft:settings',JSON.stringify(settings))
    if(target==='rietveld'&&settings)next.sessionStorage.setItem('bussei:rietveld:settings',JSON.stringify(settings))
    const prefix=document.documentElement.lang==='en'?'/en':''
    next.location.replace(prefix+toolPath(target)+'?from='+source)
  } catch(e) { next.close(); throw e }
}
