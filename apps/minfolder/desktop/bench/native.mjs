// Installed, unmodified 0.4.1 Windows app: actual WebView2 + Tauri IPC + real files.
import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {join,resolve} from 'node:path'
import {readFile,writeFile,rm} from 'node:fs/promises'
import assert from 'node:assert/strict'
const output=resolve(process.env.MINFOLDER_PERF_OUTPUT),base=join(output,'data'),exe=resolve(process.argv[2]),report={method:'Published 0.4.1 installed app, production WebView2/Tauri IPC. Document reload after saved root selection through two rendered frames. OS cache warm/uncontrolled. 10 repetitions.',results:{}}
const samples=values=>{const sorted=[...values].sort((a,b)=>a-b);return {medianMs:sorted[Math.floor(sorted.length/2)],minMs:sorted[0],maxMs:sorted.at(-1),samplesMs:values}}
const processApp=spawn(exe,[],{env:{...process.env,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port=9222'},stdio:'inherit'});let browser
try{
 for(let n=0;n<60;n++){try{browser=await chromium.connectOverCDP('http://127.0.0.1:9222');break}catch{await new Promise(r=>setTimeout(r,500))}}
 assert.ok(browser,'Installed app WebView2 debugging endpoint unavailable');const context=browser.contexts()[0],page=context.pages()[0];page.setDefaultTimeout(60000)
 await context.addInitScript(()=>{
  window.__nativeTiming={start:performance.now()};const tree=localStorage.getItem('benchmarkScenario')==='tree-100',check=()=>{
   const t=window.__nativeTiming,shown=tree?document.querySelectorAll('.map-folder').length>=101:document.querySelectorAll('#files .file-row').length===100
   if(shown&&!t.firstScheduled){t.firstScheduled=true;requestAnimationFrame(()=>requestAnimationFrame(()=>t.first=performance.now()-t.start))}
   if(document.querySelector('#status')?.textContent.includes('폴더 연결 완료')&&!t.readyScheduled){t.readyScheduled=true;requestAnimationFrame(()=>requestAnimationFrame(()=>t.ready=performance.now()-t.start))}
  };window.__nativeObserver=new MutationObserver(check);__nativeObserver.observe(document,{subtree:true,childList:true,characterData:true})
 })
 for(const name of ['small-100','large-100','tree-100']){
  const first=[],ready=[],expand=[]
  for(let i=0;i<10;i++){
   await page.evaluate(({path,name})=>{localStorage.clear();localStorage.setItem('minfolder.desktop.root',JSON.stringify(path));localStorage.setItem('benchmarkScenario',name)},{path:join(base,name),name});await page.reload()
   await page.waitForFunction(()=>window.__nativeTiming?.first!==undefined&&window.__nativeTiming?.ready!==undefined,null,{timeout:60000});const t=await page.evaluate(()=>{__nativeObserver.disconnect();return __nativeTiming});first.push(t.first);ready.push(t.ready)
   if(name==='tree-100'){
    await page.evaluate(()=>{window.__nativeExpand={start:performance.now(),before:document.querySelectorAll('.map-file').length};[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='공사폴더_099 펼치기').click()})
    await page.waitForFunction(()=>document.querySelectorAll('.map-file').length>=__nativeExpand.before+100);expand.push(await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(performance.now()-__nativeExpand.start))))))
   }else assert.equal(await page.locator('#files .file-row').count(),100)
   if(i===0)await page.screenshot({path:join(output,'installed-'+name+'.png')})
  }
  report.results[name]={firstPaint:samples(first),connectionReady:samples(ready),...(expand.length?{unreadBranchExpansion:samples(expand)}:{})};console.log(JSON.stringify({name,...report.results[name]}))
 }
 await page.getByRole('button',{name:'창 닫기',exact:true}).click()
}finally{
 await browser?.close().catch(()=>{});processApp.kill();await writeFile(join(output,'installed-results.json'),JSON.stringify(report,null,2)+'\n');if(Object.keys(report.results).length===3)await rm(base,{recursive:true,force:true})
}
