// Actual on-disk files and the production Rust Workspace, not the demo fixture.
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {mkdir,writeFile,rm,readFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir,platform,cpus} from 'node:os'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {createServer} from 'vite'
import {chromium} from 'playwright'
const root=resolve(process.env.MINFOLDER_BENCH_APP_ROOT||fileURLToPath(new URL('../..',import.meta.url))),output=resolve(process.env.MINFOLDER_PERF_OUTPUT||join(tmpdir(),'minfolder-performance')),base=resolve(process.env.MINFOLDER_PERF_DATA||join(output,'data'))
await mkdir(output,{recursive:true})
const executable=resolve(process.argv[2]||join(root,'src-tauri/target/debug/examples/perf_probe'+(platform()==='win32'?'.exe':'')))
const appVersion=JSON.parse(await readFile(join(root,'desktop/package.json'),'utf8')).version
const child=spawn(executable,[],{stdio:['pipe','pipe','inherit']}),pending=[]
createInterface({input:child.stdout}).on('line',line=>{const p=pending.shift();try{const v=JSON.parse(line);if(v.ok)p?.resolve(v);else p?.reject(Error(v.error))}catch(e){p?.reject(e)}})
child.on('exit',code=>{for(const p of pending.splice(0))p.reject(Error('Probe exited '+code))})
const call=(cmd,args={})=>new Promise((resolve,reject)=>{pending.push({resolve,reject});child.stdin.write(JSON.stringify({cmd,args})+'\n')})
const reports={environment:{appVersion,platform:platform(),cpu:cpus()[0]?.model,logicalCpu:cpus().length,rustProfile:'debug',renderer:'Chromium; HTTP test bridge to real Rust Workspace (not installed Tauri IPC)',cache:'OS cache uncontrolled; subsequent runs are warm. No cold-disk claim.'},datasets:null,core:{},ui:{},errors:[]}
const summary=values=>{const sorted=[...values].sort((a,b)=>a-b);return {medianMs:sorted[Math.floor(sorted.length/2)],minMs:sorted[0],maxMs:sorted.at(-1),samplesMs:values}}
let server,browser
try{
 console.log('Creating real non-sparse files (excluded from timings)…');reports.datasets=process.env.MINFOLDER_SKIP_PREPARE==='1'?JSON.parse(await (await import('node:fs/promises')).readFile(join(base,'dataset.json'),'utf8')):(await call('prepare',{path:base,largeMib:Number(process.env.MINFOLDER_PERF_LARGE_MIB||10)})).data;await writeFile(join(base,'dataset.json'),JSON.stringify(reports.datasets));console.log(JSON.stringify(reports.datasets))
 for(const name of Object.keys(reports.datasets)){
  const times=[];for(let run=0;run<20;run++){let elapsed=0;const connected=await call('connect_root',{path:join(base,name)});elapsed+=connected.elapsedMs;let done=false,count=0,requests=0,bytes=0;while(!done){const page=await call('list_directory',{id:connected.data.id,reset:requests===0});elapsed+=page.elapsedMs;done=page.data.done;count+=page.data.entries.length;bytes+=page.data.entries.filter(e=>e.kind==='file').reduce((n,e)=>n+e.size,0);requests++}assert.equal(count,100);if(name!=='tree-100')assert.equal(bytes,reports.datasets[name].bytes);assert.equal(requests,2);times.push(elapsed)}reports.core[name]=summary(times)
 }
 server=await createServer({configFile:false,root,plugins:[{name:'real-filesystem-benchmark',configureServer(vite){vite.middlewares.use('/__benchmark',async(req,res)=>{try{let text='';for await(const chunk of req)text+=chunk;const {cmd,args}=JSON.parse(text),result=await call(cmd,args);res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result))}catch(e){res.statusCode=500;res.end(JSON.stringify({error:String(e)}))}})}}],server:{host:'127.0.0.1',port:0,fs:{allow:[root,fileURLToPath(new URL('../../../../',import.meta.url))]}}});await server.listen()
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']})
 for(const name of Object.keys(reports.datasets)){
  const ready=[],first=[],expand=[];let snapshot
  for(let run=0;run<10;run++){
   const p=await browser.newPage({viewport:{width:1600,height:1000}});p.on('pageerror',e=>reports.errors.push(e.message));await p.route('**/@vite/client',r=>r.fulfill({contentType:'application/javascript',body:''}))
   await p.addInitScript(version=>{
    localStorage.clear();window.__benchCalls=[];let callback=0;const callbacks={};window.isTauri=true
    window.__TAURI_INTERNALS__={metadata:{currentWindow:{label:'main'}},transformCallback(fn){callbacks[++callback]=fn;return callback},unregisterCallback(){},invoke:async(cmd,args={})=>{
     if(cmd==='complete_startup')return
    if(cmd==='plugin:app|version')return version;if(cmd==='plugin:window|is_maximized')return false;if(cmd==='plugin:updater|check')return null
     if(cmd==='plugin:event|listen')return args.handler
     if(cmd==='plugin:window|set_title'||cmd==='plugin:window|set_decorations')return
     if(cmd==='plugin:dialog|open')return window.__benchPath
     if(cmd==='connect_root'||cmd==='list_directory'||cmd==='move_history'){
      const started=performance.now(),response=await fetch('/__benchmark',{method:'POST',body:JSON.stringify({cmd,args})}),value=await response.json();if(!response.ok)throw Error(value.error)
      __benchCalls.push({cmd,args,coreMs:value.elapsedMs,roundTripMs:performance.now()-started,count:value.data?.entries?.length});return value.data
     }
     throw Error('Unsupported benchmark shell operation '+cmd)
    }}
   },appVersion)
   await p.goto(server.resolvedUrls.local[0]+'desktop/index.html');await p.evaluate(path=>window.__benchPath=path,join(base,name))
   // Record inside the renderer, before the action, through two frames after DOM changes.
   await p.evaluate(isTree=>{
    window.__timing={start:performance.now()};const done=()=>{
     const shown=isTree?document.querySelectorAll('.map-folder').length>=101:document.querySelectorAll('#files .file-row').length===100
     if(shown&&!__timing.firstScheduled){__timing.firstScheduled=true;requestAnimationFrame(()=>requestAnimationFrame(()=>__timing.first=performance.now()-__timing.start))}
     if(document.querySelector('#status').textContent.includes('폴더 연결 완료')&&!__timing.readyScheduled){__timing.readyScheduled=true;requestAnimationFrame(()=>requestAnimationFrame(()=>__timing.ready=performance.now()-__timing.start))}
    };window.__observer=new MutationObserver(done);__observer.observe(document.body,{childList:true,subtree:true,characterData:true});document.querySelector('#connect').click();done()
   },name==='tree-100')
   await p.waitForFunction(()=>window.__timing.first!==undefined&&window.__timing.ready!==undefined,null,{timeout:60000});const timing=await p.evaluate(()=>{__observer.disconnect();return __timing});first.push(timing.first);ready.push(timing.ready)
   if(name==='tree-100'){
    const counts=await p.evaluate(()=>__benchCalls.filter(c=>c.cmd==='list_directory').length);assert.equal(counts,Number(process.env.MINFOLDER_EXPECT_INITIAL_READS||8),'initial reads are bounded to the requested visible branches')
    await p.locator('#map-collapse').click();await p.locator('.map-display-options>summary').click();await p.locator('#show-files').check();await p.locator('.map-display-options>summary').click()
    await p.evaluate(()=>{window.__expandStart=performance.now();window.__expandBefore=document.querySelectorAll('.map-file').length;[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='공사폴더_099 펼치기').click()})
    await p.waitForFunction(()=>document.querySelectorAll('.map-file').length>=__expandBefore+100,null,{timeout:60000});expand.push(await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(performance.now()-__expandStart))))))
   }else assert.equal(await p.locator('#files .file-row').count(),100)
   if(run===0){await p.screenshot({path:join(output,name+'.png')});snapshot=await p.evaluate(()=>({calls:__benchCalls,mapFolders:document.querySelectorAll('.map-folder').length,mapFiles:document.querySelectorAll('.map-file').length,fileRows:document.querySelectorAll('#files .file-row').length}))}
   await p.close()
  }
  reports.ui[name]={firstPaint:summary(first),connectionReady:summary(ready),...(expand.length?{unreadBranchExpansion:summary(expand)}:{}),firstRunEvidence:snapshot};console.log(JSON.stringify({scenario:name,...reports.ui[name]}))
 }
 assert.deepEqual(reports.errors,[])
}finally{
 await browser?.close();await server?.close();child.stdin.end();if(process.env.MINFOLDER_KEEP_PERF_DATA!=='1')await rm(base,{recursive:true,force:true});await writeFile(join(output,'results.json'),JSON.stringify(reports,null,2)+'\n');console.log('Report: '+join(output,'results.json'))
}
