import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {installDemo} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{
  server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}})
  await server.listen();url=server.resolvedUrls.local[0]
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']})
})
after(async()=>{await browser?.close();await server?.close()})
for(const mode of ['web','native'])test(`${mode}: 열 탐색·초성 검색·경로 복귀·지도 전환`,async()=>{
  const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[]
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  try{
    // The published web is static and intentionally forbids connections. Suppress
    // only Vite's development websocket client, preserving the production CSP.
    await page.route('**/@vite/client',route=>route.fulfill({contentType:'application/javascript',body:''}))
    await page.addInitScript(installDemo,{mode,longName:true})
    await page.goto(url+(mode==='web'?'index.html':'desktop/index.html'))
    await page.locator(mode==='web'?'#workspace':'#connect').click()
    await page.locator(mode==='web'?'.map-name':'.folder-name').filter({hasText:'계약별공사자료'}).waitFor()
    await page.locator('#view-columns').click()
    await page.locator('.column-folder').filter({hasText:'계약별공사자료'}).click()
    await page.locator('.column-folder').filter({hasText:'강남케이블공사'}).click()
    await page.locator('.column-folder').filter({hasText:'작업자료'}).waitFor()
    assert.equal(await page.locator('.folder-column').count(),3)
    assert.equal(await page.locator('.folder-crumbs [aria-current]').textContent(),'강남케이블공사')
    const nav=page.locator('.explorer-nav-actions')
    await nav.getByRole('button',{name:'뒤로',exact:true}).click()
    assert.equal(await page.locator('.folder-crumbs [aria-current]').textContent(),'계약별공사자료')
    await nav.getByRole('button',{name:'앞으로',exact:true}).click()
    assert.equal(await page.locator('.folder-crumbs [aria-current]').textContent(),'강남케이블공사')
    if(mode==='native'){
      assert.deepEqual(await page.locator('.explorer-file-header button').allTextContents(),['이름','수정한 날짜','유형','크기'])
      await page.getByRole('button',{name:'유형 정렬',exact:true}).click()
      await nav.getByRole('button',{name:'새로 고침',exact:true}).click()
    }
    const tabStrip=page.getByRole('navigation',{name:'폴더 탭'})
    assert.equal(await tabStrip.locator('.explorer-tab-list').isVisible(),false)
    await tabStrip.getByRole('button',{name:'탭 1개'}).click()
    await tabStrip.getByRole('button',{name:'현재 폴더를 새 탭에서 열기'}).click()
    await page.locator('.column-folder').filter({hasText:'작업자료'}).click()
    await tabStrip.getByRole('button',{name:'강남케이블공사',exact:true}).click()
    assert.equal(await page.locator('.folder-crumbs [aria-current]').textContent(),'강남케이블공사')
    await tabStrip.getByRole('button',{name:'작업자료 탭 닫기'}).click()
    assert.equal(await tabStrip.getByRole('button',{name:'작업자료',exact:true}).count(),0)
    const reads=mode==='native'?await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='list_directory').length):0
    await page.locator('#search').fill('ㅈㅇㅈㅊㅅ docx')
    await page.locator('.folder-result').filter({hasText:'작업절차서'}).waitFor()
    assert.equal(await page.locator('.folder-result').count(),1)
    if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='list_directory').length),reads,'검색은 새 디스크 읽기를 하지 않음')
    await page.locator('.folder-result').click()
    assert.equal(await page.locator('#search').inputValue(),'')
    assert.equal(await page.locator('.folder-crumbs [aria-current]').textContent(),'업무자료')
    await page.locator('#search').fill('전혀없는이름')
    assert.equal(await page.locator('.folder-result').count(),0)
    assert.match(await page.locator('.folder-search-results').textContent(),/검색 결과가 없어요/)
    await page.locator('#search').fill('')
    const folders=page.locator('.column-folder');await folders.first().focus();await page.keyboard.press('ArrowDown')
    assert.equal(await folders.nth(1).evaluate(n=>n===document.activeElement),true)
    const output=process.env.MINFOLDER_CAPTURE_DIR||join(tmpdir(),'minfolder-ui');await mkdir(output,{recursive:true})
    await page.locator('.column-folder').filter({hasText:'계약별공사자료'}).click()
    await page.locator('.column-folder').filter({hasText:'강남케이블공사'}).click()
    await page.screenshot({path:join(output,`08-${mode}-columns-1366.png`),fullPage:true})
    await page.locator('#view-map').click();assert.equal(await page.locator('#tree').isVisible(),true)
    await page.locator('#search').fill('ㄱㄴ');assert.match(await page.locator('#tree').textContent(),/강남케이블공사/)
    await page.locator('#search').fill('');await page.locator('#view-columns').click()
    assert.equal(await page.locator('.folder-crumbs [aria-current]').textContent(),'강남케이블공사')
    for(const width of [900,400]){
      await page.setViewportSize({width,height:width===900?600:850})
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}px 가로 넘침 없음`)
      if(width===900){
        assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight),'전체 세로 스크롤 없음')
        assert.ok(await page.locator('#move-selected').evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight),'승인 버튼이 창 안에 있음')
      }
      await page.screenshot({path:join(output,`08-${mode}-columns-${width}.png`),fullPage:true})
    }
    assert.deepEqual(errors,[])
  }finally{await page.close()}
})
test('열 탐색에서 권한 오류와 다시 읽기 표시',async()=>{
  const page=await browser.newPage()
  try{
    await page.addInitScript(installDemo,{mode:'native',error:true});await page.goto(url+'desktop/index.html');await page.locator('#connect').click()
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('기준 폴더를 읽지 못했어요'))
    await page.locator('#view-columns').click();assert.match(await page.locator('#folder-explorer').textContent(),/접근 권한/)
    assert.equal(await page.locator('#folder-explorer').getByRole('button',{name:'다시 읽기',exact:true}).count(),1)
    assert.equal(await page.locator('#destination-contents').getByRole('button',{name:'다시 읽기',exact:true}).count(),1)
  }finally{await page.close()}
})
test('열에 드래그한 파일은 승인 취소 후 대기에 남지 않고 목적지 선택을 유지',async()=>{
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  try{
    await page.addInitScript(installDemo,{mode:'native'});await page.goto(url+'desktop/index.html');await page.locator('#connect').click()
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('폴더 연결 완료'))
    await page.locator('#view-columns').click()
    const source=await page.locator('#files .file-label').first().boundingBox(),target=await page.locator('.column-folder').filter({hasText:'계약별공사자료'}).boundingBox()
    await page.mouse.move(source.x+40,source.y+12);await page.mouse.down();await page.mouse.move(target.x+40,target.y+12,{steps:8});await page.mouse.up()
    await page.locator('#move-confirmation[open]').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('#move-confirmation').waitFor({state:'hidden'})
    assert.equal(await page.locator('#queue select').count(),0)
    const destination=await page.locator('#transfer-path').textContent();assert.match(destination,/계약별공사자료/)
    await page.locator('#view-map').click();await page.locator('#view-columns').click()
    assert.equal(await page.locator('#transfer-path').textContent(),destination)
    assert.equal(await page.locator('#queue select').count(),0)
    assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),0)
  }finally{await page.close()}
})

test('탐색 열은 하위 폴더에서 좁아지고 트리 경계는 드래그로 조절된다',async()=>{
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  try{
    await page.addInitScript(installDemo,{mode:'native'})
    await page.goto(url+'desktop/index.html');await page.locator('#connect').click()
    await page.locator('#view-columns').click()
    const first=page.locator('.folder-column').first()
    const initial=(await first.boundingBox()).width
    await page.locator('.column-folder').filter({hasText:'계약별공사자료'}).click()
    const parent=(await first.boundingBox()).width
    assert.ok(parent<initial && parent<(await page.locator('.folder-column').last().boundingBox()).width)
    await page.locator('.column-folder').filter({hasText:'강남케이블공사'}).click()
    const grips=page.locator('.folder-column-divider')
    assert.equal(await grips.count(),2)
    for(const i of [0,1]){
      const column=page.locator('.folder-column').nth(i),before=(await column.boundingBox()).width
      const grip=await grips.nth(i).boundingBox()
      const x=grip.x+grip.width/2,y=grip.y+24
      await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+64,y);await page.mouse.up()
      assert.ok(Math.abs((await column.boundingBox()).width-before-64)<2)
      await grips.nth(i).press('ArrowLeft')
      assert.ok(Math.abs((await column.boundingBox()).width-before-52)<2)
    }
    await page.locator('.explorer-nav-actions').getByRole('button',{name:'상위 폴더'}).click()
    await page.locator('.explorer-nav-actions').getByRole('button',{name:'상위 폴더'}).click()
    assert.equal((await first.boundingBox()).width,initial)
    await page.getByRole('button',{name:'다중 모드',exact:true}).click()
    const tree=page.getByRole('navigation',{name:'폴더 트리'})
    const before=await tree.boundingBox()
    const box=await page.getByRole('separator',{name:'폴더 트리 너비 조절'}).boundingBox()
    assert.ok(Math.abs(box.x-before.x-before.width)<2)
    const x=box.x+box.width/2,y=box.y+box.height/2
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+80,y);await page.mouse.up()
    assert.ok(Math.abs((await tree.boundingBox()).width-before.width-80)<2)
  }finally{await page.close()}
})

test('일반 모드 탭을 다중 창으로 펼치고 탐색한 위치를 다시 탭으로 모은다',async()=>{
 const page=await browser.newPage({viewport:{width:1366,height:768}})
 try{
  await page.addInitScript(installDemo,{mode:'native'})
  await page.goto(url+'desktop/index.html');await page.locator('#connect').click()
  await page.locator('#view-columns').click()
  const mode=page.getByRole('button',{name:'다중 모드',exact:true})
  const add=page.getByRole('button',{name:'현재 폴더를 새 탭에서 열기'})
  await page.getByRole('button',{name:'탭 1개',exact:true}).click()
  await add.click()
  await page.locator('.column-folder').filter({hasText:'총괄장'}).click()
  await mode.click()
  const panes=page.locator('.explorer-pane:visible')
  assert.equal(await panes.count(),2)
  assert.equal(await panes.nth(1).locator('[aria-current=location]').textContent(),'총괄장')
  await panes.first().locator('.column-folder').filter({hasText:'계약별공사자료'}).click()
  await mode.click()
  assert.equal(await panes.count(),1)
  assert.deepEqual(await page.locator('.explorer-tab-list button[aria-pressed]').allTextContents(),['계약별공사자료','총괄장'])
  await page.getByRole('button',{name:'탭 2개',exact:true}).click()
  for(let i=0;i<3;i++)await add.click()
  await mode.click()
  assert.equal(await panes.count(),4)
  assert.equal(await panes.last().locator('.explorer-tab-list button[aria-pressed]').count(),2)
  await page.getByLabel('탐색 패널 수').selectOption('2')
  assert.equal(await panes.count(),2)
  assert.equal(await page.locator('.explorer-tab-list button[aria-pressed]').count(),5)
  await mode.click()
  assert.equal(await page.locator('.explorer-tab-list button[aria-pressed]').count(),5)
 }finally{await page.close()}
})
