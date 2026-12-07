import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {installDemo} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0];browser=await chromium.launch({headless:true,args:['--no-sandbox']})})
after(async()=>{await browser?.close();await server?.close()})
const filename='강남케이블공사_작업절차서_1123.docx'
async function make(mode){const page=await browser.newPage({viewport:{width:1400,height:900}});page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));await page.route('**/@vite/client',r=>r.fulfill({contentType:'text/javascript',body:''}));await page.addInitScript(installDemo,{mode,view:'map',destinationFiles:true});await page.addInitScript(()=>{window.openedDocuments=[];window.open=()=>{const record={};openedDocuments.push(record);return {opener:null,location:{replace:url=>record.url=url},close(){}}}});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'));await page.locator(mode==='native'?'#connect':'#workspace').click();await page.waitForFunction(()=>document.querySelector('#map-stop').hidden&&document.querySelectorAll('#files [data-file-id],#inbox [data-file-id]').length===3);return page}
const opened=page=>page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='open_entry').length:openedDocuments.length)
const source=(page,mode)=>page.locator(mode==='native'?'.file-label':'.source-file-name').filter({hasText:filename})
for(const mode of ['native','web']){
 test(`${mode}: explorer lists files and file selection recommends without opening`,async()=>{
 const page=await make(mode);try{
 await page.locator('#view-columns').click();assert.equal(await page.locator('.column-file').filter({hasText:'송도케이블공사_위험성평가_1123.xlsx'}).count(),1);assert.equal(await page.locator('#view-columns').textContent(),'탐색기');await page.locator('.column-file').filter({hasText:filename}).click();await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'));assert.equal(await page.getByRole('checkbox',{name:filename+' 선택',exact:true}).isChecked(),true);assert.equal(await opened(page),0)
 await page.locator('#view-map').click();assert.equal(await page.locator('#show-files').isChecked(),true);assert.ok(await page.locator('#tree').getByRole('button',{name:filename,exact:true}).count()>0);assert.deepEqual(page.errors,[])
 }finally{await page.close()}})
 test(`${mode}: source single click selects, double click and Enter explicitly open`,async()=>{
 const page=await make(mode);try{
 await source(page,mode).click();assert.equal(await opened(page),0);assert.equal(await page.getByRole('checkbox',{name:filename+' 선택',exact:true}).isChecked(),true)
 await page.waitForTimeout(700);await source(page,mode).dblclick();await page.waitForFunction(()=>window.demo?demo.calls.some(c=>c.cmd==='open_entry'):openedDocuments.length>0);assert.equal(await opened(page),1);assert.equal(await page.getByRole('checkbox',{name:filename+' 선택',exact:true}).isChecked(),true)
 await source(page,mode).focus();await page.keyboard.press('Space');assert.equal(await page.getByRole('checkbox',{name:filename+' 선택',exact:true}).isChecked(),false);await page.keyboard.press('Space');assert.equal(await page.getByRole('checkbox',{name:filename+' 선택',exact:true}).isChecked(),true);await source(page,mode).focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>window.demo?demo.calls.filter(c=>c.cmd==='open_entry').length===2:openedDocuments.length===2);assert.deepEqual(page.errors,[])
 }finally{await page.close()}})
 test(`${mode}: file-only folder remains visible in explorer and preview never opens on selection`,async()=>{
 const page=await make(mode);try{
 await page.locator('#view-columns').click();for(const name of ['계약별공사자료','강남케이블공사','작업자료','작업절차서'])await page.locator('.column-folder').filter({hasText:name}).click()
 const last=page.locator('.folder-column').last();await last.locator('.column-file').first().waitFor();assert.equal(await last.locator('.column-file').count(),2);assert.doesNotMatch(await last.textContent(),/하위 폴더가 없어요|빈 폴더예요/)
 const file='2026년_업무지침_검토완료.pdf';await page.locator('#destination-contents').getByRole('button',{name:file,exact:true}).click();assert.equal(await opened(page),0);await page.locator('#destination-contents').getByRole('button',{name:file+' 열기',exact:true}).click();await page.waitForFunction(()=>window.demo?demo.calls.some(c=>c.cmd==='open_entry'):openedDocuments.length>0);assert.equal(await opened(page),1)
 assert.equal(await page.locator('#files [data-file-id],#inbox [data-file-id]').count(),3);await last.locator('.column-file').filter({hasText:file}).click();assert.equal(await page.locator('#files [data-file-id],#inbox [data-file-id]').count(),2);assert.equal(await page.getByRole('checkbox',{name:file+' 선택',exact:true}).isChecked(),true);assert.equal(await opened(page),1);assert.deepEqual(page.errors,[])
 }finally{await page.close()}})
}
for(const mode of ['native','web'])test(`${mode}: map file selects below and recommends; explicit Enter opens`,async()=>{
 const page=await make(mode);try{
 await page.locator('#tree').getByRole('button',{name:filename,exact:true}).click();await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'));assert.equal(await opened(page),0);assert.equal(await page.getByRole('checkbox',{name:filename+' 선택',exact:true}).isChecked(),true)
 await page.locator('#tree').getByRole('button',{name:filename,exact:true}).last().focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>window.demo?demo.calls.some(c=>c.cmd==='open_entry'):openedDocuments.length>0);assert.equal(await opened(page),1);assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: unselected explorer file double click opens exactly once`,async()=>{
 const page=await make(mode);try{
 await page.locator('#view-columns').click();await page.locator('.column-file').filter({hasText:filename}).dblclick();await page.waitForFunction(()=>window.demo?demo.calls.some(c=>c.cmd==='open_entry'):openedDocuments.length>0,{},{timeout:5000});assert.equal(await opened(page),1);assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
