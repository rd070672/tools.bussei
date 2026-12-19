import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {analyze,demo,parse,displacement,examples,cellAt} from '../.vitepress/theme/tools/trajectory.mjs'
import {sample,zone} from '../.vitepress/theme/tools/brillouin.mjs'
import {dot,det} from '../.vitepress/theme/tools/polytope.mjs'
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b)

test('Reciprocal cells, zone volumes and every high-symmetry point',()=>{
 for(const [type,[faces,vertices]] of Object.entries({cP:[6,8],cF:[14,24],cI:[12,14],hP:[8,12],oP:[6,8],tP:[6,8]})){
  const z=zone(type,3,4,5)
  assert.equal(z.faces.length,faces)
  assert.equal(z.vertices.length,vertices)
  close(z.volume,(2*Math.PI)**3/Math.abs(det(z.cell)))
  z.cell.forEach((a,i)=>z.basis.forEach((b,j)=>close(dot(a,b),i===j?2*Math.PI:0)))
  for(const k of Object.values(z.K))for(const n of z.neighbors)assert.ok(dot(k,n)<=dot(n,n)/2+1e-8)
  const rows=sample(z,10)
  close(rows.at(-1)[1],z.length)
  assert.equal(rows.length,z.segments.length*10+z.path.split(' ').length)
 }
})
for(const [i,key] of ['FCC','BCC','HCP'].entries())test(key+' trajectory, structure, coordination and atomic volume',()=>{
 const frames=parse(demo(i)),{atoms,L}=frames[0],cut=examples[i][1]
 assert.equal(frames.length,31)
 const stats=analyze(atoms,L,cut)
 assert.deepEqual([...new Set(stats.labels)],[key])
 assert.deepEqual([...new Set(stats.coord)],[i===1?14:12])
 const cell=cellAt(atoms,L,0)
 close(cell.volume,L[0]*L[1]*L[2]/atoms.length)
 assert.deepEqual(cell.counts,i===1?{4:6,6:8}:{4:12})
 const motion=displacement(frames,L)
 close(motion.at(-1).msd,0)
 assert.ok(motion[4].msd>0)
})
test('LAMMPS sorted IDs, minimum-image MSD and partial RDF normalization',()=>{
 const dump=t=>['ITEM: TIMESTEP',t,'ITEM: NUMBER OF ATOMS',3,'ITEM: BOX BOUNDS pp pp pp','-5 5','0 10','0 10','ITEM: ATOMS id type xs ys zs', '3 1 .5 .5 0',t?'1 1 .05 0 0':'2 2 .1 0 0',t?'2 2 .1 0 0':'1 1 .95 0 0'].join('\n')
 const frames=parse(dump(0)+'\n'+dump(1)),{atoms,L}=frames[0]
 close(displacement(frames,L)[1].msd,1/3)
 assert.equal(atoms[0].key,1)
 const {rdf,pairs}=analyze(atoms,L,2,'1','2')
 assert.equal(pairs,2)
 const dr=5/rdf.length
 close(rdf.reduce((s,[r,g])=>s+g*4*Math.PI/3*((r+dr/2)**3-(r-dr/2)**3)*pairs/1000,0),1)
 assert.throws(()=>parse(dump(0).replace('pp pp pp','xy xz yz pp pp pp')))
 assert.throws(()=>parse('3\ncomment\nC 0 0 0'))
 assert.throws(()=>analyze(atoms,L,5))
 assert.equal(cellAt(atoms,null,0),null)
})
test('JARVIS snapshot preserves missing values and identifiers',()=>{
 const rows=JSON.parse(readFileSync(new URL('../.vitepress/theme/tools/layered.json',import.meta.url)))
 assert.equal(new Set(rows.map(r=>r[0])).size,1103)
 assert.equal(rows.filter(r=>r[5]===null).length,355)
 assert.ok(rows.every(r=>[4,6,7].every(k=>Number.isFinite(r[k]))))
})
