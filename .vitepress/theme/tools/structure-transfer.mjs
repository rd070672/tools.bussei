// Keep each cell in the destination tab only. No coordinates in the URL.
export const destinations = {
  crystal:'結晶構造ビューア', xrd:'粉末XRD', dft:'第一原理計算（DFT）',
  md:'分子動力学（MD）', tem:'TEM・電子回折'
}
export function openStructure(target,structure,source) {
  if(!Object.hasOwn(destinations,target) || typeof structure!=='string' || !structure || structure.length>1_000_000)
    throw Error('invalid structure')
  const next=window.open('about:blank','_blank')
  if(!next)throw Error('popup blocked')
  try {
    next.opener=null
    next.sessionStorage.setItem('bussei:'+target+':input',structure)
    const prefix=document.documentElement.lang==='en'?'/en':''
    next.location.replace(prefix+'/tools/'+target+(target==='crystal'?'/':'')+'?from='+source)
  } catch(e) { next.close(); throw e }
}
