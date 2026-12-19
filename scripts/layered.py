"""Extract the cited 2022 JARVIS snapshot, without substituting zero for missing fields."""
from pathlib import Path
from hashlib import md5
import io, json, sys, zipfile
from urllib.request import urlopen
raw=Path(sys.argv[1]).read_bytes() if len(sys.argv)>1 else urlopen('https://ndownloader.figshare.com/files/38521268',timeout=90).read()
assert md5(raw).hexdigest()=='d0ef2601c2d0459e2f2190a53e672c15'
data=json.loads(zipfile.ZipFile(io.BytesIO(raw)).read('d2-12-12-2022.json'))
keys=['jid','formula','spg_number','spg_symbol','formation_energy_peratom','exfoliation_energy','optb88vdw_bandgap','magmom_oszicar','nat']
rows=[[None if d[k]=='na' else d[k] for k in keys] for d in data]
assert len({r[0] for r in rows})==len(rows)==1103 and sum(r[5]!=None for r in rows)==748
assert all(d['ehull']==0 for d in data) # not usable to rank stability
Path('.vitepress/theme/tools/layered.json').write_text(json.dumps(rows,separators=(',',':'))+'\n',encoding='utf8',newline='\n')
