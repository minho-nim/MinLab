import {test, before, after} from 'node:test'
import {requestNativeClose} from './fixtures/demo.mjs'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
let server,browser,url
before(async()=>{
  server=await createServer({configFile:fileURLToPath(new URL('../vite.config.js',import.meta.url)),root:fileURLToPath(new URL('..',import.meta.url)),server:{host:'127.0.0.1',port:0}})
  await server.listen();url=server.resolvedUrls.local[0]
  for(const name of ['balanced.css','explorer.css','map-workspace.css','theme.css'])assert.match((await fetch(url+name)).headers.get('content-type'),/^text\/css/)
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']})
})
after(async()=>{await browser?.close();await server?.close()})
async function pageWithBridge(){
  const page=await browser.newPage({viewport:{width:1320,height:950}})
  await page.addInitScript(()=>{
    localStorage.setItem('minfolder.file-work.map','open')
    localStorage.setItem('minfolder.browse-view.v2',JSON.stringify('map'))
    const dir=(id,name,path)=>({id,name,path,kind:'directory',size:0,modified:'0'})
    const file=(id,name,path)=>({id,name,path,kind:'file',size:2345,modified:'1'})
    const root=dir('root','업무자료','C:\\업무자료')
    const group=dir('group','계약별공사자료',root.path+'\\계약별공사자료')
    const project=dir('project','강남공사',group.path+'\\강남공사')
    const work=dir('work','작업자료',project.path+'\\작업자료')
    const destination=dir('destination','작업절차서',work.path+'\\작업절차서')
    const document=file('document','강남공사_작업절차서.docx',root.path+'\\강남공사_작업절차서.docx')
    const external=file('external','강남공사_작업절차서_외부.docx','C:\\Downloads\\강남공사_작업절차서_외부.docx')
    const lists={root:[group,document],group:[project],project:[work],work:[destination],destination:[]}
    const callbacks={},events={};let next=0
    window.testBridge={history:[],calls:[],accept:true,failMove:false,partialRoot:false,newVersion:false,pauseMove:false,lists,events,emit:(event,payload)=>callbacks[events[event]]({event,payload})}
    window.isTauri=true
    window.__TAURI_INTERNALS__={metadata:{currentWindow:{label:'main'}},transformCallback:fn=>{callbacks[++next]=fn;return next},unregisterCallback:()=>{},invoke:async(cmd,args)=>{
      window.testBridge.calls.push({cmd,args})
      if(cmd==='complete_startup')return
    if(cmd==='plugin:app|version')return '0.1.0'
      if(cmd==='plugin:window|is_maximized')return false
      if(cmd==='plugin:window|close')return window.testBridge.emit('tauri://close-requested',null)
      if(cmd==='plugin:window|destroy')return
      if(['plugin:window|set_title','plugin:window|set_decorations','plugin:window|minimize','plugin:window|toggle_maximize','plugin:window|close','plugin:process|restart','prepare_update'].includes(cmd))return
      if(cmd==='plugin:updater|check')return window.testBridge.newVersion?{rid:71,currentVersion:'0.1.0',version:'0.2.0'}:null
      if(cmd==='plugin:updater|download')return 42
      if(cmd==='plugin:updater|install')return
      if(cmd==='plugin:event|listen'){events[args.event]=args.handler;return args.handler}
      if(cmd==='plugin:dialog|open')return args.options.directory?root.path:[external.path]
      if(cmd==='plugin:dialog|message')return window.testBridge.accept?'Ok':'Cancel'
      if(cmd==='connect_root')return root
      if(cmd==='list_directory'){
        if(args.id==='root'&&window.testBridge.partialRoot){
          if(args.reset)return {entries:lists.root.filter(e=>e.kind==='file'),done:false,skipped:0}
          window.testBridge.partialRoot=false;return {entries:lists.root.filter(e=>e.kind==='directory'),done:true,skipped:0}
        }
        return {entries:lists[args.id]??[],done:true,skipped:0}
      }
      if(cmd==='import_files')return [external]
      if(cmd==='move_history')return window.testBridge.history
      if(cmd==='open_entry')return
      if(cmd==='move_file'){
        if(window.testBridge.pauseMove)await new Promise(resolve=>window.testBridge.finishMove=resolve)
        if(window.testBridge.failMove)throw '같은 이름의 파일이 있어요.'
        const source=args.sourceId==='external'?external:document
        lists.root=lists.root.filter(e=>e.id!==source.id)
        const target=Object.values(lists).flat().find(e=>e.id===args.targetId)
        const moved={...source,id:source.id+'-moved',path:target.path+'\\'+source.name}
        lists[args.targetId].push(moved)
        const result={id:'move-test',undoId:'move-test',sourcePath:source.path,destinationPath:moved.path,name:source.name,status:'이동 완료',time:Date.now(),canUndo:true}
        window.testBridge.history.unshift(result);return result
      }
      throw new Error('Unexpected command '+cmd)
    }}
  })
  await page.goto(url);await page.getByRole('button',{name:'폴더 연결',exact:true}).click()
  await page.locator('#files .file-label').waitFor()
  return page
}
async function waitForSuggestion(page){
  await page.getByRole('button',{name:'이동 대기에 추가',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('#queue select')?.value==='destination')
}
test('파일 열기는 기본 프로그램 요청으로 전달하고 이동은 승인 이후에만 수행',async()=>{
  const page=await pageWithBridge()
  await page.locator('.file-label').dblclick()
  assert.equal(await page.evaluate(()=>testBridge.calls.filter(c=>c.cmd==='open_entry').length),1)
  await waitForSuggestion(page)
  assert.equal(await page.evaluate(()=>testBridge.calls.filter(c=>c.cmd==='move_file').length),0)
  await page.getByRole('button',{name:'1개 파일 이동 검토',exact:true}).click()
  const paths=await page.locator('.move-confirmation-rows dd').allTextContents()
  const filename='강남공사_작업절차서.docx'
  assert.equal(paths[0],['C:','업무자료',filename].join(String.fromCharCode(92)))
  assert.equal(paths[1],['C:','업무자료','계약별공사자료','강남공사','작업자료','작업절차서',filename].join(String.fromCharCode(92)))
  assert.equal(await page.evaluate(()=>testBridge.calls.filter(c=>c.cmd==='move_file').length),0)
  await page.locator('#move-confirmation button[value=approve]').click()
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('이동 완료 1건'))
  assert.equal(await page.locator('#queue .queue-item').count(),0)
  assert.match(await page.locator('#history').textContent(),/강남공사_작업절차서/)
  await page.close()
})
test('승인 취소 및 이동 실패 시 파일을 대기 목록에 유지',async()=>{
  const page=await pageWithBridge();await waitForSuggestion(page)
  await page.locator('#approve').click();await page.locator('#move-confirmation button[value=cancel]').click();await page.waitForFunction(()=>!document.querySelector('#approve').disabled)
  assert.equal(await page.evaluate(()=>testBridge.calls.filter(c=>c.cmd==='move_file').length),0)
  await page.evaluate(()=>{testBridge.accept=true;testBridge.failMove=true})
  await page.locator('#approve').click();await page.locator('#move-confirmation button[value=approve]').click();await page.waitForFunction(()=>document.querySelector('.queue-item.failed'))
  assert.equal(await page.locator('#queue .queue-item').count(),1)
  assert.match(await page.locator('#queue').textContent(),/같은 이름/)
  assert.equal(await page.locator('#approve').isDisabled(),true)
  await page.close()
})
test('내부 드래그는 폴더 지정만 하고 파일 열기·이동을 실행하지 않음',async()=>{
  const page=await pageWithBridge()
  await page.evaluate(()=>testBridge.accept=false)
  const source=await page.locator('.file-label').boundingBox(),target=await page.locator('[data-folder="group"]').boundingBox()
  await page.mouse.move(source.x+15,source.y+12);await page.mouse.down();await page.mouse.move(target.x+25,target.y+12,{steps:12});await page.mouse.up()
  await page.locator('#move-confirmation[open]').waitFor()
  await page.locator('#move-confirmation button[value=cancel]').click()
  assert.match(await page.locator('#open-review').textContent(),/0건/)
  assert.equal(await page.evaluate(()=>testBridge.calls.filter(c=>['move_file','open_entry'].includes(c.cmd)).length),0)
  await page.close()
})
test('탐색기 드롭은 실제 경로를 받아 지정한 목적지로 분류',async()=>{
  const page=await pageWithBridge()
  await page.evaluate(()=>testBridge.accept=false)
  await page.locator('[data-folder="group"]').evaluate(node=>{const r=node.getBoundingClientRect();testBridge.emit('tauri://drag-drop',{paths:['C:\\Downloads\\강남공사_작업절차서_외부.docx'],position:{x:(r.x+10)*devicePixelRatio,y:(r.y+10)*devicePixelRatio}})})
  await page.locator('#move-confirmation[open]').waitFor()
  assert.match(await page.locator('#move-confirmation').textContent(),/외부/)
  await page.locator('#move-confirmation button[value=cancel]').click()
  assert.match(await page.locator('#open-review').textContent(),/0건/)
  assert.equal(await page.evaluate(()=>testBridge.calls.filter(c=>c.cmd==='move_file').length),0)
  await page.screenshot({path:join(tmpdir(),'minfolder-desktop-preview.png'),fullPage:true})
  await page.close()
})

test('일부 페이지만 새로 읽어도 기존 목적지를 유지하고 삭제가 확인되면 해제',async()=>{
  const page=await pageWithBridge();await waitForSuggestion(page)
  await page.locator('#queue select').selectOption('group')
  await page.locator('.tools-close').click()
  await page.evaluate(()=>testBridge.partialRoot=true)
  await page.locator('#refresh').click()
  await page.locator('#tree').getByRole('button',{name:'다음 항목 불러오기',exact:true}).waitFor()
  assert.equal(await page.locator('#queue select').inputValue(),'group')
  assert.equal(await page.locator('#approve').isEnabled(),true)
  await page.locator('#tree').getByRole('button',{name:'다음 항목 불러오기',exact:true}).click()
  await page.waitForFunction(()=>!document.querySelector('#tree').textContent.includes('다음 항목 불러오기'))
  assert.equal(await page.locator('#queue select').inputValue(),'group')
  await page.evaluate(()=>testBridge.lists.root=testBridge.lists.root.filter(e=>e.id!=='group'))
  await page.locator('#refresh').click()
  await page.waitForFunction(()=>document.querySelector('#queue select').value==='')
  assert.equal(await page.locator('#approve').isDisabled(),true)
  await page.close()
})

test('업데이트는 대기 분류와 진행 중인 이동을 보존하고 완료 후 명시적으로 설치',async()=>{
  const page=await pageWithBridge();await page.evaluate(()=>testBridge.newVersion=true)
  await page.locator('#window-version').click();await page.locator('#update-check').click()
  await page.waitForFunction(()=>document.querySelector('#update-status').textContent.includes('설치 준비 완료'))
  await page.locator('#close-info').click();await waitForSuggestion(page)
  await page.locator('#window-version').click();assert.equal(await page.locator('#update-install').isDisabled(),true)
  assert.match(await page.locator('#update-safety-hint').textContent(),/이동 대기 항목/)
  await page.locator('#close-info').click();await page.evaluate(()=>testBridge.pauseMove=true)
  await page.locator('#approve').click();await page.locator('#move-confirmation button[value=approve]').click();await page.waitForFunction(()=>typeof testBridge.finishMove==='function')
  await page.locator('#window-version').click();assert.equal(await page.locator('#update-install').isDisabled(),true)
  await page.evaluate(()=>testBridge.finishMove());await page.waitForFunction(()=>!document.querySelector('#update-install').disabled)
  assert.equal(await page.evaluate(()=>testBridge.calls.filter(c=>c.cmd==='plugin:updater|install').length),0)
  await page.locator('#update-install').click();await page.waitForFunction(()=>testBridge.calls.some(c=>c.cmd==='plugin:process|restart'))
  assert.deepEqual(await page.evaluate(()=>testBridge.calls.filter(c=>['prepare_update','plugin:updater|install','plugin:process|restart'].includes(c.cmd)).map(c=>c.cmd)),['prepare_update','plugin:updater|install','plugin:process|restart'])
  await page.close()
})
test('실제 창 닫기 이벤트는 빈 창 종료·대기 목록 취소·승인을 구분',async()=>{
  const empty=await pageWithBridge()
  await empty.locator('#window-version').click()
  await requestNativeClose(empty,'testBridge')
  await empty.waitForFunction(()=>testBridge.calls.some(c=>c.cmd==='plugin:window|destroy'))
  assert.equal(await empty.evaluate(()=>testBridge.calls.filter(c=>c.cmd==='plugin:window|destroy').length),1)
  await empty.close()
  const page=await pageWithBridge();await waitForSuggestion(page);await page.evaluate(()=>testBridge.accept=false)
  await requestNativeClose(page,'testBridge');await page.waitForFunction(()=>!document.querySelector('#approve').disabled)
  assert.equal(await page.evaluate(()=>testBridge.calls.filter(c=>c.cmd==='plugin:window|destroy').length),0)
  assert.equal(await page.locator('#queue select').count(),1)
  await page.evaluate(()=>testBridge.accept=true);await requestNativeClose(page,'testBridge')
  await page.waitForFunction(()=>testBridge.calls.some(c=>c.cmd==='plugin:window|destroy'))
  assert.equal(await page.evaluate(()=>testBridge.calls.filter(c=>c.cmd==='move_file').length),0)
  await page.close()
})

test('native caption stays stable while startup enables normal close handling',async()=>{
 const page=await pageWithBridge()
 try{
  await page.waitForFunction(()=>testBridge.calls.some(c=>c.cmd==='plugin:window|set_title'))
  const calls=await page.evaluate(()=>testBridge.calls)
  assert.ok(calls.findIndex(c=>c.cmd==='plugin:event|listen'&&c.args.event==='tauri://close-requested')<calls.findIndex(c=>c.cmd==='complete_startup'))
  assert.equal(calls.some(c=>['plugin:window|set_decorations','plugin:window|hide','plugin:window|show'].includes(c.cmd)),false)
  assert.equal(await page.locator('.titlebar-actions #settings-open').isVisible(),true)
  await requestNativeClose(page,'testBridge');await page.waitForFunction(()=>testBridge.calls.some(c=>c.cmd==='plugin:window|destroy'))
 }finally{await page.close()}
})
