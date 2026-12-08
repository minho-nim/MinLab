import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {installDemo,useBrowsedDestination} from './fixtures/demo.mjs'
import {mkdir} from 'node:fs/promises'
let server,browser,url
before(async()=>{server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0];browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']})})
after(async()=>{await browser?.close();await server?.close()})
async function make(mode,options={}){
 const page=await browser.newPage({viewport:{width:1600,height:1000}});page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.addInitScript(installDemo,{mode,view:'map',...options});await page.addInitScript(()=>{window.openedDocuments=[];window.open=()=>{const log={};openedDocuments.push(log);return {opener:null,location:{replace:value=>log.url=value},close:()=>log.closed=true}}});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'));await page.locator(mode==='native'?'#connect':'#workspace').click();await page.waitForFunction(expected=>(window.demo?demo.calls.filter(c=>c.cmd==='list_directory').length:demoFiles.reads)===expected&&document.querySelector('#map-stop').hidden,options.manyFolders?8:4);return page
}
const reads=page=>page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='list_directory').length:demoFiles.reads)
for(const mode of ['native','web'])test(`${mode}: batch expansion preserves source and destination; collapse cancels further expansion`,async()=>{
 const page=await make(mode)
 try{
  assert.equal(await reads(page),4);await page.locator('#select-all').check();await page.locator('.map-folder').getByRole('button',{name:'계약별공사자료',exact:true}).click();await page.locator('#map-expand').click();await page.locator('.map-folder').getByRole('button',{name:'견적및계약',exact:true}).first().waitFor();await page.waitForFunction(()=>document.querySelector('#map-stop').hidden)
  assert.equal(await reads(page),7,'three project folders are read, never the next level or all pages');assert.match(await page.locator('#selection-count').textContent(),/3개 선택/);assert.match(await page.locator('#transfer-path').textContent(),/계약별공사자료/)
  await page.locator('#map-collapse').click();await page.waitForTimeout(100);assert.equal(await page.locator('.map-folder').getByRole('button',{name:'강남케이블공사',exact:true}).count(),0);assert.match(await page.locator('#selection-count').textContent(),/3개 선택/)
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: initial expansion remains bounded with 40 top-level folders`,async()=>{
 const page=await make(mode,{manyFolders:true})
 try{assert.equal(await reads(page),8);assert.match(await page.locator('#tree-expansion-state').textContent(),/읽은 범위/);assert.equal(await page.locator('.map-folder').getByRole('button',{name:'깊은자료_0',exact:true}).count(),0);await page.locator('#map-expand').click();await page.waitForFunction(()=>document.querySelector('#map-stop').hidden);assert.equal(await reads(page),31,'opened branches do not consume the next batch');await page.locator('#map-expand').click();await page.waitForFunction(()=>document.querySelector('#map-stop').hidden);assert.equal(await reads(page),44,'repeat expansion continues through the remaining siblings');assert.deepEqual(page.errors,[])}finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: one selected filename reveals its recommended route without queuing or moving; search and folder contents open files`,async()=>{
 const page=await make(mode,{destinationFiles:true}),file='강남케이블공사_작업절차서_1123.docx'
 try{
  await page.getByRole('checkbox',{name:file+' 선택',exact:true}).check();await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'));await page.locator(mode==='native'?'.map-folder.is-suggested':'.map-folder.is-destination').getByRole('button',{name:'작업절차서',exact:true}).waitFor()
  assert.equal(await page.getByRole('checkbox',{name:file+' 선택',exact:true}).isChecked(),true);assert.equal(await page.locator('#workspace-tools').isVisible(),false);assert.equal(await page.locator('#queue .balance-row').count(),0)
  await page.locator('#destination-contents').getByRole('button',{name:'2026년_업무지침_검토완료.pdf 열기',exact:true}).click()
  await page.locator('#search').fill('강남케이블공사_작업절차서_1123');await page.locator('#map-search-results').getByRole('button',{name:file+' 열기',exact:true}).first().click()
  if(mode==='native'){assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='open_entry').length),2);assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),0)}else{assert.equal(await page.evaluate(()=>openedDocuments.length),2);assert.ok(await page.evaluate(()=>openedDocuments.every(x=>x.url.startsWith('blob:'))))}
  assert.equal(await page.getByRole('checkbox',{name:file+' 선택',exact:true}).isChecked(),true)
  await page.locator('#search').fill('');await page.locator('.map-folder').getByRole('button',{name:'총괄장',exact:true}).click();await page.getByRole('checkbox',{name:file+' 선택',exact:true}).uncheck();await page.getByRole('checkbox',{name:'평택설비공사_견적서_1123.pdf 선택',exact:true}).check();if(mode==='native')await useBrowsedDestination(page,mode);await page.waitForTimeout(100);assert.equal(await page.locator('#transfer-path').textContent(),'총괄장','a manually chosen destination wins over automatic recommendations')
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: approved neutral tree and source layout remains usable at 400 and 1400px`,async()=>{
 const page=await make(mode)
 try{await page.getByRole('checkbox',{name:'강남케이블공사_작업절차서_1123.docx 선택',exact:true}).check();await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'));await page.locator('#map-fit').click();for(const width of [1400,400]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);if(process.env.MINFOLDER_CAPTURE_DIR){await mkdir(process.env.MINFOLDER_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.MINFOLDER_CAPTURE_DIR+'/'+mode+'-tree-'+width+'.png',fullPage:width<900})}}assert.deepEqual(page.errors,[])}finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: automatic recommendation preserves ancestors of a branch explicitly opened by the user`,async()=>{
 const page=await make(mode)
 try{
  const invoice=page.locator('.map-folder').filter({has:page.getByRole('button',{name:'매입세금계산서',exact:true})})
  await invoice.getByRole('button',{name:mode==='native'?'매입세금계산서 펼치기':'하위 항목 펼치기',exact:true}).click()
  await page.getByRole('checkbox',{name:'강남케이블공사_작업절차서_1123.docx 선택',exact:true}).check();await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'))
  const accounting=page.locator('.map-folder').filter({has:page.getByRole('button',{name:'공무및회계',exact:true})});assert.equal(await accounting.locator('[aria-expanded]').getAttribute('aria-expanded'),'true');assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: mouse wheel scrolls vertically without changing map zoom`,async()=>{
 const page=await make(mode,{manyFolders:true})
 try{
  const tree=page.locator('#tree');await tree.evaluate(n=>{n.scrollTop=0;n.scrollLeft=0})
  const zoom=await page.locator('#zoom-level').textContent();await tree.hover();await page.mouse.wheel(0,360)
  await page.waitForFunction(()=>document.querySelector('#tree').scrollTop>0)
  assert.equal(await page.locator('#zoom-level').textContent(),zoom)
  await page.locator('#zoom-in').click();assert.notEqual(await page.locator('#zoom-level').textContent(),zoom)
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})

test('native: expanding a destination preserves existing source file controls',async()=>{
 const page=await make('native')
 try{
  await page.waitForTimeout(100)
  await page.evaluate(()=>window.originalSourceControl=document.querySelector('#files .file-label'))
  await page.locator('.map-folder').getByRole('button',{name:'계약별공사자료',exact:true}).click();await page.locator('#map-expand').click();await page.waitForFunction(()=>document.querySelector('#map-stop').hidden);await page.waitForTimeout(100)
  assert.equal(await page.evaluate(()=>originalSourceControl===document.querySelector('#files .file-label')),true,'destination reads must not replace source controls')
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: selected-branch collapse preserves other open branches and the source`,async()=>{
 const page=await make(mode)
 try{
  await page.locator('.map-folder').getByRole('button',{name:'계약별공사자료',exact:true}).click()
  await page.locator('#map-expand').click();await page.waitForFunction(()=>document.querySelector('#map-stop').hidden)
  await page.locator('#map-collapse-selected').click()
  const project=page.locator('.map-folder').filter({has:page.getByRole('button',{name:'계약별공사자료',exact:true})})
  const accounting=page.locator('.map-folder').filter({has:page.getByRole('button',{name:'공무및회계',exact:true})})
  assert.equal(await project.locator('[aria-expanded]').getAttribute('aria-expanded'),'false')
  assert.equal(await accounting.locator('[aria-expanded]').getAttribute('aria-expanded'),'true')
  assert.equal(await page.locator('#files [data-file-id],#inbox [data-file-id]').count(),3)
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: search distinguishes duplicate filenames, locates without moving and keeps selection`,async()=>{
 const page=await make(mode,{destinationFiles:true}),file='강남케이블공사_작업절차서_1123.docx'
 try{
  await page.getByRole('checkbox',{name:file+' 선택',exact:true}).check()
  await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'))
  assert.match(await page.locator('#transfer-full-path').textContent(),/업무자료.*계약별공사자료.*작업절차서/)
  await page.locator('#search').fill(file)
  const rows=page.locator('#map-search-results .map-search-row');assert.equal(await rows.count(),2)
  const nested=rows.filter({hasText:'상위 폴더 ·'}).filter({hasText:'작업자료'})
  await nested.getByRole('button',{name:file+' 지도에서 위치 보기',exact:true}).click()
  assert.equal(await page.locator('#search').inputValue(),'')
  assert.equal(await page.getByRole('checkbox',{name:file+' 선택',exact:true}).isChecked(),true)
  assert.match(await page.locator('#transfer-full-path').textContent(),/작업절차서$/)
  assert.equal(await page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='move_file').length:openedDocuments.length),0)
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: slow failed folder stays local and can be retried without losing other branches`,async()=>{
 const page=await make(mode)
 try{
  await page.evaluate(()=>{demoFiles.delays.set('계약별공사자료',1600);demoFiles.failures.add('계약별공사자료')})
  await page.locator('.map-folder').getByRole('button',{name:'계약별공사자료',exact:true}).click();await page.locator('#refresh').click();await page.locator('#refresh').click()
  const folder=page.locator('.map-folder').filter({has:page.getByRole('button',{name:'계약별공사자료',exact:true})})
  await folder.getByText('응답 대기 중',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>demoFiles.readLog.filter(n=>n==='계약별공사자료').length),2,'repeated refresh shares one pending request')
  await page.locator('.map-folder').getByRole('button',{name:'공무및회계',exact:true}).click()
  assert.match(await page.locator('#transfer-path').textContent(),/공무및회계/)
  await folder.getByRole('button',{name:'이 폴더 다시 읽기',exact:true}).waitFor()
  await page.evaluate(()=>{demoFiles.delays.clear();demoFiles.failures.clear()})
  await folder.getByRole('button',{name:'이 폴더 다시 읽기',exact:true}).click()
  await page.waitForFunction(()=>![...document.querySelectorAll('.map-folder')].some(n=>n.textContent.includes('연결 확인 필요')))
  assert.match(await page.locator('#transfer-path').textContent(),/공무및회계/)
  assert.equal(await page.locator('#files [data-file-id],#inbox [data-file-id]').count(),3)
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
