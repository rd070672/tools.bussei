import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,demo,analyze,commonNeighbors} from '../.vitepress/theme/tools/trajectory.mjs'
import {geometry} from '../.vitepress/theme/tools/trajectory-scene.mjs'
import {rings,ringView,occupancy,summarizeCells,coordinationDefects} from '../.vitepress/theme/tools/trajectory-local.mjs'
import {averageFrame,angles,csp,hullFaces,components,trackClusters,fieldMap} from '../.vitepress/theme/tools/trajectory-descriptors.mjs'
import {gifEncoder} from '../.vitepress/theme/tools/trajectory-gif.mjs'

const read=name=>parse(readFileSync(new URL('../src/public/tools/'+name+'.xyz',import.meta.url),'utf8'))
const positions=points=>points.map((r,i)=>({key:i+1,el:'X',r}))

test('GST225 final frame distinguishes an FCC Te shell from mixed and incomplete shells',()=>{
 const frames=read('gst225'),{atoms}=frames.at(-1)
 const fixed=(rc,el)=>commonNeighbors(atoms,null,analyze(atoms,null,rc).adj,rc,el)
 const all=fixed(5,''),te=fixed(5.2,'Te')
 assert.ok(all.every(v=>v.label==='Other'))
 assert.equal(all[217].ids.length,12)
 assert.equal(all[217].n421,0)
 assert.equal(te[217].ids.length,9)
 assert.equal(te[17].n421,12)
 assert.equal(te.filter(v=>v.label==='FCC').length,19)
 assert.equal(te.filter(v=>v.label==='Excluded').length,140)
 const smooth=averageFrame(frames,240,2).atoms
 assert.equal(commonNeighbors(smooth,null,null,0,'Te',true).filter(v=>v.label==='FCC').length,22)
})

test('Adaptive 12-shell CNA handles periodic close packing and excludes undersized shells',()=>{
 for(const [k,label] of [[0,'FCC'],[2,'HCP']]){
  const {atoms,L}=parse(demo(k))[0]
  assert.ok(commonNeighbors(atoms,L,null,0,'',true).every(v=>v.label===label&&v.n421===(k?6:12)))
 }
 assert.equal(commonNeighbors(positions([[0,0,0]]),null,null,0,'',true)[0].cut,null)
})

test('Shortest-path rings have one orientation and no shortcuts or periodic winding',()=>{
 const atoms=positions([[0,0,0],[1,0,0],[1,1,0],[0,1,0]])
 atoms.forEach((a,i)=>a.el=i%2?'Ge':'Te')
 const cycles=rc=>rings(atoms,null,analyze(atoms,null,rc).adj,6)
 assert.deepEqual(cycles(1.1)[4],[[0,1,2,3]])
 assert.equal(cycles(1.5)[4].length,0)
 assert.equal(cycles(1.5)[3].length,4)
 const alt=rings(atoms,null,analyze(atoms,null,1.5).adj,6,true)
 assert.deepEqual(ringView(alt,atoms,4,2,true,1).counts,[1,1,1,1])
 const line=positions([0,1,2,3].map(x=>[x,0,0])),L=[4,4,4]
 assert.equal(rings(line,L,analyze(line,L,1.1).adj,4)[4].length,0)
})

test('Octahedron, CSP and angle statistics count unordered pairs once',()=>{
 const oct=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
 assert.equal(hullFaces(oct).length,8)
 assert.equal(hullFaces(oct.slice(0,4)).length,0)
 assert.equal(hullFaces([[1,1,1],[-1,-1,1],[1,-1,-1],[-1,1,-1]]).length,4)
 assert.equal(csp(oct,6),0)
 assert.equal(csp(oct,8),null)
 const atoms=positions([[0,0,0],...oct])
 atoms[0].el='Y'
 const result=angles(atoms,null,analyze(atoms,null,1.1).adj,'X','Y','X')
 assert.equal(result.count,15)
 assert.equal(result.rows[45][1],12)
 assert.equal(result.rows.at(-1)[1],3)
})

test('Periodic Voronoi cells, missing sites and excess occupancy',()=>{
 const {atoms,L}=parse(demo(0))[0]
 const cell=summarizeCells(atoms,L)[0]
 assert.equal(cell.faces,12)
 assert.equal(cell.counts[1],12)
 const a=positions([[0,0,0],[3,0,0]])
 const ws=occupancy(a,positions([[.1,0,0],[9.9,0,0]]),[10,10,10])
 assert.equal(ws.extra,1)
 assert.deepEqual(ws.vacancies,[1])
 assert.deepEqual(coordinationDefects([1,2,3],[2,2,2]),['不足','一致','過剰'])
})

test('Temporal averages cross box edges and spatial maps conserve atom count',()=>{
 const L=[10,10,10]
 const frames=[9,0,1].map(x=>({L,atoms:positions([[x,0,0]])}))
 assert.equal(averageFrame(frames,1,1).atoms[0].r[0],0)
 assert.equal(averageFrame(frames,0,1).atoms[0].r[0],9.5)
 const atoms=positions([[1,2,3],[1,2,8]])
 atoms[1].el='Y'
 const cloud=geometry(atoms,L,3)
 assert.equal(fieldMap(cloud,atoms,2,'組成','X',[],false).data[0].value,.5)
 assert.deepEqual(fieldMap(cloud,atoms,2,'原子密度','',[],true).data.map(v=>v.value),[1/125,1/125])
})

test('Stable cluster identities through growth, merger, split and disappearance',()=>{
 const group=(...members)=>({members,label:'FCC'})
 assert.deepEqual(components(['FCC','FCC','Other','HCP'],[[1],[0,2],[1],[]],2),[group(0,1)])
 const rows=trackClusters([[],[group(0,1),group(3,4)],[group(0,1,2,3,4)],[group(0,1),group(2,3,4)],[]],5)
 assert.equal(rows[1].events[0].event,'生成')
 assert.match(rows[2].events[0].event,/合体・成長/)
 assert.match(rows[3].events[0].event,/分裂/)
 assert.equal(rows[3].labels[4],rows[2].labels[4])
 assert.equal(rows[4].events.filter(e=>e.event==='消滅').length,2)
})

test('Recorded examples retain motion and the change in Au local order',()=>{
 const au=read('au147'),fa=read('fa-rotation')
 assert.equal(au.length,221)
 assert.deepEqual([140,220].map(i=>commonNeighbors(au[i].atoms,null,null,0,'',true).filter(v=>v.label==='HCP').length),[17,0])
 assert.equal(fa.length,120)
 assert.equal(fa.at(-1).time,280)
 const a=fa[0].atoms[1].r,b=fa[96].atoms[1].r
 assert.ok(a.reduce((s,v,k)=>s+v*b[k],0)<0)
})

test('GIF output includes a looping multi-frame stream',async()=>{
 const g=gifEncoder(1,1,10)
 g.add([255,0,0,255]);g.add([0,255,0,255])
 const bytes=Buffer.from(await g.finish().arrayBuffer())
 assert.equal(bytes.subarray(0,6).toString(),'GIF89a')
 assert.equal(bytes.toString('latin1').split('NETSCAPE2.0').length,2)
 assert.equal(bytes.toString('latin1').split('\x21\xf9\x04').length,3)
 assert.equal(bytes.at(-1),59)
})
