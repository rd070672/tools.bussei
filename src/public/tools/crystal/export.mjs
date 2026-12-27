import { cart, det, parameters, symbols } from './cell.mjs'

// CIF reconstructs a right-handed basis. Swap the same axes on positions to preserve chirality.
function rightHanded({ base, atoms }) {
  if (det(base) > 0) return { base, atoms }
  const swap = ([a,b,c]) => [b,a,c]
  return { base: swap(base), atoms: atoms.map(a => ({ ...a, p: swap(a.p) })) }
}
const number = x => x.toFixed(14).replace(/\.?0+$/, '') || '0'
const triple = p => p.map(number).join(' ')

function operationXYZ(op) {
  return [0,1,2].map(i=>{
    const terms=['x','y','z'].map((v,j)=>['-'+v,'','+'+v][1+op[3*i+j]])
    const t=op[9+i]
    if(t){
      const d=[12,6,4,3,2,1].find(k=>t%k===0)
      terms.push('+'+t/d+'/'+12/d)
    }
    return terms.join('').replace(/^\+/,'')
  }).join(',')
}

export function exportCIF(model,group) {
  const { base, atoms } = rightHanded(model)
  if (atoms.some(a => !symbols.includes(a.s)))
    throw Error('CIF の保存には元素記号が必要です。POSCAR に元素行を追加してから読み込んでください。')
  // Retain one representative per symmetry orbit, including distinct sites of the same element.
  const sg=group?.ops?group:null
  const sites=[]
  for(const atom of atoms){
    if(sg&&sites.some(site=>site.s===atom.s&&sg.ops.some(op=>atom.p.every((x,i)=>{
      const d=x-op[9+i]/12-site.p.reduce((v,y,j)=>v+y*op[3*i+j],0)
      return Math.abs(d-Math.round(d))<1e-6
    }))))continue
    sites.push(atom)
  }
  const keys = ['length_a','length_b','length_c','angle_alpha','angle_beta','angle_gamma']
  return [
    'data_crystal',
    ...(model.credit?['# '+model.credit]:[]),
    ...parameters(base).map((v,i) => '_cell_' + keys[i] + ' ' + number(v)),
    ...(sg?["_space_group_name_H-M_alt '"+sg.hm+"'",'_space_group_IT_number '+sg.n,"_space_group_name_Hall '"+sg.hall+"'"]:
      ["_space_group_name_H-M_alt 'P 1'", '_space_group_IT_number 1']),
    'loop_', '_space_group_symop_operation_xyz', ...(sg?sg.ops.map(op=>"'"+operationXYZ(op)+"'"):["'x,y,z'"]),
    'loop_', '_atom_site_label', '_atom_site_type_symbol',
    '_atom_site_fract_x', '_atom_site_fract_y', '_atom_site_fract_z',
    '_atom_site_occupancy',
    ...sites.map(({s,p,occ=1},i) => s + (i+1) + ' ' + s + ' ' + triple(p) + ' ' + number(occ)), ''
  ].join('\n')
}

export function exportPOSCAR(model, mode='Direct') {
  if (!['Direct','Cartesian'].includes(mode)) throw Error('POSCAR の座標形式を確認してください。')
  const { base, atoms } = rightHanded(model)
  if(atoms.some(a => (a.occ??1)!==1))throw Error('部分占有は POSCAR に保存できません。CIF または空孔の実配置を選んでください。')
  const groups = new Map()
  for (const atom of atoms) {
    if (!groups.has(atom.s)) groups.set(atom.s, [])
    groups.get(atom.s).push(atom)
  }
  const names = [...groups.keys()]
  // Preserve the species order for POTCAR. VASP 4 uses counts without an element row.
  const named = names.every(s => symbols.includes(s))
  return [
    model.credit||'Crystal structure', '1.0', ...base.map(triple),
    ...(named ? [names.join(' ')] : []),
    [...groups.values()].map(list => list.length).join(' '), mode,
    ...[...groups.values()].flatMap(list => list.map(a => triple(mode==='Direct'?a.p:cart(base,a.p)))), ''
  ].join('\n')
}
