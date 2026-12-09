import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {installDemo,useBrowsedDestination} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0];browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']})})
after(async()=>{await browser?.close();await server?.close()})
async function make(mode,options={}){const page=await browser.newPage({viewport:{width:1600,height:1000}});await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.addInitScript(installDemo,{mode,view:'map',...options});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'));await page.locator(mode==='native'?'#connect':'#workspace').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('3'),mode==='native'?'#file-count':'#in-count');return page}
async function expand(page,mode){
 const project=page.locator('.map-folder').filter({has:page.getByRole('button',{name:'강남케이블공사',exact:true})}).locator('..')
 for(const name of ['강남케이블공사','작업자료']){const scope=name==='강남케이블공사'?page:project;await scope.locator('.map-folder').getByRole('button',{name,exact:true}).waitFor();if(mode==='native'){const toggle=scope.getByRole('button',{name:name+' 펼치기',exact:true});if(await toggle.count())await toggle.click()}else{const toggle=scope.locator('.map-folder').filter({has:page.getByRole('button',{name,exact:true})}).getByRole('button',{name:'하위 항목 펼치기',exact:true});if(await toggle.count())await toggle.click()}}
 await project.locator('.map-folder').getByRole('button',{name:'작업절차서',exact:true}).waitFor()
}
for(const mode of ['native','web'])test(`${mode}: 가로 지도 중심 선택·이동 취소·재승인·내역·복원`,async()=>{
 const page=await make(mode),errors=[];page.on('pageerror',e=>errors.push(e.message));const count=mode==='native'?'#file-count':'#in-count'
 try{
  await expand(page,mode);await page.locator('#select-all').check();await page.locator('.map-folder').getByRole('button',{name:'작업절차서',exact:true}).click();await useBrowsedDestination(page,mode);assert.match(await page.locator('#move-selected').textContent(),/3개 이동/);assert.equal(await page.locator('#workspace-tools').isVisible(),false)
  await page.locator('#move-selected').click();await page.locator('#move-confirmation button[value=cancel]').click();if(mode==='native')assert.match(await page.locator('#open-review').textContent(),/0건/);await page.waitForFunction(()=>!document.querySelector('#move-selected').disabled);assert.ok((await page.locator(count).textContent()).startsWith('3'))
  await page.locator('#move-selected').click();await page.locator('#move-confirmation button[value=approve]').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('0'),count);assert.match(await page.locator('#transfer-message').textContent(),/완료 3건/)
  await page.locator('#open-history').click();assert.equal(await page.locator('#history-view').isVisible(),true)
  if(mode==='web')page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'원래 위치로 되돌리기',exact:true}).first().click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('1'),count)
  await page.locator('.tools-close').click();assert.equal(await page.locator('#workspace-tools').isVisible(),false)
  assert.deepEqual(errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: 세 파일 드래그는 한 번 확인 후 선택한 목적지로 이동`,async()=>{
 const page=await make(mode);const count=mode==='native'?'#file-count':'#in-count'
 try{await expand(page,mode);await page.locator('#select-all').check();const target=page.locator('.map-folder').filter({has:page.getByRole('button',{name:'작업절차서',exact:true})})
  if(mode==='native'){
   await target.scrollIntoViewIfNeeded()
   const a=await page.locator('#files .file-label').first().boundingBox(),b=await target.boundingBox()
   await page.mouse.move(a.x+40,a.y+a.height/2);await page.mouse.down()
   await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:3})
   await target.locator('.folder-name').evaluate(el=>{
    const bounds=el.getBoundingClientRect()
    if(document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2)?.closest('[data-folder]')!==el.closest('[data-folder]'))throw new Error('Drop folder is clipped')
   })
   await page.mouse.up()
  }else{await page.locator('#inbox .entry').filter({has:page.locator('input[type=checkbox]')}).first().dragTo(target)}
  await page.locator('#move-confirmation button[value=approve]').click()
  await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('0'),count);assert.match(await page.locator('#transfer-message').textContent(),/완료 3건/)
  if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='open_entry').length),0)
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: 직접 이동은 추천 대기의 다른 파일을 함께 옮기지 않음`,async()=>{
 const page=await make(mode),count=mode==='native'?'#file-count':'#in-count',rows=page.locator(mode==='native'?'#files .file-row':'#inbox .entry')
 try{
  await rows.filter({hasText:'강남케이블공사_작업절차서'}).getByRole('button',{name:'이동 대기에 추가',exact:true}).click();await page.waitForFunction(()=>!!document.querySelector('#queue select')?.value);await page.locator('.tools-close').click()
  await rows.filter({hasText:'송도케이블공사_위험성평가'}).locator('input').check();await expand(page,mode);await page.locator('.map-folder').getByRole('button',{name:'작업절차서',exact:true}).click()
  await useBrowsedDestination(page,mode);await page.locator('#move-selected').click();await page.locator('#move-confirmation button[value=approve]').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('2'),count)
  assert.match(await page.locator('#queue').textContent(),/강남케이블공사_작업절차서/);assert.doesNotMatch(await page.locator('#queue').textContent(),/송도케이블공사_위험성평가/);assert.equal(await rows.filter({hasText:'강남케이블공사_작업절차서'}).count(),1)
  if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),1)
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: 폴더 내용 확인은 원본·선택을 유지하고 원본 변경은 명시적으로 수행`,async()=>{
 const page=await make(mode,{destinationFiles:true}),count=mode==='native'?'#file-count':'#in-count',rows=page.locator(mode==='native'?'#files .file-row':'#inbox .entry')
 try{
  await expand(page,mode)
  const folder=page.locator('.map-folder').getByRole('button',{name:'작업절차서',exact:true})
  await folder.click();await page.waitForFunction(()=>document.querySelector('#destination-contents').textContent.includes('2026년_업무지침_검토완료.pdf'))
  assert.ok((await page.locator(count).textContent()).startsWith('3'),'파일을 선택하지 않아도 지도 클릭은 원본을 바꾸지 않음')
  await rows.filter({hasText:'강남케이블공사_작업절차서'}).locator('input').check()
  await page.locator('.map-folder').getByRole('button',{name:'공무및회계',exact:true}).click()
  assert.equal(await rows.filter({hasText:'강남케이블공사_작업절차서'}).locator('input').isChecked(),true)
  await folder.click();assert.match(await page.locator('#destination-conflicts').textContent(),/같은 이름 1개/)
  assert.match(await page.locator('#move-selected').textContent(),/1개 이동/)
  if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),0)
  await page.locator('#use-folder').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('2'),count)
  assert.match(await page.locator('#selection-count').textContent(),/0개 선택/)
  assert.equal(await page.locator('#move-selected').isDisabled(),true)
  assert.equal(await page.locator('#destination-conflicts').isVisible(),false)
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: 선택·이동 후 지도 스크롤 위치와 선택한 가지 유지`,async()=>{
 const page=await make(mode),count=mode==='native'?'#file-count':'#in-count'
 try{
  await expand(page,mode);await page.setViewportSize({width:1100,height:900})
  await page.locator('#tree').evaluate(n=>n.scrollLeft=200)
  const before=await page.locator('#tree').evaluate(n=>n.scrollLeft);assert.ok(before>0)
  await page.locator('#select-all').check();assert.equal(await page.locator('#tree').evaluate(n=>n.scrollLeft),before)
  // Explicit navigation reveals the destination; subsequent file updates preserve that position.
  await page.locator('.map-folder').getByRole('button',{name:'작업절차서',exact:true}).evaluate(n=>n.click())
  await useBrowsedDestination(page,mode)
  const revealed=await page.locator('#tree').evaluate(n=>n.scrollLeft);assert.ok(revealed>=before)
  await page.locator('#move-selected').click();await page.locator('#move-confirmation button[value=approve]').click()
  await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('0'),count)
  assert.equal(await page.locator('#tree').evaluate(n=>n.scrollLeft),revealed)
  assert.equal(await page.locator(mode==='native'?'.map-folder.selected':'.map-folder.is-destination').getByRole('button',{name:'작업절차서',exact:true}).count(),1)
 }finally{await page.close()}
})
