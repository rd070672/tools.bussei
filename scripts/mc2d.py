"""Campi et al., Materials Cloud 2022.84, CC BY 4.0. Preserve distinct monolayer structures."""
from pathlib import Path
import sys, json, hashlib, re
from urllib.request import urlopen

url='https://archive.materialscloud.org/records/17gf6-84915/files/structure_2d.json'
raw=Path(sys.argv[1]).read_bytes() if len(sys.argv)>1 else urlopen(url,timeout=90).read()
if hashlib.md5(raw).hexdigest()!='bd474a8e2acdff71d162dd2303dfe288':
    raise ValueError('Unexpected MC2D version')
def binding(r,key):
    val=(r.get('binding_energy_per_substructure_per_unit_area_'+key) or {}).get('value')
    return None if val is None else round(val*1000,10)
rows=[]
for r in json.loads(raw):
    uid=r.get('optimized_2D_structure_uuid')
    if not uid or not r.get('formula'):continue
    m=re.fullmatch(r'(.+?)\s*\((\d+)\)',r['space_group'])
    symbol,num=(m[1],int(m[2])) if m else (r['space_group'],None)
    rows.append([uid,r['formula'],num,symbol,binding(r,'rvv10'),binding(r,'df2'),
                 (r.get('band_gap') or {}).get('value'),r['number_of_species'],r['number_of_atoms']])
assert len(rows)==len(set(r[0] for r in rows))==2742
for col in [4,5,6]:
    vals=[r[col] for r in rows if r[col]!=None]
    print(col,len(vals),min(vals),max(vals))
out=Path(__file__).resolve().parents[1]/'.vitepress/theme/tools/mc2d.json'
out.write_text(json.dumps(rows,separators=(',',':'))+'\n',encoding='utf8',newline='\n')
