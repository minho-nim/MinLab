import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {installDemo} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0];browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']})})
after(async()=>{await browser?.close();await server?.close()})
async function make(mode,context=browser,options={}){const page=await context.newPage({viewport:{width:1100,height:900}});await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}));await page.addInitScript(installDemo,{mode,view:'map',destinationFiles:true,persistWorkspace:true,...options});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'));await page.locator(mode==='native'?'#connect':'#workspace').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('3'),mode==='native'?'#file-count':'#in-count');return page}
async function deepFolder(page){await page.locator('.map-folder').getByRole('button',{name:'업무자료',exact:true}).click();for(const name of ['계약별공사자료','강남케이블공사','작업자료','작업절차서'])await page.locator('#destination-contents').getByRole('button',{name,exact:true}).click()}
for(const mode of ['native','web'])test(`${mode}: 재연결 후 원본·목적지·가지·지도 위치 복원, 파일 선택은 복원하지 않음`,async()=>{
 const page=await make(mode),count=mode==='native'?'#file-count':'#in-count'
 try{
  await deepFolder(page);await page.locator('#use-folder').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('2'),count)
  await page.locator('#select-all').check();await page.locator('.map-folder').getByRole('button',{name:'공무및회계',exact:true}).click()
  await page.locator('#zoom-in').click();await page.locator('#zoom-in').click();await page.locator('#tree').evaluate(n=>{n.scrollLeft=220})
  const camera=await page.locator('#tree').evaluate(n=>({left:n.scrollLeft,top:n.scrollTop}));assert.ok(camera.left>0)
  // Reconnection flushes the old root's preferences before resetting navigation.
  const reads=await page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='connect_root').length:demoFiles.reads)
  await page.locator(mode==='native'?'#connect':'#workspace').click();await page.waitForFunction(({mode,reads})=>(mode==='native'?demo.calls.filter(c=>c.cmd==='connect_root').length:demoFiles.reads)>reads,{mode,reads})
  await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('2'),count)
  await page.waitForFunction(()=>document.querySelector('#zoom-level').textContent==='120%')
  assert.match(await page.locator('#transfer-path').textContent(),/공무및회계/)
  assert.match(await page.locator('#selection-count').textContent(),/0개 선택/)
  assert.equal(await page.locator('#move-selected').isDisabled(),true)
  assert.equal(await page.locator('#tree').evaluate(n=>n.scrollLeft),camera.left)
  assert.equal(await page.locator('.map-folder').getByRole('button',{name:'작업절차서',exact:true}).count(),1)
  await page.reload();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('2'),count);await page.waitForFunction(()=>document.querySelector('#zoom-level').textContent==='120%');assert.equal(await page.locator('#tree').evaluate(n=>n.scrollLeft),camera.left)
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: 고정 폴더는 지도 위에 표시하고 재실행 후 읽지 않은 깊은 경로도 열기`,async()=>{
 const page=await make(mode),count=mode==='native'?'#file-count':'#in-count'
 try{
  await deepFolder(page);await page.locator(mode==='native'?'#pin-current':'#pin').click()
  const pin=page.locator('.workspace-shortcuts #pins button').filter({hasText:'작업절차서'});assert.equal(await pin.isVisible(),true);assert.equal(await page.locator('#settings').isVisible(),false)
  // Keep only pins to prove that shortcuts work independently of restored branches.
  await page.evaluate(()=>window.addEventListener('pagehide',()=>{for(const k of Object.keys(localStorage))if(k.startsWith('minfolder.navigation.'))localStorage.removeItem(k)}))
  await page.reload();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('3'),count)
  assert.equal(await pin.isVisible(),true)
  await pin.click();await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'))
  assert.equal(await page.locator(mode==='native'?'.map-folder.selected':'.map-folder.is-destination').getByRole('button',{name:'작업절차서',exact:true}).count(),1)
  assert.ok((await page.locator(count).textContent()).startsWith('3'),'바로가기는 원본을 변경하지 않음')
  const bounds=await page.locator(mode==='native'?'.map-folder.selected':'.map-folder.is-destination').evaluate(n=>{const a=n.getBoundingClientRect(),b=document.querySelector('#tree').getBoundingClientRect();return a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom});assert.equal(bounds,true,'바로가기의 폴더를 지도 안에 표시')
  if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),0)
  await page.locator('#pins').getByRole('button',{name:/작업절차서 고정 해제/}).click();assert.equal(await page.locator('#pins button').count(),0)
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: 이름이 같은 다른 기준 폴더에 고정·탐색 위치가 섞이지 않음`,async()=>{
 const context=await browser.newContext({viewport:{width:1100,height:900}})
 try{
  const a=await make(mode,context,{rootParent:'C:'});await deepFolder(a);await a.locator(mode==='native'?'#pin-current':'#pin').click();await a.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
  const b=await make(mode,context,{rootParent:'D:'});assert.equal(await b.locator('#pins button').count(),0);assert.equal(await b.locator('#zoom-level').textContent(),'100%');assert.equal(await b.locator('#transfer-path').textContent().then(t=>t.includes('작업절차서')),false)
 }finally{await context.close()}
})

for(const mode of ['native','web'])test(`${mode}: restore reads the saved route before unrelated initial branches`,async()=>{
 const page=await make(mode)
 try{
  await page.locator('#map-collapse').click()
  await page.locator('.map-folder').getByRole('button',{name:'공무및회계',exact:true}).click()
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
  await page.reload()
  await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('공무및회계'))
  assert.equal(await page.evaluate(()=>demoFiles.readLog.includes('계약별공사자료')),false)
  assert.ok(await page.evaluate(()=>demoFiles.readLog.includes('공무및회계')))
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: four explorer folders and active pane survive restart`,async()=>{
 const page=await make(mode,browser,{retainView:true})
 try{
  await page.locator('#view-columns').click()
  await setPaneCount(page,'4')
  const panes=page.locator('.explorer-pane')
  for(const [index,folder] of ['총괄장','계약별공사자료','공무및회계'].entries()){
   await panes.nth(index).locator('.column-folder').filter({hasText:folder}).click()
  }
  await panes.nth(1).getByRole('searchbox').focus()
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
  await page.reload()
  await page.waitForFunction(()=>[...document.querySelectorAll('.explorer-pane [aria-current]')].map(n=>n.textContent).join('/')==='총괄장/계약별공사자료/공무및회계/업무자료')
  assert.equal(await panes.nth(1).evaluate(n=>n.classList.contains('active')),true)
 }finally{await page.close()}
})

async function setPaneCount(page,value){
 const count=page.getByLabel('탐색 패널 수')
 if(!await count.isVisible())await page.getByRole('button',{name:'다중 모드',exact:true}).click()
 await count.selectOption(value)
}

test('web: only the known root inherits old history and exclusions',async()=>{
 const context=await browser.newContext()
 try{
  const first=await make('web',context,{rootParent:'C:'})
  await first.evaluate(()=>localStorage.setItem('minfolder.pages.v1:업무자료',JSON.stringify({
   history:[{name:'original',path:[]}],skip:['old-folder']
  })))
  await first.reload()
  await first.waitForFunction(()=>document.querySelector('#exclusions').value==='old-folder')
  const second=await make('web',context,{rootParent:'D:'})
  assert.equal(await second.locator('#exclusions').inputValue(),'')
  await second.locator('#exclusions').evaluate(input=>{input.value='second-folder';document.querySelector('#save-exclusions').click()})
  const states=await second.evaluate(()=>Object.entries(localStorage).filter(([key])=>key.startsWith('minfolder.pages.v2:')).map(([,value])=>JSON.parse(value)))
  assert.equal(states.find(state=>state.skip.includes('old-folder')).history[0].name,'original')
  assert.deepEqual(states.find(state=>state.skip.includes('second-folder')).history,[])
 }finally{await context.close()}
})
