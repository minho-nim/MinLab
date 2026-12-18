import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {installDemo,useBrowsedDestination} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0];browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']})})
after(async()=>{await browser?.close();await server?.close()})
for(const mode of ['native','web'])test(`${mode}: independent source, map search, approval cancellation, move and undo`,async()=>{
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.addInitScript(installDemo,{mode,independentSource:true});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'))
 const count=mode==='native'?'#file-count':'#in-count'
 try{
  await page.locator(mode==='native'?'#connect':'#workspace').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('3'),count)
  await page.locator('#source-connect').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('2'),count)
  assert.equal(await page.locator('.map-folder').filter({hasText:'하위원본'}).count(),0)
  await page.getByRole('checkbox',{name:'외부문서.pdf 선택',exact:true}).check()
  const reads=await page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='list_directory').length:demoFiles.reads)
  await page.locator('#search').fill('총괄장');assert.equal(await page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='list_directory').length:demoFiles.reads),reads);await page.locator('#map-search-results').getByRole('option').click()
  assert.equal(await page.getByRole('checkbox',{name:'외부문서.pdf 선택',exact:true}).isChecked(),true)
  assert.match(await page.locator('#transfer-path').textContent(),/총괄장/)
  await useBrowsedDestination(page,mode);await page.locator('#move-selected').click();await page.locator('#move-confirmation button[value=cancel]').click();await page.waitForFunction(()=>!document.querySelector('#move-selected').disabled)
  assert.ok((await page.locator(count).textContent()).startsWith('2'))
  await page.locator('#move-selected').click();await page.locator('#move-confirmation button[value=approve]').click();await page.waitForFunction(()=>!document.querySelector('#completion').hidden);assert.ok((await page.locator(count).textContent()).startsWith(mode==='native'?'1':'2'))
  assert.match(await page.locator('#transfer-message').textContent(),/완료 1건/)
  await page.locator('#open-history').click()
  if(mode==='native'){
   await page.getByRole('button',{name:'원래 위치로 되돌리기',exact:true}).first().click()
   await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('2'),count)
  }else assert.match(await page.locator('#history').textContent(),/원본 유지/)
  await page.locator('.tools-close').click()
  const row=page.locator(mode==='native'?'#files .source-folder':'#inbox .entry').filter({hasText:'하위원본'});await row.getByRole('button',{name:'열기',exact:true}).click();await page.getByRole('checkbox',{name:'추가검토.pdf 선택',exact:true}).waitFor();assert.match(await page.locator('#transfer-path').textContent(),/총괄장/)
  const size=await page.locator('main').boundingBox();assert.ok(size.width>1800);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  for(const width of [400,900,1400]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)}
  await page.setViewportSize({width:1920,height:1080});assert.deepEqual(errors,[])
  if(process.env.MINFOLDER_CAPTURE_DIR){await mkdir(process.env.MINFOLDER_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.MINFOLDER_CAPTURE_DIR+'/'+mode+'-independent-source.png'})}
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: queued file retains its original source after changing the source pane`,async()=>{
 const page=await browser.newPage({viewport:{width:1400,height:900}});await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.addInitScript(installDemo,{mode,independentSource:true});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'));const count=mode==='native'?'#file-count':'#in-count'
 try{
  await page.locator(mode==='native'?'#connect':'#workspace').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('3'),count)
  await page.locator('#source-connect').click();await page.locator('.map-folder').getByRole('button',{name:'업무자료',exact:true}).click();await page.getByRole('checkbox',{name:'외부문서.pdf 선택',exact:true}).check()
  await useBrowsedDestination(page,mode);await page.locator('#move-selected').click();await page.locator('#move-confirmation button[value=cancel]').click();await page.waitForFunction(()=>!document.querySelector('#move-selected').disabled)
  assert.match(await page.locator('#open-review').textContent(),/0건/)
  await page.locator(mode==='native'?'#files .file-row':'#inbox .entry').filter({hasText:'외부문서.pdf'}).getByRole('button',{name:'이동 대기에 추가'}).click()
  await page.locator('#queue select').selectOption({label:'업무자료'})
  await page.locator('.tools-close').click()
  await page.locator('#use-folder').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('3'),count)
  await page.locator('#open-review').click()
  await page.locator('#approve').click();await page.locator('#move-confirmation button[value=approve]').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('4'),count);await page.locator('.tools-close').click()
  await page.locator('#open-history').click()
  if(mode==='native'){
   await page.getByRole('button',{name:'원래 위치로 되돌리기',exact:true}).first().click()
   await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('3'),count)
  }else assert.match(await page.locator('#history').textContent(),/원본 유지/)
  await page.locator('.tools-close').click()
  await page.locator('#source-connect').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('2'),count);await page.getByRole('checkbox',{name:'외부문서.pdf 선택',exact:true}).waitFor()
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: larger windows grow the default map while preserving a manually resized pane`,async()=>{
 const page=await browser.newPage({viewport:{width:1400,height:720}});await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.addInitScript(installDemo,{mode});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'))
 try{
  const panel=page.locator(mode==='native'?'.map-panel':'.board>.panel').first();const small=(await panel.boundingBox()).height
  await page.setViewportSize({width:1400,height:1080});await page.waitForFunction(({selector,small})=>document.querySelector(selector).getBoundingClientRect().height>small+80,{selector:mode==='native'?'.map-panel':'.board>.panel',small})
  await page.locator('#resize-explorer').focus();await page.keyboard.press('ArrowUp');const manual=(await panel.boundingBox()).height
  await page.setViewportSize({width:1400,height:900});await page.waitForTimeout(100);await page.setViewportSize({width:1400,height:1080});await page.waitForTimeout(100)
  assert.ok(Math.abs((await panel.boundingBox()).height-manual)<1)
  await page.setViewportSize({width:1400,height:900});await page.waitForTimeout(100);const clamped=await panel.boundingBox();await page.locator('#resize-explorer').click();await page.keyboard.press('ArrowUp');assert.ok((await panel.boundingBox()).height<clamped.height)
 }finally{await page.close()}
})
