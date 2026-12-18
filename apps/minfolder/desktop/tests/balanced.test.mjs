import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {installDemo} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{
  server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0]
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']})
})
after(async()=>{await browser?.close();await server?.close()})
async function make(mode){
  const page=await browser.newPage({viewport:{width:1400,height:900}})
  await page.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}))
  await page.addInitScript(installDemo,{mode,view:'columns',manyFiles:true})
  await page.goto(url+(mode==='web'?'index.html':'desktop/index.html'))
  await page.locator(mode==='web'?'#workspace':'#connect').click()
  await page.waitForFunction(selector=>document.querySelector(selector).textContent==='48'+(selector==='#file-count'?'개':''),mode==='web'?'#in-count':'#file-count')
  return page
}
for(const mode of ['web','native'])test(`${mode}: 승인 상태·대상 변경·영역 조절·배치 복원`,async()=>{
  const page=await make(mode),errors=[];page.on('pageerror',e=>errors.push(e.message))
  try{
    await page.locator('.column-folder').filter({hasText:'계약별공사자료'}).click()
    const count=mode==='web'?'#in-count':'#file-count'
    assert.equal(await page.locator(count).textContent(),mode==='web'?'48':'48개','목적지 탐색은 원본 파일 목록을 바꾸지 않음')
    await page.locator('#use-folder').click();await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('0'),count)
    await page.locator('.folder-crumbs').getByRole('button',{name:'업무자료',exact:true}).click();await page.locator('#use-folder').click()
    await page.waitForFunction(id=>document.querySelector(id).textContent.startsWith('48'),count)
    const rows=mode==='web'?'#inbox .entry':'#files .file-row'
    for(const name of ['강남케이블공사_작업절차서','송도케이블공사_위험성평가','평택설비공사_견적서','추가자료_01']){await page.locator(rows).filter({hasText:name}).getByRole('button',{name:'이동 대기에 추가',exact:true}).click();await page.locator('.tools-close').click()}
    await page.locator('#open-review').click()
    await page.waitForFunction(()=>document.querySelector('[data-review-filter=ready]')?.textContent.endsWith('3'))
    assert.match(await page.locator('[data-review-filter=need]').textContent(),/1$/)
    await page.locator('[data-review-filter=need]').click();assert.equal(await page.locator('#queue .balance-row').count(),1)
    assert.match(await page.locator('#summary').textContent(),/숨겨진 선택 3건/)
    assert.equal(await page.locator('#queue input[type=checkbox]').isDisabled(),true)
    const value=await page.locator('#queue select option').nth(2).getAttribute('value');await page.locator('#queue select').selectOption(value)
    assert.match(await page.locator('[data-review-filter=ready]').textContent(),/4$/)
    assert.match(await page.locator('#approve').textContent(),mode==='web'?/4개 파일 복사 검토/:/4개 파일 이동 검토/)
    assert.equal(await page.locator('#review-filters').isVisible(),false);assert.equal(await page.locator('#queue .balance-row').count(),4)
    await page.locator('.balance-detail-button').first().click();assert.match(await page.locator('.balance-details').textContent(),/원본/)
    await page.locator('.balance-detail-button').first().click()
    await page.locator('#queue input[type=checkbox]').first().uncheck();assert.match(await page.locator('#approve').textContent(),mode==='web'?/3개 파일 복사 검토/:/3개 파일 이동 검토/)
    await page.locator('.tools-close').click();await page.waitForFunction(()=>document.activeElement.id==='open-review')
    const workspace=page.locator(mode==='web'?'.board':'main'),panes=page.locator(mode==='web'?'.right':'.work-panels')
    const before=await workspace.evaluate(n=>n.style.getPropertyValue('--explorer-height'))
    console.log(mode,'resize geometry',await workspace.evaluate(n=>({height:n.clientHeight,style:n.style.getPropertyValue('--explorer-height'),viewport:innerHeight})),await page.locator('#resize-explorer').getAttribute('aria-valuemax'))
    const direction=parseFloat(before)>Number(await page.locator('#resize-explorer').getAttribute('aria-valuemin'))+12?'ArrowUp':'ArrowDown'
    await page.locator('#resize-explorer').focus();assert.equal(await page.evaluate(()=>document.activeElement.id),'resize-explorer');await page.keyboard.press(direction);await page.waitForFunction(({mode,previous})=>document.querySelector(mode==='web'?'.board':'main').style.getPropertyValue('--explorer-height')!==previous,{mode,previous:before});assert.notEqual(await workspace.evaluate(n=>n.style.getPropertyValue('--explorer-height')),before)
    const x=await page.locator('#resize-source').boundingBox();await page.mouse.move(x.x+x.width/2,x.y+20);await page.mouse.down();await page.mouse.move(x.x+60,x.y+20,{steps:6});await page.mouse.up()
    const width=await panes.evaluate(n=>n.style.getPropertyValue('--source-width'));assert.notEqual(width,'38%')
    assert.equal(await page.locator('#queue .balance-row').count(),4)
    if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),0)
    const output=process.env.MINFOLDER_CAPTURE_DIR||join(tmpdir(),'minfolder-ui');await mkdir(output,{recursive:true})
    for(const [w,h]of [[1400,900],[900,600],[400,900]]){
      await page.setViewportSize({width:w,height:h})
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if(w>=900){assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight&&document.body.scrollHeight<=innerHeight&&scrollY===0));assert.ok(await page.locator('#move-selected').evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight))}
      await page.screenshot({path:join(output,`10-${mode}-balanced-${w}.png`),fullPage:w<900})
    }
    await page.setViewportSize({width:1400,height:900});const height=await workspace.evaluate(n=>n.style.getPropertyValue('--explorer-height'))
    await page.reload();await page.waitForFunction(()=>!!document.querySelector('#resize-source').getAttribute('aria-valuenow'))
    assert.equal(await workspace.evaluate(n=>n.style.getPropertyValue('--explorer-height')),height)
    assert.equal(await panes.evaluate(n=>n.style.getPropertyValue('--source-width')),width)
    assert.deepEqual(errors,[])
  }finally{await page.close()}
})
test('웹 복사에서 기준 폴더 선택과 빈 위치를 혼동하지 않음',async()=>{
  const page=await make('web')
  try{
    await page.locator('#files').setInputFiles({name:'분류미정.txt',mimeType:'text/plain',buffer:Buffer.from('example')})
    const select=page.locator('#queue select');await select.waitFor()
    assert.equal(await select.inputValue(),'');assert.equal(await page.locator('#approve').isDisabled(),true)
    await select.selectOption({label:'업무자료'});assert.equal(await select.inputValue(),'folder:[]')
    assert.match(await page.locator('#approve').textContent(),/1개 파일 복사 검토/)
    await page.locator('.balance-detail-button').click();assert.match(await page.locator('.balance-details').textContent(),/원본 유지/)
    await select.selectOption('');assert.equal(await page.locator('#approve').isDisabled(),true)
    assert.equal(await page.locator('#queue input[type=checkbox]').isDisabled(),true)
  }finally{await page.close()}
})

test('native: 최소 창의 좁은 목적지 패널에서 경로를 직접 복사한다',async()=>{
  const page=await make('native')
  try{
    await page.setViewportSize({width:900,height:600})
    await page.locator('#files input[type=checkbox]').first().check()
    await page.locator('#resize-source').focus()
    for(let step=0;step<6;step++)await page.keyboard.press('ArrowRight')
    const panel=page.locator('#transfer-panel')
    const copy=panel.getByRole('button',{name:'경로 복사'})
    const bounds=await panel.boundingBox(),button=await copy.boundingBox()
    assert.ok(button.x>=bounds.x&&button.x+button.width<=bounds.x+bounds.width)
    await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw new DOMException('Denied','NotAllowedError')}})
    await copy.click()
    const input=panel.getByRole('textbox',{name:'복사할 전체 경로'})
    const path=await panel.locator('#transfer-full-path').textContent()
    assert.ok(path.length>0)
    assert.deepEqual(await input.evaluate(n=>[n===document.activeElement,n.value.slice(n.selectionStart,n.selectionEnd)]),[true,path])
    await page.keyboard.press('Control+c')
    const search=page.locator('.source-toolbar input').first()
    await search.focus()
    await page.keyboard.press('Control+v')
    assert.equal(await search.inputValue(),path)
  }finally{await page.close()}
})

test('native: 작은 창에서 선택한 파일 전체와 추천 근거를 확인한다',async()=>{
  const page=await make('native')
  try{
    await page.setViewportSize({width:900,height:600})
    await page.locator('#resize-source').focus()
    for(let i=0;i<6;i++)await page.keyboard.press('ArrowRight')
    const checks=page.locator('#files input[type=checkbox]')
    await checks.first().check()
    const evidence=page.locator('#recommendation-evidence')
    await evidence.waitFor()
    assert.ok(await evidence.evaluate(n=>n.getBoundingClientRect().bottom<=n.parentElement.getBoundingClientRect().bottom+1))
    for(let i=1;i<4;i++)await checks.nth(i).check()
    const visible=page.locator('#transfer-selected-files li:visible')
    assert.equal(await visible.count(),1)
    const toggle=page.getByRole('button',{name:'외 3개 ▾'})
    await toggle.focus()
    await page.keyboard.press('Enter')
    assert.equal(await visible.count(),4)
    const selectedNames=await page.locator('#files .file-row.selected .file-label > div:first-child').allTextContents()
    assert.deepEqual(await visible.allTextContents(),selectedNames)
    await page.getByRole('button',{name:'접기',exact:true}).filter({visible:true}).and(page.locator('.transfer-files-toggle')).click()
    assert.equal(await visible.count(),1)
  }finally{await page.close()}
})

test('native: 선택 변경과 외부 드롭은 현재 파일 전체의 공통 추천만 표시한다',async()=>{
  const page=await make('native')
  try{
    const checks=page.locator('#files input[type=checkbox]')
    const use=page.getByRole('button',{name:'추천 위치 사용',exact:true})
    await checks.first().check()
    await use.waitFor()
    await checks.nth(1).check()
    await page.waitForFunction(()=>document.querySelector('#recommendation-evidence').textContent.includes('모든 파일에 일치하는 추천 위치가 없어요'))
    assert.equal(await use.isVisible(),false)
    assert.equal(await page.getByRole('button',{name:'공통 목적지 선택'}).isVisible(),true)

    const paths=await page.evaluate(()=>{
      const first=demo.entries.find(e=>e.name.startsWith('강남케이블공사_작업절차서')).path
      const second=demoFiles.addRootFile('강남케이블공사_작업절차서_후속.docx').path
      return [first,second,first.replace(/[^\\]+$/, '~$임시.xlsx')]
    })
    const drop=paths=>page.locator('#transfer-title').evaluate((node,paths)=>{
      const r=node.getBoundingClientRect()
      demo.callbacks[demo.events['tauri://drag-drop']]({payload:{paths,position:{x:(r.x+3)*devicePixelRatio,y:(r.y+3)*devicePixelRatio}}})
    },paths)
    await drop(paths)
    await use.waitFor()
    assert.match(await page.locator('#recommendation-evidence').textContent(),/공통 추천/)
    assert.match(await page.locator('#status').textContent(),/1개 제외/)
    assert.deepEqual(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='import_files').at(-1).args.paths),paths.slice(0,2))
    await use.click()
    await page.locator('#move-selected').click()
    const confirmation=page.locator('#move-confirmation[open]')
    assert.match(await confirmation.textContent(),/2개 파일 이동/)
    assert.doesNotMatch(await confirmation.textContent(),/임시.xlsx/)
    await confirmation.locator('button[value=cancel]').click()
    await page.waitForFunction(()=>!document.querySelector('#move-confirmation').open && !document.querySelector('#move-selected').disabled)
    await drop(paths.slice(2))
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('이동할 파일이 없어요'))
    assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='import_files').length),1)
  }finally{await page.close()}
})
