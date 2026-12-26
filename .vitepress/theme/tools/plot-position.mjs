// Convert a click to the nearest recorded frame, including irregular sample intervals.
export function frameIndex(event,frames,end,left,width,key='step'){
 const svg=event.currentTarget
 const point=svg.createSVGPoint()
 point.x=event.clientX
 point.y=event.clientY
 const x=point.matrixTransform(svg.getScreenCTM().inverse()).x
 const target=(x-left)/width*end
 return frames.reduce((best,row,i)=>Math.abs(row[key]-target)<Math.abs(frames[best][key]-target)?i:best,0)
}
