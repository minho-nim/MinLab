"""Run after starting the HTTP server on port 3001. Requires playwright and python-pptx."""
import asyncio, posixpath, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
from playwright.async_api import async_playwright
from pptx import Presentation
ROOT=Path(__file__).resolve().parents[1]
(ROOT/'examples/screenshots').mkdir(parents=True,exist_ok=True)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
  page=await browser.new_page(viewport={'width':1400,'height':1120},device_scale_factor=1)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  await page.goto('http://127.0.0.1:3001/examples/');await page.wait_for_function('window.demo && document.querySelector("#preview").width===700')
  await page.screenshot(path=str(ROOT/'examples/screenshots/photo-editor.png'),full_page=True)
  await page.click('#crop');handle=page.locator('[data-h="nw"]');b=await handle.bounding_box();await page.mouse.move(b['x']+7,b['y']+7);await page.mouse.down();await page.mouse.move(b['x']+100,b['y']+70,steps=8);await page.mouse.up()
  assert await page.evaluate('demo.editor.crop.x>0.1 && demo.editor.crop.y>0.1')
  await page.click('#crop');await page.click('#rotate');assert await page.evaluate('demo.editor.rotation===90')
  await page.locator('#zoom').fill('125');await page.locator('#zoom').dispatch_event('input');assert await page.evaluate('demo.editor.zoom===1.25')
  await page.click('#reset');assert await page.evaluate('demo.editor.zoom===1 && demo.editor.rotation===0 && demo.editor.crop.w===1')
  await page.click('[data-tab="ppt"]');await page.screenshot(path=str(ROOT/'examples/screenshots/ppt-output.png'),full_page=True)
  async with page.expect_download() as d:await page.click('#export')
  out=ROOT/'examples/sample-output.pptx';await (await d.value).save_as(out)
  await page.set_input_files('#inspect',str(out));await page.wait_for_function('document.querySelector("#status").textContent.includes("슬라이드 1장")')
  for width in [400,320]:
   await page.set_viewport_size({'width':width,'height':900});await page.click('[data-tab="edit"]')
   assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth'),f'overflow at {width}'
   assert not await page.locator('#ppt').is_visible(),f'hidden panel visible at {width}'
   if width==400:await page.screenshot(path=str(ROOT/'examples/screenshots/mobile.png'),full_page=True)
  assert not errors,errors
  # Malformed uploads report a clear error instead of leaving the UI stuck.
  await page.set_viewport_size({'width':1400,'height':1120});await page.click('[data-tab="ppt"]')
  await page.set_input_files('#inspect',{'name':'bad.pptx','mimeType':'application/octet-stream','buffer':b'bad'})
  await page.wait_for_function('document.querySelector("#status").textContent.includes("확인해")')
  await browser.close()
 out=ROOT/'examples/sample-output.pptx';prs=Presentation(out);assert len(prs.slides)==1
 assert len([s for s in prs.slides[0].shapes if s.shape_type==13])==1
 assert any(s.has_text_frame and s.text=='작은 여행의 기록' for s in prs.slides[0].shapes)
 caption=next(s for s in prs.slides[0].shapes if s.has_text_frame and s.text=='풍경 · 편집한 사진')
 assert caption.text_frame.paragraphs[0].alignment==2  # PowerPoint center alignment
 with zipfile.ZipFile(out) as z:
  names=set(z.namelist())
  for name in names:
   if name.endswith(('.xml','.rels')): ET.fromstring(z.read(name))
   if not name.endswith('.rels'):continue
   parent=posixpath.dirname(posixpath.dirname(name)) if name!='_rels/.rels' else ''
   for rel in ET.fromstring(z.read(name)):
    if rel.attrib.get('TargetMode')=='External':continue
    target=posixpath.normpath(posixpath.join(parent,rel.attrib['Target'])).lstrip('/')
    assert target in names,(name,target)
 print('PASS: crop, rotate, zoom, reset, PPT download/inspect, invalid file, 320/400px layout, XML relationships, editable shapes')
asyncio.run(main())
