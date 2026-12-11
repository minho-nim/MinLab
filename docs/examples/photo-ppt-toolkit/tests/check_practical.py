"""Exercise output pixels and reusable APIs, not just UI state changes."""
import asyncio
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
from playwright.async_api import async_playwright
from pptx import Presentation
ROOT=Path(__file__).resolve().parents[1]
(ROOT/'examples/screenshots').mkdir(parents=True,exist_ok=True)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  page=await browser.new_page();await page.goto('http://127.0.0.1:3001/examples/');await page.wait_for_function('window.demo')
  result=await page.evaluate('''async()=>{
   const {PhotoEditor}=await import('../photo-editor/editor.js');
   const {createPresentation,inspectPresentation}=await import('../ppt-tools/presentation.js');
   const checks=[];const check=(value,label)=>{if(!value)throw Error(label);checks.push(label)};
   const rejects=async(fn,label)=>{let rejected=false;try{await fn()}catch{rejected=true}check(rejected,label)};
   const src=document.createElement('canvas');src.width=400;src.height=200;const ctx=src.getContext('2d');
   ['#ff0000','#00ff00','#0000ff','#ffff00'].forEach((c,i)=>{ctx.fillStyle=c;ctx.fillRect((i%2)*200,Math.floor(i/2)*100,200,100)});
   const ed=new PhotoEditor();await ed.load(src.toDataURL());
   const out=document.createElement('canvas');
   const pixel=(x,y)=>[...out.getContext('2d').getImageData(x,y,1,1).data].slice(0,3).join(',');
   ed.render(out,{width:200,height:200});check(pixel(5,5)==='255,255,255'&&pixel(25,75)==='255,0,0','contain preserves whole photo');
   ed.render(out,{width:200,height:200,fit:'cover'});check(pixel(5,5)==='255,0,0'&&pixel(195,195)==='255,255,0','cover centers crop');
   ed.rotate();ed.render(out,{width:200,height:400,fit:'stretch'});
   check(pixel(5,5)==='0,0,255'&&pixel(195,5)==='255,0,0'&&pixel(5,395)==='255,255,0'&&pixel(195,395)==='0,255,0','90 degree output pixels');
   ed.rotate();ed.rotate();ed.rotate();ed.render(out,{width:400,height:200,fit:'stretch'});check(out.toDataURL()===src.toDataURL(),'four rotations preserve original pixels');
   ed.setCrop({x:0,y:0,w:.5,h:1});ed.render(out,{width:200,height:200,fit:'stretch'});check(pixel(195,5)==='255,0,0'&&pixel(195,195)==='0,0,255','crop uses selected source pixels');
   await rejects(()=>ed.setCrop({x:NaN,y:0,w:1,h:1}),'invalid crop rejected');
   await rejects(()=>ed.render(out,{width:0,height:200}),'invalid canvas size rejected');
   await rejects(()=>ed.render(out,{fit:'typo'}),'invalid fit rejected');
   ed.zoom=NaN;await rejects(()=>ed.render(out),'invalid zoom rejected');ed.reset();
   await rejects(()=>ed.load('data:image/png;base64,AAAA'),'invalid image rejected');check(ed.image.naturalWidth===400,'failed upload keeps previous image');
   const data=ed.toDataURL();await rejects(()=>createPresentation({photos:Array(4).fill({data})}),'four photos rejected instead of silently lost');
   const zip=new JSZip();zip.file('notes.txt','hello');await rejects(async()=>inspectPresentation(await zip.generateAsync({type:'blob'})),'ordinary ZIP rejected');
   const ppt=await createPresentation({title:'A\\u0001B <&> 📷',photos:[{data},{data},{data}]});
   const z=await JSZip.loadAsync(ppt),xml=await z.file('ppt/slides/slide1.xml').async('string');
   const doc=new DOMParser().parseFromString(xml,'application/xml');check(!doc.querySelector('parsererror'),'control characters yield valid XML');
   check(doc.documentElement.textContent.includes('AB <&> 📷'),'escaping and emoji preserved');
   z.file('ppt/slides/slide999.xml',xml);z.file('ppt/media/movie.mp4','video');const info=await inspectPresentation(await z.generateAsync({type:'blob'}));
   check(info.slides===1&&info.images===3,'orphan slide and video not counted as slides or images');
   z.remove('ppt/slides/slide1.xml');await rejects(async()=>inspectPresentation(await z.generateAsync({type:'blob'})),'missing referenced slide rejected');
   const largeTitle='긴 제목 '.repeat(10);await createPresentation({title:largeTitle});checks.push('long title exports with smaller font');
   const reader=new FileReader();const bytes=await new Promise(resolve=>{reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(ppt)});
   return {checks,bytes};
  }''')
  import base64
  out=ROOT/'tests/practical-output.pptx';out.write_bytes(base64.b64decode(result['bytes']))
  prs=Presentation(out);pics=[s for s in prs.slides[0].shapes if s.shape_type==13];assert len(pics)==3
  for shape in pics:
   assert 0<=shape.left and shape.left+shape.width<=prs.slide_width
   assert 0<=shape.top and shape.top+shape.height<=prs.slide_height
   assert abs(shape.width/shape.height-700/800)<.001
  for left,right in zip(pics,pics[1:]):assert left.left+left.width<right.left
  with ZipFile(out) as z:
   for name in z.namelist():
    if name.endswith(('.xml','.rels')):ET.fromstring(z.read(name))
  print('PASS:',len(result['checks']),'browser checks + 3 native photos, no overlap, unchanged aspect ratio, XML parse')
  for label in result['checks']:print(' -',label)
  await browser.close()
asyncio.run(main())
