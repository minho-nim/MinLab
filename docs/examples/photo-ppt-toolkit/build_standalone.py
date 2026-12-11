"""Build an offline, double-clickable example using only Python standard library."""
from pathlib import Path
import base64,re
r=Path(__file__).resolve().parent
sample='data:image/svg+xml;base64,'+base64.b64encode((r/'examples/assets/sample.svg').read_bytes()).decode()
html=(r/'examples/index.html').read_text().replace('assets/sample.svg',sample)
html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+(r/'examples/style.css').read_text()+'</style>')
html=html.replace('../README.md','README.md')
parts=[]
for path in ['ppt-tools/base.js','photo-editor/editor.js','ppt-tools/presentation.js','examples/demo.js']:
 s=(r/path).read_text();s=re.sub(r'^import .*?;\s*','',s,flags=re.M);s=s.replace('export ','').replace("'assets/sample.svg'",repr(sample));parts.append(s)
html=html.replace('<script src="../vendor/jszip.min.js"></script><script type="module" src="demo.js"></script>','<script>'+(r/'vendor/jszip.min.js').read_text()+'</script><script type="module">'+'\n'.join(parts)+'</script>')
(r/'Photo-PPT-Toolkit.html').write_text(html)
print('Built Photo-PPT-Toolkit.html')
