import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {installDemo} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0];browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']})})
after(async()=>{await browser?.close();await server?.close()})
async function make(mode){const page=await browser.newPage({viewport:{width:1600,height:1000}});await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.addInitScript(installDemo,{mode,view:'map'});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'));await page.locator(mode==='native'?'#connect':'#workspace').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('3'),mode==='native'?'#file-count':'#in-count');return page}
async function expand(page,mode){for(const name of ['강남케이블공사','작업자료']){if(mode==='native')await page.getByRole('button',{name:name+' 펼치기',exact:true}).click();else await page.locator('.map-folder').filter({has:page.getByRole('button',{name,exact:true})}).getByRole('button',{name:'하위 항목 펼치기'}).click()}}
for(const mode of ['native','web'])test(`${mode}: 폴더 더블클릭·동일 선택·검색·지도에서 목적지 지정 후 한 번 승인`,async()=>{
 const page=await make(mode),errors=[];page.on('pageerror',e=>errors.push(e.message));const count=mode==='native'?'#file-count':'#in-count',original=page.locator(mode==='native'?'#files':'#inbox')
 try{
  await expand(page,mode);await page.locator('.map-folder').getByRole('button',{name:'업무자료',exact:true}).dblclick();await page.locator('#inline-files').waitFor({state:'visible'})
  assert.equal(await original.isVisible(),true)
  await page.locator('#inline-source-search').fill('작업절차서');assert.equal(await page.locator('#source-search').inputValue(),'작업절차서');assert.equal(await page.locator('#inline-file-list input[type=checkbox]').count(),1)
  await page.locator('#inline-select-all').check();assert.equal(await original.locator('input:checked').count(),1)
  await page.locator('#inline-source-search').fill('');await page.locator('#inline-select-all').check();assert.equal(await original.locator('input:checked').count(),3)
  await page.locator('.map-folder').getByRole('button',{name:'작업절차서',exact:true}).click();assert.equal(await page.locator('#inline-files').isVisible(),true);assert.match(await page.locator('#inline-move').textContent(),/3개 이동/)
  if(mode==='native')await page.evaluate(()=>demo.cancelConfirm=true);else page.once('dialog',d=>d.dismiss())
  await page.locator('#inline-move').click();await page.waitForFunction(()=>!document.querySelector('#inline-move').disabled);assert.ok((await page.locator(count).textContent()).startsWith('3'))
  if(mode==='native')await page.evaluate(()=>demo.cancelConfirm=false);else page.once('dialog',d=>d.accept())
  await page.locator('#inline-move').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('0'),count);assert.match(await page.locator('#transfer-message').textContent(),/완료 3건/)
  await page.locator('.inline-files-close').click();assert.equal(await page.locator('#inline-files').isVisible(),false);assert.deepEqual(errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: Shift+Enter·Esc와 외부 클릭, 선택 중 다른 폴더 더블클릭은 원본 유지`,async()=>{
 const page=await make(mode),count=mode==='native'?'#file-count':'#in-count'
 try{
  await expand(page,mode);const root=page.locator('.map-folder').getByRole('button',{name:'업무자료',exact:true});await root.press('Shift+Enter');await page.locator('#inline-files').waitFor({state:'visible'});await page.keyboard.press('Escape');assert.equal(await page.locator('#inline-files').isVisible(),false)
  await page.locator('#open-inline-files').click();await page.locator('.map-folder').getByRole('button',{name:'작업절차서',exact:true}).click();assert.equal(await page.locator('#inline-files').isVisible(),false)
  await root.dblclick();await page.locator('#inline-select-all').check();await page.locator('.map-folder').getByRole('button',{name:'작업절차서',exact:true}).dblclick();assert.equal(await page.locator('#inline-files').isVisible(),true);assert.ok((await page.locator(count).textContent()).startsWith('3'));assert.match(await page.locator('#selection-count').textContent(),/3개 선택/)
  const before=await page.locator('#inline-files').boundingBox(),heading=await page.locator('.inline-files-heading h3').boundingBox();await page.mouse.move(heading.x+30,heading.y+10);await page.mouse.down();await page.mouse.move(heading.x+150,heading.y+50,{steps:6});await page.mouse.up();const after=await page.locator('#inline-files').boundingBox();assert.ok(after.x!==before.x||after.y!==before.y);await page.locator('.inline-files-heading h3').press('ArrowLeft')
  for(const width of [1400,400]){await page.setViewportSize({width,height:1000});await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);const rect=await page.locator('#inline-files').boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width&&rect.y>=0&&rect.y+rect.height<=1000)}
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: 옆 목록의 선택한 세 파일을 지도 폴더로 드래그해 한 번 승인`,async()=>{
 const page=await make(mode),count=mode==='native'?'#file-count':'#in-count'
 try{
  await expand(page,mode);await page.locator('.map-folder').getByRole('button',{name:'업무자료',exact:true}).dblclick();await page.locator('#inline-select-all').check();const target=page.locator('.map-folder').filter({has:page.getByRole('button',{name:'작업절차서',exact:true})})
  let confirmations=0;if(mode==='web')page.on('dialog',async d=>{confirmations++;await d.accept()})
  if(mode==='native'){const a=await page.locator('#inline-file-list .file-label').first().boundingBox(),b=await target.boundingBox();await page.mouse.move(a.x+30,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+30,b.y+b.height/2,{steps:12});await page.mouse.up()}else await page.locator('#inline-file-list .entry').first().dragTo(target)
  await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('0'),count)
  if(mode==='native'){assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='plugin:dialog|message').length),1);assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='open_entry').length),0)}else assert.equal(confirmations,1)
 }finally{await page.close()}
})
