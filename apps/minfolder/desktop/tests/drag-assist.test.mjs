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
const folder=(page,name)=>page.locator('.map-folder').getByRole('button',{name,exact:true})
async function hover(page,locator){const b=await locator.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:12});await page.mouse.move(b.x+b.width/2+1,b.y+b.height/2);await page.mouse.move(b.x+b.width/2,b.y+b.height/2)}
async function begin(page,mode,map=false){const row=map?page.locator('#tree .map-file').filter({hasText:'강남케이블공사_작업절차서'}):page.locator(mode==='native'?'#files .file-label':'#inbox .entry').filter({hasText:'강남케이블공사_작업절차서'});await row.scrollIntoViewIfNeeded();const a=await row.boundingBox();await page.mouse.move(a.x+30,a.y+a.height/2);await page.mouse.down()}
for(const mode of ['native','web'])test(`${mode}: 누적 선택을 유지한 채 접힌 경로를 펼치고 놓은 뒤 한 번 승인`,async()=>{
 const page=await make(mode),count=mode==='native'?'#file-count':'#in-count'
 try{
  assert.equal(await page.locator('#inline-files,#open-inline-files').count(),0)
  await page.locator('#select-all').check();
  await begin(page,mode);await hover(page,folder(page,'강남케이블공사'));await folder(page,'작업자료').waitFor();await hover(page,folder(page,'작업자료'));await folder(page,'작업절차서').waitFor()
  assert.ok((await page.locator(count).textContent()).startsWith('3'));assert.match(await page.locator('#selection-count').textContent(),/3개 선택/)
  if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),0);else assert.equal(await page.locator('#move-confirmation').isVisible(),false)
  await hover(page,folder(page,'작업절차서'));await page.waitForFunction(()=>document.querySelector('#drag-feedback .drag-target-path').textContent.endsWith('작업절차서'));assert.match(await page.locator('#drag-feedback strong').textContent(),mode==='web'?/파일 3개 복사 → 작업절차서/:/파일 3개 이동 → 작업절차서/);assert.match(await page.locator('#drag-feedback .drag-target-path').textContent(),/업무자료.*계약별공사자료.*작업자료/);await page.mouse.up();await page.locator('#move-confirmation button[value=approve]').click();await page.waitForFunction(()=>!document.querySelector('#completion').hidden);assert.ok((await page.locator(count).textContent()).startsWith(mode==='native'?'0':'3'))
  assert.equal(await page.locator('#drag-feedback').isVisible(),false)
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: 가장자리 자동 이동과 Esc 취소 후 이동·읽기 보조 중단`,async()=>{
 const page=await make(mode)
 try{
  for(const name of ['강남케이블공사','작업자료']){if(mode==='native')await page.getByRole('button',{name:name+' 펼치기',exact:true}).click();else await page.locator('.map-folder').filter({has:page.getByRole('button',{name,exact:true})}).getByRole('button',{name:'하위 항목 펼치기'}).click()}
  await page.setViewportSize({width:1000,height:900});await page.locator('#select-all').check();await begin(page,mode);const r=await page.locator('#tree').boundingBox();await page.mouse.move(r.x+r.width-8,r.y+100,{steps:12});await page.mouse.move(r.x+r.width-9,r.y+101);await page.mouse.move(r.x+r.width-8,r.y+100);await page.waitForFunction(()=>document.querySelector('#tree').scrollLeft>40)
  await page.keyboard.press('Escape');await page.mouse.up();await page.locator('#drag-feedback').waitFor({state:'hidden'});const scroll=await page.locator('#tree').evaluate(n=>n.scrollLeft);await page.waitForTimeout(750);assert.equal(await page.locator('#tree').evaluate(n=>n.scrollLeft),scroll)
  if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),0)
 }finally{await page.close()}
})
test('web: 지도 파일에서 시작한 드래그도 가지를 펼치는 동안 원본 DOM을 유지',async()=>{
 const page=await make('web')
 try{
  await page.locator('.map-display-options summary').click();await page.locator('#show-files').check();await page.locator('.map-display-options summary').click();await begin(page,'web',true);await hover(page,folder(page,'강남케이블공사'));await folder(page,'작업자료').waitFor();assert.equal(await page.locator('.drag-source-retained').count(),1)
  await hover(page,folder(page,'작업자료'));await folder(page,'작업절차서').waitFor();await hover(page,folder(page,'작업절차서'));await page.waitForFunction(()=>document.querySelector('#drag-feedback .drag-target-path').textContent.endsWith('작업절차서'));assert.match(await page.locator('#drag-feedback strong').textContent(),/파일 1개 복사 → 작업절차서/);assert.match(await page.locator('#drag-feedback .drag-target-path').textContent(),/업무자료.*계약별공사자료.*작업자료/);await page.mouse.up();await page.locator('#move-confirmation button[value=approve]').click();await page.waitForFunction(()=>!document.querySelector('#completion').hidden);assert.equal(await page.locator('#in-count').textContent(),'3');assert.equal(await page.locator('.drag-source-retained').count(),0)
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: 펼침 대기 중 취소하면 추가 읽기나 파일 이동을 하지 않음`,async()=>{
 const page=await make(mode)
 try{
  await page.locator('#select-all').check();const reads=await page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='list_directory').length:demoFiles.reads)
  await begin(page,mode);await hover(page,folder(page,'강남케이블공사'));await page.waitForTimeout(200);assert.equal(await folder(page,'작업자료').count(),0);await page.keyboard.press('Escape');await page.mouse.up();await page.waitForTimeout(750)
  assert.equal(await folder(page,'작업자료').count(),0);assert.equal(await page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='list_directory').length:demoFiles.reads),reads);assert.equal(await page.locator('#drag-feedback').isVisible(),false)
 }finally{await page.close()}
})
