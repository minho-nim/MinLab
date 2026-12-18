import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {installDemo} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0];browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']})})
after(async()=>{await browser?.close();await server?.close()})
async function make(mode){const page=await browser.newPage({viewport:{width:1400,height:900}});page.on('dialog',d=>d.accept());await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.addInitScript(installDemo,{mode,view:'columns',manyFiles:true});await page.goto(url+(mode==='web'?'index.html':'desktop/index.html'));await page.locator(mode==='web'?'#workspace':'#connect').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('48'),mode==='web'?'#in-count':'#file-count');return page}
for(const mode of ['native','web'])test(`${mode}: 범위·전체 선택, 목적지 검색, 고정 폴더, 원본 유지`,async()=>{
 const page=await make(mode),errors=[];page.on('pageerror',e=>errors.push(e.message))
 try{
  const rows=page.locator(mode==='web'?'#inbox .entry':'#files .file-row'),checks=rows.locator('input[type=checkbox]')
  await checks.nth(0).check();await page.keyboard.down('Shift');await checks.nth(2).click();await page.keyboard.up('Shift');assert.equal(await page.locator('#selection-count').textContent(),'3개 선택');assert.equal(await page.locator('#select-all').evaluate(n=>n.indeterminate),true)
  await page.locator('.column-folder').filter({hasText:'총괄장'}).click();assert.equal(await page.locator('#selection-count').textContent(),'3개 선택')
  await page.locator(mode==='web'?'#pin':'#pin-current').click()
  await page.locator('#select-all').check();assert.equal(await page.locator('#selection-count').textContent(),'48개 선택');await page.locator('#clear-selection').click();assert.equal(await page.locator('#selection-count').textContent(),'0개 선택')
  await rows.filter({hasText:'추가자료_01'}).locator('input').check();await page.locator(mode==='web'?'#in-all':'#recommend-all').click();await page.locator('#queue select').selectOption('@search')
  await page.locator('#destination-search').fill('총괄장');await page.locator('#destination-search').press('Enter');assert.equal(await page.locator('#queue select option:checked').textContent(),'총괄장');await page.waitForFunction(()=>document.activeElement?.dataset.focusKey?.startsWith('queue-target:'));assert.match(await page.locator('#queue .balance-state').textContent(),/위치 지정됨/)
  await page.locator('#queue select').selectOption('@search');await page.locator('#destination-search').fill('없는 폴더');assert.match(await page.locator('.destination-results').textContent(),/일치하는 폴더가 없어요/);await page.keyboard.press('Escape')
  await page.locator('#queue .destination-field button').click()
  await page.locator('.destination-address span button').first().click()
  await page.locator('.explorer-folder').filter({hasText:'계약별공사자료'}).dblclick()
  await page.locator('.explorer-folder').filter({hasText:'강남케이블공사'}).dblclick()
  await page.locator('.destination-dialog').getByRole('button',{name:'상위 폴더',exact:true}).click()
  await page.locator('.explorer-folder').filter({hasText:'송도케이블공사'}).click()
  if(process.env.REVIEW_CAPTURE&&mode==='native')await page.locator('.destination-dialog').screenshot({path:process.env.REVIEW_CAPTURE})
  await page.getByRole('button',{name:'폴더 선택',exact:true}).click()
  assert.match(await page.locator('#queue select option:checked').textContent(),/송도케이블공사/)
  assert.equal(await page.locator('#approve').isEnabled(),true)
  for(const [width,height] of [[1400,900],[900,600],[400,900]]){
   if(await page.locator('#workspace-tools').isVisible())await page.locator('.tools-close').click();await page.setViewportSize({width,height});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   if(width>=900)assert.ok(await page.locator('#move-selected').evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight))
   if(process.env.MINFOLDER_CAPTURE_DIR){await mkdir(process.env.MINFOLDER_CAPTURE_DIR,{recursive:true});await page.screenshot({path:join(process.env.MINFOLDER_CAPTURE_DIR,`${mode}-workspace-${width}.png`),fullPage:width<900})}
  }
  assert.deepEqual(errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: 완료 안내에서 내역·되돌리기, 검토 목록 복귀`,async()=>{
 const page=await make(mode)
 try{
  const rows=page.locator(mode==='web'?'#inbox .entry':'#files .file-row');await rows.filter({hasText:'평택설비공사_견적서'}).getByRole('button',{name:'이동 대기에 추가',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('#approve').disabled);await page.locator('#approve').click();await page.locator('#move-confirmation button[value=approve]').click();await page.waitForFunction(()=>!document.querySelector('#completion').hidden);assert.match(await page.locator('#completion-message').textContent(),/완료 1건/)
  await page.locator('#completion-history').click();assert.equal(await page.locator('#history-view').isVisible(),true);assert.equal(await page.locator('#queue-view').isVisible(),false);assert.equal(await page.locator(mode==='web'?'#inbox':'#files').isVisible(),true)
  if(mode==='web')assert.match(await page.locator('#history').textContent(),/원본 유지/);else {await page.getByRole('button',{name:'원래 위치로 되돌리기',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#history').textContent.includes('되돌리기 완료'))}await page.locator('#tab-queue').click();assert.equal(await page.locator('#queue .review-empty-state').isVisible(),true);assert.equal(await page.locator('#approve').isVisible(),false)
 }finally{await page.close()}
})
test('실패 항목 다시 검토는 자동 이동 없이 재승인을 기다림',async()=>{
 const page=await make('native')
 try{
  await page.locator('#files .file-row').filter({hasText:'평택설비공사_견적서'}).getByRole('button',{name:'이동 대기에 추가',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('#approve').disabled)
  await page.evaluate(()=>demo.moveError='공유폴더 연결을 확인해 주세요.');await page.locator('#approve').click();await page.locator('#move-confirmation button[value=approve]').click();await page.locator('.queue-item.failed').waitFor();await page.locator('[data-review-filter=failed]').click();assert.match(await page.locator('.balance-details').textContent(),/공유폴더 연결/)
  await page.evaluate(()=>demo.moveError=null);await page.getByRole('button',{name:'다시 검토',exact:true}).click();assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),1);assert.equal(await page.locator('#approve').isEnabled(),true)
  await page.locator('#approve').click();await page.locator('#move-confirmation button[value=approve]').click();await page.waitForFunction(()=>document.querySelector('#completion-message').textContent.includes('완료 1건'));assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),2)
 }finally{await page.close()}
})
