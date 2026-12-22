// Energy-resolved Hall weights from spinor Wannier90 hr files. The grids
// are preprocessed by /tools/dft/soc.py, occupancy is evaluated in the worker.
export const examples={
  Co2MnGa:{name:'Co₂MnGa · L2₁',grids:[9,15,21]},
  Fe:{name:'Fe · bcc',grids:[25,41,61]},
  Fe3GeTe2:{name:'Fe₃GeTe₂ · P6₃/mmc',grids:[]}
}
export function validateSOC(data,material){
  const fail=()=>{throw Error('soc')}
  if(data?.format!=='soc-hr-xy-1'||data.material!==material||!Number.isFinite(data.ef)
     ||!Number.isSafeInteger(data.n)||data.n<1||!Array.isArray(data.cell)||data.cell.length!==3
     ||!data.cell.every(row=>Array.isArray(row)&&row.length===3&&row.every(Number.isFinite)))fail()
  const [[a,b,c],[d,e,f],[g,h,i]]=data.cell
  const volume=Math.abs(a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g))
  const grids=Object.keys(data.grids||{}).map(Number)
  if(!Number.isFinite(volume)||volume<1e-6||!grids.length||grids.length>32)fail()
  for(const n of grids){
    const pairs=data.grids[n]
    if(!Number.isSafeInteger(n)||n<2||!Array.isArray(pairs)||!pairs.length||pairs.length>16001)fail()
    let sum=0,last=-Infinity
    for(const row of pairs){
      if(!Array.isArray(row)||row.length!==2||!row.every(Number.isFinite)
        ||row[0]<=last||Math.abs(row[0])>4||Math.abs(row[1])>1e10)fail()
      last=row[0];sum+=row[1]
    }
    if(Math.abs(sum)>1e-3)fail()
  }
  return {...data,volume,meshes:grids}
}
