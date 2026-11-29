import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {installDemo} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0];browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']})})
after(async()=>{await browser?.close();await server?.close()})
for(const mode of ['native','web'])test(`${mode}: 초기 지도에 닫힌 가지는 읽지 않고 폴더 선택 시 실제 내용 확인`,async()=>{
 const page=await browser.newPage({viewport:{width:1600,height:1000}})
 try{
  await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.addInitScript(installDemo,{mode,view:'map'});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'));await page.locator(mode==='native'?'#connect':'#workspace').click();await page.locator('.map-folder').getByRole('button',{name:'강남케이블공사',exact:true}).waitFor()
  if(mode==='native')await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('폴더 연결 완료'))
  await page.waitForTimeout(100)
  const reads=()=>page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='list_directory').length:demoFiles.reads)
  assert.equal(await reads(),4,'root and first pages of its three direct child folders; no deeper descendants')
  await page.locator('.map-folder').getByRole('button',{name:'공무및회계',exact:true}).click();await page.locator('#destination-contents').getByRole('button',{name:'매입세금계산서',exact:true}).waitFor()
  assert.equal(await reads(),4,'already opened top-level content is cached');assert.equal(await page.locator(mode==='native'?'#files .file-row':'#inbox .entry input').count(),3,'original source remains intact')
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: 승인 기록의 닫힌 목적지는 추천할 때만 확인하고 원본·이동 승인을 유지`,async()=>{
 const page=await browser.newPage({viewport:{width:1600,height:1000}})
 try{
  await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.addInitScript(installDemo,{mode,view:'map',persistWorkspace:true,closedLearningFolder:true});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'));await page.locator(mode==='native'?'#connect':'#workspace').click();await page.locator('.map-folder').getByRole('button',{name:'강남케이블공사',exact:true}).waitFor()
  await page.evaluate(async mode=>{
   const {createLearning}=await import('/learning.js'),scope=mode==='native'?'desktop:'+demo.entries.find(e=>e.relative.length===0).path:'web:'+JSON.parse(localStorage.getItem('demo.idb:learning-scopes'))[0].id
   createLearning({scope}).learn('강남케이블공사_작업절차서_1123.docx',['별도보관','보관함','최종서류'],'remembered-test')
  },mode)
  await page.reload();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('3'),mode==='native'?'#file-count':'#in-count');await page.locator('.map-folder').getByRole('button',{name:'강남케이블공사',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'최종서류',exact:true}).count(),0)
  const source=page.locator(mode==='native'?'#files .file-row':'#inbox .entry').filter({hasText:'강남케이블공사_작업절차서_1123.docx'});await source.getByRole('button',{name:'분류',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('#queue select')?.value)
  assert.match(await page.locator('#queue select option:checked').textContent(),/보관함.*최종서류/);assert.match(await page.locator('#queue').textContent(),/승인 기록 추천|승인한 같은 파일명 유형/)
  assert.ok((await page.locator(mode==='native'?'#file-count':'#in-count').textContent()).startsWith('3'))
  if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),0)
 }finally{await page.close()}
})
