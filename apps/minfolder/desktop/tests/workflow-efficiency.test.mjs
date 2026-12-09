import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {installDemo,useBrowsedDestination} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0];browser=await chromium.launch({headless:true,args:['--no-sandbox']})})
after(async()=>{await browser?.close();await server?.close()})
const file='강남케이블공사_작업절차서_1123.docx'
const folder=(page,name)=>page.locator('.map-folder').filter({has:page.getByRole('button',{name,exact:true})})
async function make(mode,options={}){const page=await browser.newPage({viewport:{width:1400,height:900}});page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));await page.route('**/@vite/client',r=>r.fulfill({contentType:'text/javascript',body:''}));await page.addInitScript(installDemo,{mode,view:'map',persistWorkspace:true,...options});await page.addInitScript(options=>{window.openedDocuments=[];window.open=()=>{const value={};openedDocuments.push(value);return {opener:null,location:{replace:url=>value.url=url},close(){}}};if(options.extraFile)demoFiles.addRootFile(options.extraFile)},options);await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'));await page.locator(mode==='native'?'#connect':'#workspace').click();await ready(page,mode,options.extraFile?4:3);return page}
const ready=(page,mode,count=3)=>page.waitForFunction(({id,count})=>document.querySelector(id).textContent.startsWith(String(count)),{id:mode==='native'?'#file-count':'#in-count',count})
const opened=page=>page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='open_entry').length:openedDocuments.length)
for(const mode of ['native','web'])test(`${mode}: compact rows keep type size, selection, metadata read policy and saved preference`,async()=>{
 const page=await make(mode)
 try{
  await page.getByRole('checkbox',{name:file+' 선택',exact:true}).check()
  const row=page.locator(mode==='native'?'#files .file-row':'#inbox .entry').filter({has:page.locator('[data-file-id]')}).first(),label=row.locator(mode==='native'?'.file-label>div:first-child':'.source-file-title')
  const before=await row.boundingBox(),font=await label.evaluate(n=>getComputedStyle(n).fontSize),reads=await page.evaluate(()=>demoFiles.fileReads.length)
  await page.locator('#source-density').selectOption('compact')
  assert.ok((await row.boundingBox()).height<before.height);assert.equal(await label.evaluate(n=>getComputedStyle(n).fontSize),font)
  assert.equal(await page.getByRole('checkbox',{name:file+' 선택',exact:true}).isChecked(),true)
  assert.equal(await page.locator('.source-file-head').isVisible(),true)
  if(mode==='native')assert.match(await row.locator('.file-size').textContent(),/KB/)
  else{assert.equal(await page.evaluate(()=>demoFiles.fileReads.length),reads);await page.locator('#source-sort').selectOption('modified');await page.waitForFunction(()=>document.querySelector('#source-summary').textContent.includes('Shift'));assert.notEqual(await row.locator('.file-size').textContent(),'—')}
  if(process.env.MINFOLDER_CAPTURE_DIR){await mkdir(process.env.MINFOLDER_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.MINFOLDER_CAPTURE_DIR+'/'+mode+'-compact.png'})}
  await page.reload();await ready(page,mode);assert.equal(await page.locator('#source-density').inputValue(),'compact');assert.equal(await page.locator('#select-all').isChecked(),false)
  await page.setViewportSize({width:400,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: keyboard source selection/opening and contextual find never approve moves`,async()=>{
 const page=await make(mode)
 try{
  const labels=page.locator(mode==='native'?'#files .file-label':'#inbox .source-file-name')
  await labels.first().focus();await page.keyboard.press('Space');assert.equal(await page.getByRole('checkbox',{name:file+' 선택',exact:true}).isChecked(),true);assert.equal(await opened(page),0)
  await page.keyboard.press('ArrowDown');assert.equal(await labels.nth(1).evaluate(n=>document.activeElement===n),true);await page.keyboard.press('Enter');assert.equal(await opened(page),1)
  await page.keyboard.press('Control+a');assert.match(await page.locator('#selection-count').textContent(),/3개 선택/)
  await page.keyboard.press('Control+f');assert.equal(await page.locator('#source-search').evaluate(n=>document.activeElement===n),true)
  await page.locator('#source-search').fill('평택');await page.keyboard.press('Control+a');assert.match(await page.locator('#selection-count').textContent(),/3개 선택/)
  assert.equal(await page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='move_file').length:0),0);assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: map arrows expand/select/collapse and Alt history preserves source`,async()=>{
 const page=await make(mode)
 try{
  const group=folder(page,'계약별공사자료');await group.getByRole('button',{name:'계약별공사자료',exact:true}).focus();await page.keyboard.press('ArrowLeft');assert.equal(await group.locator('[aria-expanded]').getAttribute('aria-expanded'),'false')
  await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.activeElement?.textContent==='계약별공사자료');await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.activeElement?.textContent==='강남케이블공사');assert.match(await page.locator('#transfer-path').textContent(),/강남/)
  await page.keyboard.press('ArrowDown');await page.waitForFunction(()=>document.activeElement?.textContent==='송도케이블공사');await page.keyboard.press('Alt+ArrowLeft');await page.waitForFunction(()=>document.activeElement?.textContent==='강남케이블공사');await page.keyboard.press('Alt+ArrowRight');await page.waitForFunction(()=>document.activeElement?.textContent==='송도케이블공사')
  await page.keyboard.press('Enter');assert.equal(await folder(page,'송도케이블공사').locator('[aria-expanded]').getAttribute('aria-expanded'),'true')
  await page.keyboard.press('Control+f');assert.equal(await page.locator('#search').evaluate(n=>document.activeElement===n),true)
  assert.equal(await page.locator('#files [data-file-id],#inbox [data-file-id]').count(),3);assert.equal(await opened(page),0);assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: filename evidence and manual choice remain distinct`,async()=>{
 const page=await make(mode)
 try{
  await page.getByRole('checkbox',{name:file+' 선택',exact:true}).check();await page.waitForFunction(()=>document.querySelector('#recommendation-evidence')?.textContent.includes('파일명 규칙 추천'));assert.match(await page.locator('#recommendation-evidence').textContent(),/계약·팀과 문서 종류/)
  await folder(page,'총괄장').getByRole('button',{name:'총괄장',exact:true}).click()
  if(mode==='native'){
   assert.match(await page.locator('#transfer-path').textContent(),/작업절차서/)
   assert.match(await page.locator('#outlook-links-open').textContent(),/총괄장/)
   assert.equal(await page.locator('#move-selected').isDisabled(),true)
  }
  await useBrowsedDestination(page,mode);assert.match(await page.locator('#recommendation-evidence').textContent(),/직접 지정/);assert.doesNotMatch(await page.locator('#recommendation-evidence').textContent(),/승인 기록 추천|파일명 규칙 추천/)
  assert.equal(await page.locator('#queue .balance-row').count(),0);assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: approved filename family labels its actual approval history`,async()=>{
 const page=await make(mode,{closedLearningFolder:true})
 try{
  await page.evaluate(async name=>{const {createLearning}=await import('/learning.js'),scope=window.demo?'desktop:'+demo.entries.find(e=>e.relative.length===0).path:'web:'+JSON.parse(localStorage.getItem('demo.idb:learning-scopes'))[0].id;createLearning({scope}).learn(name,['별도보관','보관함','최종서류'],'approved-example')},file)
  await page.reload();await ready(page,mode);await page.getByRole('checkbox',{name:file+' 선택',exact:true}).check();await page.waitForFunction(()=>document.querySelector('#recommendation-evidence')?.textContent.includes('승인 기록 추천'));assert.match(await page.locator('#transfer-path').textContent(),/최종서류/);assert.equal(await page.locator('#queue .balance-row').count(),0);assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: ambiguous projects show related folders without selecting or moving automatically`,async()=>{
 const name='강남케이블공사_송도케이블공사_작업절차서.docx',page=await make(mode,{extraFile:name})
 try{
  await page.getByRole('checkbox',{name:name+' 선택',exact:true}).check();await page.getByRole('button',{name:'강남케이블공사 보기',exact:true}).waitFor();assert.equal(await page.locator('.recommendation-candidates button').count(),2);assert.equal(await page.locator('#move-selected').isDisabled(),true)
  await page.getByRole('button',{name:'송도케이블공사 보기',exact:true}).click();await page.waitForFunction(()=>document.activeElement?.textContent==='송도케이블공사');await useBrowsedDestination(page,mode);assert.match(await page.locator('#transfer-path').textContent(),/송도/);assert.match(await page.locator('#recommendation-evidence').textContent(),/직접 지정/);assert.equal(await page.locator('#queue .balance-row').count(),0);assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: pending recommendation disables stale target and cannot override a later manual choice`,async()=>{
 const page=await make(mode)
 try{
  await page.getByRole('checkbox',{name:file+' 선택',exact:true}).check();await page.waitForFunction(()=>document.querySelector('#recommendation-evidence')?.textContent.includes('파일명 규칙 추천'));await page.getByRole('checkbox',{name:file+' 선택',exact:true}).uncheck();await page.evaluate(()=>demoFiles.delays.set('송도케이블공사',1100));await page.getByRole('checkbox',{name:'송도케이블공사_위험성평가_1123.xlsx 선택',exact:true}).check();assert.match(await page.locator('#recommendation-evidence').textContent(),/추천 확인 중/);assert.equal(await page.locator('#move-selected').isDisabled(),true)
  await folder(page,'총괄장').getByRole('button',{name:'총괄장',exact:true}).click();await useBrowsedDestination(page,mode);await page.waitForTimeout(1300);assert.match(await page.locator('#transfer-path').textContent(),/총괄장/);assert.match(await page.locator('#recommendation-evidence').textContent(),/직접 지정/);assert.equal(await page.locator('#queue .balance-row').count(),0);assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
