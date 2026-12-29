import {validate} from './model.mjs'
import {mesh} from './mesh.mjs'
import {mechanics} from './mechanics.mjs'
import {scalar} from './scalar.mjs'

export function solve(p,progress=()=>{}){
 validate(p)
 const run=p.mode==='heat'||p.mode==='em'?scalar:mechanics
 return run(p,mesh(p),progress)
}
