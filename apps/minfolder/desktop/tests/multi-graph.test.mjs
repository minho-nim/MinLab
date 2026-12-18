import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {installDemo,useBrowsedDestination} from './fixtures/demo.mjs'
let server,browser,url
before(async()=>{server=await createServer({configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),server:{host:'127.0.0.1',port:0}});await server.listen();url=server.resolvedUrls.local[0];browser=await chromium.launch({headless:true,args:['--no-sandbox']})})
after(async()=>{await browser?.close();await server?.close()})
const file='강남케이블공사_작업절차서_1123.docx'
async function make(mode,reducedMotion='reduce'){const page=await browser.newPage({viewport:{width:1400,height:900},reducedMotion});page.setDefaultTimeout(8000);page.errors=[];page.on('pageerror',e=>page.errors.push(e.message));await page.route('**/@vite/client',r=>r.fulfill({contentType:'text/javascript',body:''}));await page.addInitScript(installDemo,{mode,view:'map',destinationFiles:true});await page.goto(url+(mode==='native'?'desktop/index.html':'index.html'));await page.locator(mode==='native'?'#connect':'#workspace').click();await page.waitForFunction(()=>document.querySelector('#map-stop').hidden&&document.querySelectorAll('#files [data-file-id],#inbox [data-file-id]').length===3);return page}
const reads=page=>page.evaluate(()=>window.demo?demo.calls.filter(c=>c.cmd==='list_directory').length:demoFiles.reads)
for(const mode of ['native','web']){
 test(`${mode}: four independent panes retain paths searches and maximize without duplicate reads`,async()=>{
 const page=await make(mode);try{
 await page.locator('#view-columns').click();const before=await reads(page);await setPaneCount(page,'4');assert.equal(await page.locator('.explorer-pane').count(),4);assert.equal(await reads(page),before)
 const panes=page.locator('.explorer-pane');await panes.nth(1).locator('.column-folder').filter({hasText:'총괄장'}).click();assert.equal(await panes.nth(1).locator('[aria-current=location]').textContent(),'총괄장');assert.equal(await panes.nth(0).locator('[aria-current=location]').textContent(),'업무자료')
 assert.equal(await panes.nth(0).locator('.folder-column').count(),1)
 assert.ok(await panes.nth(0).locator('.folder-column-list').evaluate(n=>n.clientHeight>=72),'A split pane leaves space for several rows')
 await panes.nth(0).getByRole('searchbox').focus()
 const logStart=await page.evaluate(()=>demoFiles.readLog.length)
 await page.locator('#refresh').click()
 await page.waitForFunction(start=>demoFiles.readLog.slice(start).includes('업무자료'),logStart)

 await panes.nth(0).getByRole('searchbox').fill('xlsx');assert.equal(await panes.nth(0).locator('.folder-result').count(),1);assert.equal(await panes.nth(1).locator('.folder-result').count(),0)
 await panes.nth(1).getByRole('button',{name:'패널 2 크게 보기',exact:true}).click();assert.equal(await page.locator('.explorer-pane:visible').count(),1);await panes.nth(1).getByRole('button',{name:'패널 2 분할 복원',exact:true}).click();assert.equal(await page.locator('.explorer-pane:visible').count(),4)
 await setPaneCount(page,'2');assert.equal(await page.locator('.explorer-pane').count(),2);assert.equal(await panes.nth(1).locator('[aria-current=location]').textContent(),'총괄장');assert.equal(await page.getByLabel('탐색 패널 수',{exact:true}).locator('option').count(),4);assert.deepEqual(page.errors,[])
 }finally{await page.close()}})
 test(`${mode}: shared folder tree navigates the active window and two-window layout can stack`,async()=>{
 const page=await make(mode)
 try{
  await page.locator('#view-columns').click()
  const modeButton=page.getByRole('button',{name:'다중 모드',exact:true})
  assert.equal(await page.getByLabel('탐색 패널 수').isVisible(),false)
  await modeButton.click()
  const tree=page.getByRole('navigation',{name:'폴더 트리'}),panes=page.locator('.explorer-pane')
  const count=page.getByLabel('탐색 패널 수')
  assert.equal(await panes.locator('.folder-column').count(),1)
  await tree.getByRole('button',{name:'계약별공사자료 펼치기',exact:true}).click()
  await tree.getByRole('button',{name:'강남케이블공사',exact:true}).waitFor()
  assert.equal(await panes.first().locator('[aria-current=location]').textContent(),'업무자료')
  await count.selectOption('2')
  const split=page.getByLabel('두 창 배치')
  const rects=()=>panes.evaluateAll(nodes=>nodes.map(n=>{const {x,y}=n.getBoundingClientRect();return {x,y}}))
  const [first,second]=await rects()
  assert.ok(first.y===second.y&&first.x<second.x)
  await panes.nth(1).getByRole('searchbox').focus()
  await tree.getByRole('button',{name:'총괄장',exact:true}).click()
  assert.equal(await panes.nth(0).locator('[aria-current=location]').textContent(),'업무자료')
  assert.equal(await panes.nth(1).locator('[aria-current=location]').textContent(),'총괄장')
  assert.equal(await tree.locator('[aria-current=location]').textContent(),'총괄장')
  await panes.first().locator('.explorer-pane-heading strong').dragTo(panes.nth(1),{targetPosition:{x:100,y:4}})
  const [top,bottom]=await rects()
  assert.ok(top.x===bottom.x&&top.y<bottom.y)
  assert.equal(await panes.nth(1).locator('[aria-current=location]').textContent(),'총괄장')
  const before=await page.locator('.explorer-pane-grid').evaluate(n=>n.clientHeight)
  await page.getByRole('button',{name:'탐색 영역 확대'}).click()
  assert.ok(await page.locator('.explorer-pane-grid').evaluate(n=>n.clientHeight)>before)
  await page.getByRole('button',{name:'작업 화면 복원'}).click()
  await count.selectOption('4')
  assert.equal(await split.isVisible(),false)
  assert.equal(await panes.filter({visible:true}).count(),4)
  await modeButton.click()
  assert.equal(await tree.isVisible(),false)
  await modeButton.click()
  assert.equal(await panes.filter({visible:true}).count(),4)
  assert.equal(await panes.nth(1).locator('[aria-current=location]').textContent(),'총괄장')
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}})
 test(`${mode}: cross-pane drag awaits approval; cancelling preserves the file`,async()=>{
 const page=await make(mode);try{
 await page.locator('#view-columns').click();await setPaneCount(page,'2');const panes=page.locator('.explorer-pane'),from=panes.nth(0).locator('.column-file').filter({hasText:file}),to=panes.nth(1).locator('.column-folder').filter({hasText:'총괄장'});
 if(mode==='native'){await from.scrollIntoViewIfNeeded();await to.scrollIntoViewIfNeeded();const a=await from.boundingBox(),b=await to.boundingBox();await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:12});await page.mouse.up();await page.locator('#move-confirmation[open]').waitFor();await page.locator('#move-confirmation button[value=cancel]').click()}else{await from.dragTo(to);await page.locator('#move-confirmation[open]').waitFor();await page.locator('#move-confirmation button[value=cancel]').click()}
 assert.equal(await page.locator('#files [data-file-id],#inbox [data-file-id]').count(),3);assert.match(await page.locator('#open-review').textContent(),/0건/);if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),0);assert.deepEqual(page.errors,[])
 }finally{await page.close()}})
 test(`${mode}: enlarged explorer keeps recommendation and dropped destination visible until approval`,async()=>{
 const page=await make(mode)
 try{
  await page.locator('#view-columns').click()
  await setPaneCount(page,'2')
  await page.getByRole('button',{name:'탐색 영역 확대'}).click()
  const panes=page.locator('.explorer-pane')
  const fileButton=panes.first().locator('.column-file').filter({hasText:file})
  await fileButton.click()
  const rail=page.locator('.explorer-move-slot #transfer-panel')
  await rail.waitFor()
  await rail.locator('#recommendation-evidence').getByText('파일명 규칙 추천',{exact:true}).waitFor()
  assert.match(await rail.locator('.transfer-file-names').textContent(),/작업절차서/)
  assert.match(await rail.locator('.transfer-origins').textContent(),/업무자료/)
  assert.equal(await rail.locator('.destination-name').textContent(),'작업절차서')
  const folder=panes.nth(1).locator('.column-folder').filter({hasText:'총괄장'})
  if(mode==='native'){
   const from=await fileButton.boundingBox(),to=await folder.boundingBox()
   await page.mouse.move(from.x+from.width/2,from.y+from.height/2)
   await page.mouse.down()
   await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:12})
   await page.mouse.up()
  }else await fileButton.dragTo(folder)
  await rail.getByText('목적지 지정됨',{exact:true}).waitFor()
  assert.match(await rail.locator('#recommendation-evidence').textContent(),/드래그로 목적지를 지정했어요/)
  assert.equal(await rail.locator('.destination-name').textContent(),'총괄장')
  assert.equal(await page.locator('#move-confirmation[open]').count(),0)
  assert.match(await page.locator('#open-review').textContent(),/0건/)
  await rail.locator('#move-selected').click()
  const approval=page.locator('#move-confirmation[open]')
  await approval.waitFor()
  assert.match(await approval.textContent(),/총괄장/)
  await approval.locator('button[value=cancel]').click()
  assert.equal(await fileButton.count(),1)
  assert.match(await page.locator('#open-review').textContent(),/0건/)
  assert.equal(await rail.locator('.destination-name').textContent(),'총괄장')
  await rail.locator('#move-selected').click()
  await approval.locator('button[value=approve]').click()
  await page.waitForFunction(()=>!document.querySelector('.explorer-pane .column-file[title="강남케이블공사_작업절차서_1123.docx"]'))
  await page.getByRole('button',{name:'작업 화면 복원'}).click()
  assert.equal(await page.locator('.explorer-move-slot #transfer-panel').count(),0)
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}})
 test(`${mode}: graph reads no files, explains relationships and selects a file for recommendation`,async()=>{
 const page=await make(mode);try{
 await page.locator('#view-graph').click();await page.locator('.relation-node[aria-label="작업절차서"]').waitFor();await page.getByRole('button',{name:'하위 폴더 더 읽기',exact:true}).waitFor();assert.ok(await page.locator('.relation-edge').count()>0);assert.ok(await page.locator('.relation-node').count()<=220)
 const priorElement=await page.locator('.relation-node').first().elementHandle()
 const position=await page.locator('#relation-graph').getByRole('button',{name:file,exact:true}).first().getAttribute('transform');await page.locator('#relation-graph').getByRole('button',{name:file,exact:true}).first().locator('.relation-dot').click();assert.ok(await page.locator('.relationship-neighbors li small').count()>0);await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'));assert.equal(await page.getByRole('checkbox',{name:file+' 선택',exact:true}).isChecked(),true);assert.match(await page.locator('.relationship-info').textContent(),/연결 이유/);assert.equal(await page.locator('#relation-graph').getByRole('button',{name:file,exact:true}).first().getAttribute('transform'),position)
 assert.ok(await priorElement.evaluate(node=>node.isConnected),'선택할 때 기존 그래프 점을 재사용')
 await page.getByLabel('선택 주변만 보기',{exact:true}).check();const local=await page.locator('.relation-node').count();await page.getByLabel('선택 주변만 보기',{exact:true}).uncheck();assert.ok(await page.locator('.relation-node').count()>=local)
 const old=await page.locator('#relation-graph svg').getAttribute('viewBox');await page.getByRole('button',{name:'관계 그래프 확대',exact:true}).click();assert.notEqual(await page.locator('#relation-graph svg').getAttribute('viewBox'),old);await page.getByRole('button',{name:'화면 맞춤',exact:true}).click();assert.equal(await page.locator('#relation-graph svg').getAttribute('viewBox'),old)
 assert.equal(await page.locator('.relationship-neighbors').isVisible(),true)
 await page.getByRole('button',{name:'그래프 선택 해제',exact:true}).click()
 await page.getByLabel('관계 연결 기준',{exact:true}).selectOption('3');assert.equal(await page.locator('.relationship-neighbors').isVisible(),false);assert.deepEqual(page.errors,[])
 }finally{await page.close()}})
 test(`${mode}: four-pane and graph fit 1400 and 400 px screens`,async()=>{
 const page=await make(mode);try{
 await page.evaluate(()=>{for(const project of ['강남케이블공사','송도케이블공사','평택설비공사','공무및회계'])for(const doc of ['견적서','계약서','회의록','위험성평가','작업절차서','정산'])demoFiles.addFolderFile(project,project+'_'+doc+'.xlsx')});await page.locator('#view-columns').click();await setPaneCount(page,'4');const panes=page.locator('.explorer-pane')
 for(let i=0;i<3;i++){await panes.nth(i).locator('.column-folder').filter({hasText:'계약별공사자료'}).click();await panes.nth(i).locator('.column-folder').filter({hasText:['강남케이블공사','송도케이블공사','평택설비공사'][i]}).click()}
 await panes.nth(3).locator('.column-folder').filter({hasText:'공무및회계'}).click()

 for(const view of ['columns','graph','tiles']){await page.locator('#view-'+view).click();for(const width of [1400,1920,400]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);if(width>=1400)assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight),false);if(view==='graph'&&width>=1400){await page.waitForFunction(()=>{const n=document.querySelector('.relation-group');return n&&Math.abs(parseFloat(getComputedStyle(n).fontSize)*n.getScreenCTM().a-12)<.5});}if(process.env.MINFOLDER_CAPTURE_DIR){await mkdir(process.env.MINFOLDER_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.MINFOLDER_CAPTURE_DIR+'/'+mode+'-'+view+'-'+width+'.png',fullPage:width<900})}}}assert.deepEqual(page.errors,[])
 }finally{await page.close()}})
}
for(const mode of ['native','web'])test(`${mode}: folder tiles show cached file counts, mark unread folders and preserve source on navigation`,async()=>{
 const page=await make(mode);try{
 const before=await reads(page);await page.locator('#view-tiles').click();assert.equal(await reads(page),before);assert.match(await page.locator('.folder-tile-info').textContent(),/읽은 파일 3개/);assert.match(await page.locator('.folder-tile-unread').first().textContent(),/아직 읽지 않음/)
 await page.locator('#folder-tiles').getByRole('button',{name:file,exact:true}).click();await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'));assert.equal(await page.getByRole('checkbox',{name:file+' 선택',exact:true}).isChecked(),true)
 await page.getByLabel('폴더 타일 배치').selectOption('treemap')
 assert.equal(await page.locator('.folder-treemap .folder-tile-card').count(),await page.locator('.folder-tile-board button').count())
 assert.ok(await page.locator('.folder-treemap .folder-tile-card').count()>0)
 const target=page.locator('.folder-tile-board').getByRole('button').filter({hasText:'계약별공사자료'});await target.first().click();assert.equal(await page.locator('.folder-tile-tools [aria-current]').textContent(),'계약별공사자료');assert.equal(await page.getByRole('checkbox',{name:file+' 선택',exact:true}).isChecked(),true)
 await page.getByRole('button',{name:'상위 폴더',exact:true}).click();assert.equal(await page.locator('.folder-tile-tools [aria-current]').textContent(),'업무자료');assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
test('native: explorer headers sort files before paging and resize aligned columns',async()=>{
 const page=await make('native')
 try{
  await page.locator('#view-columns').click()
  await page.getByRole('button',{name:'다중 모드',exact:true}).click()
  const pane=page.locator('.explorer-pane').first()
  const names=()=>pane.locator('.column-file').evaluateAll(rows=>rows.map(row=>row.title))
  await pane.getByRole('button',{name:'크기 정렬',exact:true}).click()
  assert.match((await names())[0],/견적서/)
  await pane.getByRole('button',{name:'크기 정렬 · 내림차순'}).click()
  assert.match((await names())[0],/위험성평가/)
  const grip=pane.getByRole('separator',{name:'이름 열 너비 조절'})
  const header=pane.locator('.explorer-heading-cell.explorer-file-date')
  const x=await header.evaluate(n=>n.getBoundingClientRect().left)
  const box=await grip.boundingBox()
  await page.mouse.move(box.x+3,box.y+5);await page.mouse.down();await page.mouse.move(box.x+23,box.y+5);await page.mouse.up()
  const resized=await header.evaluate(n=>n.getBoundingClientRect().left)
  assert.ok(resized-x>=19)
  assert.ok(Math.abs(resized-(await pane.locator('.column-file .explorer-file-date').first().boundingBox()).x)<3)
 }finally{await page.close()}
})
test('pane swap keeps each folder and search with its pane across layouts',async()=>{
 const page=await make('native')
 try{
  await page.locator('#view-columns').click();await setPaneCount(page,'3')
  const panes=page.locator('.explorer-pane')
  await panes.first().locator('.column-folder').filter({hasText:'총괄장'}).click()
  await panes.first().getByRole('searchbox').fill('xlsx')
  const id=await panes.first().getAttribute('data-pane')
  const target=await panes.nth(2).boundingBox()
  await panes.first().locator('.explorer-pane-heading strong').dragTo(panes.nth(2),{targetPosition:{x:target.width/2,y:target.height/2}})
  assert.equal(await panes.nth(2).getAttribute('data-pane'),id)
  assert.equal(await panes.nth(2).getByRole('searchbox').inputValue(),'xlsx')
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
test('web: asynchronous reads retain the dragged explorer file DOM until approval',async()=>{
 const page=await make('web');try{
 await page.locator('#view-columns').click();await setPaneCount(page,'2');const panes=page.locator('.explorer-pane');await panes.nth(1).locator('.column-folder').filter({hasText:'계약별공사자료'}).click();await page.evaluate(()=>demoFiles.delays.set('강남케이블공사',650));await panes.nth(1).locator('.column-folder').filter({hasText:'강남케이블공사'}).click()
 const from=panes.nth(0).locator('.column-file').filter({hasText:file});await from.evaluate(n=>window.draggedExplorerFile=n);const dt=await page.evaluateHandle(()=>new DataTransfer());await from.dispatchEvent('dragstart',{dataTransfer:dt});await page.waitForTimeout(800);assert.equal(await page.evaluate(()=>draggedExplorerFile.isConnected),true);await from.dispatchEvent('dragend');assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: maximizing another pane preserves independent file-list scroll`,async()=>{
 const page=await make(mode);try{
 await page.locator('#view-columns').click();await setPaneCount(page,'4');const panes=page.locator('.explorer-pane'),list=panes.nth(0).locator('.folder-column-list').first();const offset=await list.evaluate(n=>{n.scrollTop=40;return n.scrollTop});assert.ok(offset>0)
 await panes.nth(1).getByRole('button',{name:'패널 2 크게 보기',exact:true}).click();await panes.nth(1).getByRole('button',{name:'패널 2 분할 복원',exact:true}).click();assert.equal(await list.evaluate(n=>n.scrollTop),offset);assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: upper file click focuses one file and explicitly requests its recommendation again`,async()=>{
 const page=await make(mode);try{
 await page.locator('#select-all').check();await page.locator('#view-graph').click();await page.locator('#relation-graph').getByRole('button',{name:file,exact:true}).first().locator('.relation-dot').click();await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'));assert.equal(await page.locator('#files [data-file-id]:checked,#inbox [data-file-id]:checked').count(),1)
 await page.locator('#view-map').click();await page.locator('.map-folder').getByRole('button',{name:'총괄장',exact:true}).click();await useBrowsedDestination(page,mode);assert.match(await page.locator('#recommendation-evidence').textContent(),/직접 지정/)
 await page.locator('#view-graph').click();await page.locator('#relation-graph').getByRole('button',{name:file,exact:true}).first().locator('.relation-dot').click();await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'));assert.match(await page.locator('#recommendation-evidence').textContent(),/파일명 규칙 추천/);if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file'||c.cmd==='open_entry').length),0);assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})
for(const mode of ['native','web'])test(`${mode}: reference-style constellations use real hubs, quiet labels and independent dark/light appearance`,async()=>{
 const page=await make(mode);try{
 await page.evaluate(()=>{for(const project of ['강남케이블공사','송도케이블공사','평택설비공사','공무및회계'])for(const doc of ['견적서','계약서','회의록','위험성평가','작업절차서'])for(let i=1;i<=14;i++)demoFiles.addFolderFile(project,project+'_'+doc+'_'+i+'.xlsx')})
 await page.locator('#view-columns').click();await setPaneCount(page,'4');const panes=page.locator('.explorer-pane')
 for(let i=0;i<3;i++){await panes.nth(i).locator('.column-folder').filter({hasText:'계약별공사자료'}).click();await panes.nth(i).locator('.column-folder').filter({hasText:['강남케이블공사','송도케이블공사','평택설비공사'][i]}).click()}
 await panes.nth(3).locator('.column-folder').filter({hasText:'공무및회계'}).click();await page.locator('#refresh').click();await page.locator('#view-graph').click()
 await page.locator('.relation-node[aria-label="작업절차서"]').waitFor();await page.getByRole('button',{name:'하위 폴더 더 읽기',exact:true}).waitFor();const readCount=await reads(page);assert.equal(await page.getByLabel('그래프 배경',{exact:true}).inputValue(),'light');assert.ok(await page.locator('.relation-node.hub').count()>=3);assert.equal(await page.locator('.relation-node.hub[aria-label="공무및회계"]').count(),0);assert.ok(await page.locator('.relation-node').count()>220)
 const dot=page.locator('#relation-graph').getByRole('button',{name:file,exact:true}).first();assert.equal(await dot.locator('text').isVisible(),false);await dot.locator('.relation-dot').hover();assert.equal(await dot.locator('text').isVisible(),true);await page.mouse.move(5,5)
 await page.getByText('표시 설정',{exact:true}).click()
 const before=await page.locator('.files-panel,.selected-files').evaluate(n=>getComputedStyle(n).backgroundColor);await page.getByLabel('그래프 배경',{exact:true}).selectOption('dark');assert.equal(await page.locator('#relation-graph').getAttribute('data-appearance'),'dark');assert.equal(await page.locator('.files-panel,.selected-files').evaluate(n=>getComputedStyle(n).backgroundColor),before);assert.equal(await reads(page),readCount)
 await page.getByLabel('그래프 배경',{exact:true}).selectOption('light');await page.getByText('표시 설정',{exact:true}).click();await page.setViewportSize({width:1400,height:1000});await page.locator('#resize-explorer').focus();for(let i=0;i<4;i++)await page.keyboard.press('ArrowDown');await page.waitForTimeout(100)
 if(process.env.MINFOLDER_CAPTURE_DIR){await mkdir(process.env.MINFOLDER_CAPTURE_DIR,{recursive:true});await page.screenshot({path:process.env.MINFOLDER_CAPTURE_DIR+'/reference-constellation-'+mode+'.png',fullPage:false})}assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: dragging a graph node moves its neighbors without selecting a file`,async()=>{
 const page=await make(mode,'no-preference')
 try{
  await page.locator('#view-graph').click()
  const dot=page.locator('#relation-graph').getByRole('button',{name:file,exact:true}).first()
  await dot.locator('.relation-dot').hover()
  const id=await dot.getAttribute('data-relation-node')
  const neighborId=await page.locator('.relation-edge').evaluateAll((edges,id)=>{
   const link=edges.find(e=>e.dataset.source===id||e.dataset.target===id)
   return link.dataset.source===id?link.dataset.target:link.dataset.source
  },id)
  const neighbor=page.locator('.relation-node').filter({has:page.locator('.relation-dot')}).and(page.locator('[data-relation-node='+JSON.stringify(neighborId)+']'))
  const start=await dot.getAttribute('transform'),nearStart=await neighbor.getAttribute('transform')
  const box=await dot.locator('.relation-dot').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+95,y+30,{steps:10})
  await page.waitForFunction(({id,nearStart})=>[...document.querySelectorAll('.relation-node')].find(n=>n.dataset.relationNode===id)?.getAttribute('transform')!==nearStart,{id:neighborId,nearStart})
  await page.mouse.up()
  assert.notEqual(await dot.getAttribute('transform'),start)
  assert.equal(await dot.getAttribute('aria-pressed'),'false')
  assert.equal(await page.locator('#files [data-file-id]:checked,#inbox [data-file-id]:checked').count(),0)
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: dropping on the recommendation panel shows file, destination and reason before approval`,async()=>{
 const page=await make(mode)
 try{
  await page.locator('#view-columns').click()
  const from=page.locator('.column-file').filter({hasText:file})
  const panel=page.locator('#transfer-panel')
  let dialogs=0
  page.on('dialog',dialog=>{dialogs++;void dialog.dismiss()})
  if(mode==='native'){
   await from.scrollIntoViewIfNeeded()
   const start=await from.boundingBox(),end=await panel.boundingBox()
   await page.mouse.move(start.x+start.width/2,start.y+start.height/2)
   await page.mouse.down()
   await page.mouse.move(end.x+end.width/2,end.y+end.height/2,{steps:12})
   await page.mouse.up()
  }else await from.dragTo(panel)
  await page.waitForFunction(()=>document.querySelector('#transfer-path').textContent.includes('작업절차서'))
  assert.equal(await panel.getByRole('list',{name:'이동 대상 파일'}).textContent(),file)
  assert.match(await panel.locator('#recommendation-evidence').textContent(),/파일명 규칙 추천/)
  await page.setViewportSize({width:900,height:600})
  const fit=await panel.evaluate(node=>{
   const panelBottom=node.getBoundingClientRect().bottom
   const reason=node.querySelector('#recommendation-evidence').getBoundingClientRect()
   const action=node.querySelector('#move-selected').getBoundingClientRect()
   return {reasonBottom:reason.bottom,reasonHeight:reason.height,actionTop:action.top,actionBottom:action.bottom,panelBottom}
  })
  assert.ok(fit.reasonHeight>0&&fit.reasonBottom<=fit.actionTop&&fit.actionBottom<=fit.panelBottom,JSON.stringify(fit))
  assert.equal(dialogs,0)
  if(mode==='native')assert.equal(await page.evaluate(()=>demo.calls.filter(c=>['move_file','plugin:dialog|message'].includes(c.cmd)).length),0)
  assert.equal(await page.locator('#files [data-file-id],#inbox [data-file-id]').count(),3)
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: an unavailable directory reports status in its pane and retries only there`,async()=>{
 const page=await make(mode)
 try{
  await page.locator('#view-columns').click()
  await setPaneCount(page,'2')
  const panes=page.locator('.explorer-pane'),left=panes.first(),right=panes.last()
  for(const folder of ['계약별공사자료','강남케이블공사','작업자료']){
   await left.locator('.column-folder').filter({hasText:folder}).click()
  }
  await page.evaluate(()=>{demoFiles.delays.set('작업심의',1700);demoFiles.failures.add('작업심의')})
  await left.locator('.column-folder').filter({hasText:'작업심의'}).click()
  await left.getByText('응답 대기 중',{exact:true}).waitFor()
  await right.locator('.column-folder').filter({hasText:'공무및회계'}).click()
  assert.equal(await right.locator('[aria-current]').textContent(),'공무및회계')
  const retry=left.getByRole('button',{name:'다시 읽기',exact:true})
  await retry.waitFor()
  const prior=await page.evaluate(()=>{demoFiles.delays.delete('작업심의');demoFiles.failures.delete('작업심의');return demoFiles.readLog.length})
  await retry.click()
  await left.getByText('빈 폴더예요.',{exact:true}).waitFor()
  assert.deepEqual(await page.evaluate(start=>demoFiles.readLog.slice(start),prior),['작업심의'])
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: graph camera stops at content boundaries and tiles read in name order`,async()=>{
 const page=await make(mode)
 try{
  await page.locator('#view-graph').click()
  const graph=page.locator('#relation-graph svg')
  const home=(await graph.getAttribute('viewBox')).split(' ').map(Number)
  const sweep=()=>graph.evaluate(svg=>{
   for(let i=0;i<32;i++)svg.dispatchEvent(new WheelEvent('wheel',{deltaY:1000,deltaX:1000,cancelable:true}))
   return svg.getAttribute('viewBox').split(' ').map(Number)
  })
  assert.deepEqual(await sweep(),home)
  await page.getByRole('button',{name:'관계 그래프 확대',exact:true}).click()
  const [x,y,width,height]=await sweep()
  assert.ok(x>0&&y>0)
  assert.ok(Math.abs(x+width-home[2])<.001&&Math.abs(y+height-home[3])<.001)
  assert.deepEqual(await sweep(),[x,y,width,height])
  await page.locator('#view-tiles').click()
  await page.getByLabel('폴더 타일 배치').selectOption('cards')
  const tiles=await page.locator('.folder-tile-card').evaluateAll(nodes=>nodes.map(n=>({
   name:n.querySelector('strong').textContent,width:n.offsetWidth,height:n.offsetHeight
  })))
  assert.ok(tiles.length>=3)
  assert.deepEqual(tiles.map(t=>t.name),tiles.map(t=>t.name).sort(new Intl.Collator('ko',{numeric:true}).compare))
  assert.ok(tiles.every(t=>t.height===tiles[0].height&&Math.abs(t.width-tiles[0].width)<=1))
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(`${mode}: graph can reveal every loaded item and read closed branches automatically`,async()=>{
 const page=await make(mode)
 try{
  await page.locator('#view-graph').click()
  await page.locator('.relation-node').first().waitFor()
  await page.locator('.relation-node[aria-label="작업절차서"]').waitFor()
  await page.getByRole('button',{name:'하위 폴더 더 읽기',exact:true}).waitFor()
  const before=await reads(page)
  const isolated=page.locator('.relation-node[aria-label="총괄장"]')
  await isolated.waitFor()
  await page.getByRole('button',{name:'화면 맞춤',exact:true}).click()
  await page.getByText('표시 설정',{exact:true}).click()
  const singles=page.getByLabel('연결 없는 항목',{exact:true})
  assert.equal(await singles.isChecked(),true)
  await singles.uncheck()
  assert.equal(await isolated.count(),0)
  await singles.check()
  await page.keyboard.press('Escape')
  await page.locator('.relation-node[aria-label="총괄장"]').waitFor()
  assert.equal(await reads(page),before)
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})

test('native: moving a folder in the explorer field requires a distinct approval',async()=>{
 const page=await make('native')
 try{
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('폴더 연결 완료'))
  await page.locator('#view-columns').click()
  const source=page.locator('.column-folder').filter({hasText:'계약별공사자료'}).first()
  const target=page.locator('.column-folder').filter({hasText:'총괄장'}).first()
  async function drag(){
   await source.scrollIntoViewIfNeeded();await target.scrollIntoViewIfNeeded()
   const a=await source.boundingBox(), b=await target.boundingBox()
   await page.mouse.move(a.x+32,a.y+a.height/2)
   await page.mouse.down()
   await page.mouse.move(b.x+32,b.y+b.height/2,{steps:8})
   await page.mouse.up()
  }
  await drag()
  const dialog=page.getByRole('dialog',{name:'폴더 이동 승인'})
  await dialog.waitFor()
  assert.match(await dialog.locator('dd').last().textContent(),/총괄장.*계약별공사자료/)
  assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_folder').length),0)
  await dialog.getByRole('button',{name:'취소',exact:true}).click()
  await dialog.waitFor({state:'hidden'})
  await page.waitForFunction(()=>!document.querySelector('#view-columns').disabled)
  await drag()
  await dialog.getByRole('button',{name:'이동 승인',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('폴더 이동 완료'))
  assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_folder').length),1)
  assert.ok(await page.evaluate(()=>demo.entries.some(entry=>entry.name==='강남케이블공사'&&entry.path.includes('총괄장'))))
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})


test('native: using the focused pane picks its folder and leaves an explicit destination intact',async()=>{
 const page=await make('native')
 try{
  await page.locator('#view-columns').click()
  await setPaneCount(page,'3')
  await page.getByRole('button',{name:'탐색 영역 확대'}).click()
  const panes=page.locator('.explorer-pane')
  await panes.first().locator('.column-file').filter({hasText:file}).click()
  await panes.nth(1).locator('.column-folder').filter({hasText:'총괄장'}).click()
  await panes.nth(2).locator('.column-folder').filter({hasText:'공무및회계'}).click()
  await panes.nth(1).getByRole('searchbox').focus()
  assert.match(await page.locator('#browse-path').textContent(),/총괄장$/)
  await page.locator('#use-browsed-destination').click()
  await panes.nth(2).getByRole('searchbox').focus()
  await page.locator('#move-selected').click()
  const approval=page.locator('#move-confirmation[open]')
  assert.match(await approval.innerText(),/총괄장/)
  assert.doesNotMatch(await approval.innerText(),/공무및회계/)
  await approval.locator('button[value=cancel]').click()
  assert.equal(await page.evaluate(()=>demo.calls.filter(c=>c.cmd==='move_file').length),0)
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})

test('web: cancelling a direct drop preserves the prior independent queue destination',async()=>{
 const page=await make('web')
 try{
  await page.locator('#inbox .entry').filter({hasText:file}).getByRole('button',{name:'이동 대기에 추가'}).click()
  const existing=page.locator('#queue select')
  const original='folder:["공무및회계"]'
  await existing.selectOption(original)
  await page.locator('.tools-close').click()
  await page.locator('#view-columns').click()
  await setPaneCount(page,'2')
  const panes=page.locator('.explorer-pane')
  await panes.first().locator('.column-file').filter({hasText:file}).dragTo(panes.nth(1).locator('.column-folder').filter({hasText:'총괄장'}))
  const approval=page.locator('#move-confirmation[open]')
  assert.match(await approval.innerText(),/총괄장/)
  await approval.locator('button[value=cancel]').click()
  await page.locator('#open-review').click()
  assert.equal(await existing.count(),1)
  assert.equal(await existing.inputValue(),original)
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})


test('native: creates a folder under the active pane and keeps the form open on write failure',async()=>{
 const page=await make('native')
 try{
  await page.setViewportSize({width:1366,height:768})
  await page.locator('#view-columns').click()
  await setPaneCount(page,'2')
  const panes=page.locator('.explorer-pane')
  const folder=panes.nth(1).locator('.column-folder').filter({hasText:'총괄장'})
  await folder.click()
  const open=page.getByRole('button',{name:'새 폴더',exact:true})
  const dialog=page.getByRole('dialog',{name:'새 폴더'})
  const name=dialog.getByLabel('폴더 이름')
  const submit=dialog.getByRole('button',{name:'폴더 만들기'})
  await open.click()
  assert.match(await dialog.locator('#new-folder-path').textContent(),/총괄장$/)
  await name.fill('업무 검토')
  await page.evaluate(()=>demo.createFolderError='이 위치에 폴더를 만들 권한이 없어요.')
  await submit.click()
  await dialog.getByText('이 위치에 폴더를 만들 권한이 없어요.',{exact:true}).waitFor()
  assert.equal(await name.inputValue(),'업무 검토')
  await page.evaluate(()=>demo.createFolderError='')
  await submit.click()
  await dialog.waitFor({state:'hidden'})
  const newFolder=panes.nth(1).locator('.column-folder').filter({hasText:'업무 검토'})
  await newFolder.waitFor()
  assert.equal(await panes.first().locator('.column-folder').filter({hasText:'업무 검토'}).count(),0)
  await open.click()
  await name.fill('업무 검토')
  await submit.click()
  await dialog.getByText('같은 이름의 파일이나 폴더가 있어요.',{exact:true}).waitFor()
  await dialog.getByRole('button',{name:'취소'}).click()
  assert.equal(await newFolder.count(),1)
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})

async function setPaneCount(page,value){
 const count=page.getByLabel('탐색 패널 수')
 if(!await count.isVisible())await page.getByRole('button',{name:'다중 모드',exact:true}).click()
 await count.selectOption(value)
}

for(const mode of ['native','web'])test(mode+': pane dividers resize only the adjacent tracks',async()=>{
 const page=await make(mode)
 try{
  await page.locator('#view-columns').click()
  for(const count of [2,3,4]){
   await setPaneCount(page,String(count))
   const panes=page.locator('.explorer-pane')
   const sizes=()=>panes.evaluateAll(nodes=>nodes.map(n=>({w:n.offsetWidth,h:n.offsetHeight})))
   const before=await sizes()
   const grip=page.getByRole('separator',{name:'열 1 창 크기 조절'})
   const box=await grip.boundingBox()
   await page.mouse.move(box.x+box.width/2,box.y+box.height/3)
   await page.mouse.down();await page.mouse.move(box.x+box.width/2+48,box.y+box.height/3);await page.mouse.up()
   const after=await sizes()
   assert.ok(after[0].w>=before[0].w+46&&after[1].w<=before[1].w-46)
   if(count===3)assert.equal(before[2].w,after[2].w)
   if(count>2){
    const row=page.getByRole('separator',{name:'행 1 창 크기 조절'})
    await row.focus();await page.keyboard.press('ArrowDown')
    assert.ok((await sizes())[0].h>before[0].h)
   }
   await panes.first().getByRole('button',{name:'패널 1 크게 보기'}).click()
   assert.equal(await grip.count(),0)
   await panes.first().getByRole('button',{name:'패널 1 분할 복원'}).click()
   assert.equal((await sizes())[0].w,after[0].w)
  }
  assert.deepEqual(page.errors,[])
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(mode+': list spacing stays stable from one pane to split views',async()=>{
 const page=await make(mode)
 try{
  await page.locator('#view-columns').click()
  await page.getByRole('button',{name:'다중 모드',exact:true}).click()
  const panes=page.locator('.explorer-pane'), first=panes.first()
  const metrics=()=>first.locator('.folder-column-list').evaluate(list=>{
   const folder=list.querySelector('.column-folder'),file=list.querySelector('.column-file')
   const measure=row=>[row.offsetHeight,row.children[1].getBoundingClientRect().left-row.getBoundingClientRect().left]
   return [...measure(folder),...measure(file)]
  })
  const baseline=await metrics()
  for(const count of ['2','4','1']){
   await page.getByLabel('탐색 패널 수').selectOption(count)
   assert.deepEqual(await metrics(),baseline)
  }
 }finally{await page.close()}
})

for(const mode of ['native','web'])test(mode+': restoring split panes reuses folded tabs',async()=>{
 const page=await make(mode)
 try{
  await page.locator('#view-columns').click()
  await setPaneCount(page,'2')
  const panes=page.locator('.explorer-pane')
  await panes.nth(1).locator('.column-folder').filter({hasText:'총괄장'}).click()
  const paths=()=>panes.locator('[aria-current=location]').allTextContents()
  const expected=(await paths()).sort()
  for(let i=0;i<2;i++){
   await setPaneCount(page,'1')
   await setPaneCount(page,'2')
   assert.deepEqual((await paths()).sort(),expected)
   assert.equal(await panes.locator('.explorer-tab-list > span').count(),2)
  }
 }finally{await page.close()}
})
