import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {installDemo,useBrowsedDestination} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0];browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']})})
after(async()=>{await browser?.close();await server?.close()})
async function make(mode,options={}){const page=await browser.newPage({viewport:{width:1400,height:900}});await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.addInitScript(installDemo,{mode,view:'map',sourceDates:true,...options});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'));await page.locator(mode==='native'?'#connect':'#workspace').click();await page.waitForFunction(({id,count})=>document.querySelector(id).textContent.startsWith(String(count)),{id:mode==='native'?'#file-count':'#in-count',count:options.readyCount??3});return page}
const rows=(page,mode)=>page.locator(mode==='native'?'#files .file-row':'#inbox .entry').filter({has:page.locator('input[type=checkbox]')})
async function target(page,mode){
 if(mode==='native'){
  for(const name of ['강남케이블공사','작업자료']){
   const open=page.getByRole('button',{name:name+' 펼치기',exact:true})
   if(await open.count())await open.click()
  }
  await page.locator('.map-folder').getByRole('button',{name:'작업절차서',exact:true}).click()
 }else{
  await page.locator('.map-folder').getByRole('button',{name:'업무자료',exact:true}).click()
  for(const name of ['계약별공사자료','강남케이블공사','작업자료','작업절차서'])await page.locator('#destination-contents').getByRole('button',{name,exact:true}).click()
 }
}
for(const mode of ['native','web'])test(`${mode}: 종류 필터·보이는 전체 선택·숨긴 선택 안내와 이동 승인`,async()=>{
 const page=await make(mode),list=rows(page,mode)
 try{
  await list.filter({hasText:'강남케이블공사'}).locator('input').check();await page.locator('#source-type').selectOption('pdf')
  assert.equal(await list.count(),1);assert.match(await list.textContent(),/평택/);assert.match(await page.locator('#selection-count').textContent(),/목록 밖 1개 포함/)
  await page.locator('#select-all').check();assert.match(await page.locator('#selection-count').textContent(),/2개 선택/);await page.locator('#select-all').uncheck();assert.match(await page.locator('#selection-count').textContent(),/1개 선택/)
  await target(page,mode);await useBrowsedDestination(page,mode)
  await page.locator('#move-selected').click()
  await page.locator('#move-confirmation[open]').waitFor()
  const confirmation=await page.locator('#move-confirmation').textContent()
  await page.locator('#move-confirmation button[value=cancel]').click()
  await page.waitForFunction(()=>!document.querySelector('#move-selected').disabled)
  if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),0)
  assert.match(confirmation,/목록 밖 선택 1개/)
  await page.locator('#clear-selection').click();await page.locator('#source-search').fill('찾을수없는파일');assert.equal(await list.count(),0);await page.getByRole('button',{name:'검색·필터 초기화',exact:true}).click();assert.equal(await list.count(),3);assert.match(await page.locator('#selection-count').textContent(),/0개 선택/)
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: 최근 수정순과 Shift 범위 선택은 화면에 보이는 순서를 사용`,async()=>{
 const page=await make(mode),list=rows(page,mode)
 try{
  if(mode==='web')assert.equal(await page.evaluate(()=>demoFiles.fileReads.length),0,'기본 이름순에서는 파일 메타데이터를 추가로 읽지 않음')
  await page.locator('#source-sort').selectOption('modified');await page.waitForFunction(selector=>document.querySelector(selector).textContent.includes('송도'),mode==='native'?'#files .file-row':'#inbox .entry:has(input)')
  const names=await list.allTextContents();assert.match(names[0],/송도/);assert.match(names[1],/평택/);assert.match(names[2],/강남/)
  await list.first().locator('input').check();await list.last().locator('input').click({modifiers:['Shift']});assert.match(await page.locator('#selection-count').textContent(),/3개 선택/)
  await page.locator('#source-type').selectOption('excel');assert.equal(await list.count(),1);assert.match(await list.textContent(),/송도/);assert.match(await page.locator('#selection-count').textContent(),/목록 밖 2개 포함/)
  await page.locator('#source-search').fill('ㅅㄷ');assert.equal(await list.count(),1)
  if(mode==='web')assert.equal(await page.evaluate(()=>demoFiles.fileReads.length),3)
 }finally{await page.close()}
})
test('web: 수정일을 읽는 도중 검색해도 중복 읽지 않고 실패한 항목도 목록에 유지',async()=>{
 const page=await make('web',{metadataError:true,metadataDelay:400}),list=rows(page,'web')
 try{
  await page.locator('#source-sort').selectOption('modified');await page.locator('#source-search').fill('평');await page.locator('#source-search').fill('평택');await page.locator('#source-search').fill('')
  const check=list.filter({hasText:'강남'}).locator('input');await check.check();const focus=await check.getAttribute('data-file-id')
  await page.waitForFunction(()=>document.querySelector('#source-summary').textContent.includes('확인 불가 1개'));assert.equal(await page.evaluate(()=>document.activeElement.dataset.fileId),focus)
  assert.equal(await page.evaluate(()=>demoFiles.fileReads.length),3);assert.equal(await list.count(),3);assert.match(await list.last().textContent(),/송도/)
  await list.last().locator('input').check();assert.match(await page.locator('#selection-count').textContent(),/2개 선택/)
 }finally{await page.close()}
})

test('web: 추가로 읽은 파일까지 필터·정렬하고 조건 변경 시 첫 페이지로 복귀',async()=>{
 const page=await make('web',{manyFiles:true,moreFiles:145,readyCount:97}),list=rows(page,'web')
 try{
  await page.locator('#source-type').selectOption('pdf');assert.equal(await list.count(),95)
  await page.locator('#inbox').getByRole('button',{name:'다음 항목 불러오기',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#in-count').textContent.endsWith('148'))
  assert.equal(await list.count(),46);assert.match(await page.locator('#source-summary').textContent(),/148개 중 46개 표시/)
  await page.locator('#source-search').fill('추가자료_14');assert.equal(await list.count(),7);assert.match(await page.locator('#source-summary').textContent(),/148개 중 7개 표시/)
  assert.equal(await page.evaluate(()=>demoFiles.fileReads.length),0)
 }finally{await page.close()}
})
