// Synthetic business folders for comparing the web and desktop layouts. No company files.
export function installDemo(options={}) {
  if(!options.collapsedWork)for(const view of ['map','tiles','graph'])localStorage.setItem('minfolder.file-work.'+view,'open')
  if(!options.retainView||!localStorage.getItem('minfolder.browse-view.v2'))localStorage.setItem('minfolder.browse-view.v2',JSON.stringify(options.view||'map'))
  const definitions={name:options.rootName||'업무자료',children:[
    {name:'계약별공사자료',children:[
      {name:'강남케이블공사',children:[{name:'견적및계약',children:[]},{name:'작업자료',children:[{name:'작업절차서',children:[]},{name:'작업심의',children:[]},{name:'선번장',children:[]}]},{name:'안전서류',children:[{name:'위험성평가',children:[]}]},{name:'완료및정산',children:[]}]},
      {name:'송도케이블공사',children:[{name:'작업자료',children:[]},{name:'안전서류',children:[]}]},
      {name:'평택설비공사',children:[{name:'견적및계약',children:[]},{name:'작업자료',children:[]}]}
    ]},
    {name:'공무및회계',children:[{name:'매입세금계산서',children:[]},{name:'대금지급',children:[]}]},
    {name:'총괄장',children:[]},
    {name:'강남케이블공사_작업절차서_1123.docx',size:245760},
    {name:'송도케이블공사_위험성평가_1123.xlsx',size:98304},
    {name:options.longName?'평택설비공사_동측_지하공동구_케이블_작업구간_변경에_따른_견적서_최종검토_20261123_수정본.pdf':'평택설비공사_견적서_1123.pdf',size:524288}
  ]}
  if(options.closedLearningFolder)definitions.children.push({name:'별도보관',children:[{name:'보관함',children:[{name:'최종서류',children:[]}]}]})
  if(options.destinationFiles)definitions.children[0].children[0].children.find(n=>n.name==='작업자료').children.find(n=>n.name==='작업절차서').children=[{name:'강남케이블공사_작업절차서_1123.docx',size:8000},{name:'2026년_업무지침_검토완료.pdf',size:16000}]
  if(options.manyFiles)for(let n=1;n<=(options.moreFiles??45);n++)definitions.children.push({name:`추가자료_${String(n).padStart(2,'0')}.pdf`,size:4096})
  if(options.manyFolders)for(let n=0;n<40;n++)definitions.children.push({name:'보관_'+String(n).padStart(2,'0'),children:[{name:'하위_'+n,children:[{name:'깊은자료_'+n,children:[]}]}]})
  const entries=new Map(),children=new Map(),handles=new Map();let next=0
  function make(spec,parent='C:',relative=[]){
    const path=parent+'\\'+spec.name,id='demo-'+(++next),kind=spec.children?'directory':'file'
    const e={id,name:spec.name,path,kind,size:spec.size??0,modified:String(BigInt(options.sourceDates?(spec.name.endsWith('.xlsx')?1795392000000:spec.name.endsWith('.pdf')?1750000000000:1700000000000):1795392000000)*1000000n),relative}
    entries.set(id,e)
    const handle={name:e.name,kind,id,identity:e.path,queryPermission:async()=> 'granted',requestPermission:async()=> 'granted',isSameEntry:async other=>other?.identity?other.identity===e.path:other?.id===id,
      values:async function*(){window.demoFiles?.readLog.push(e.name);if(window.demoFiles?.delays.has(e.name))await new Promise(r=>setTimeout(r,window.demoFiles.delays.get(e.name)));if(window.demoFiles?.failures.has(e.name))throw new DOMException('연결이 끊어졌어요.','NotReadableError');if(options.delay)await new Promise(r=>setTimeout(r,options.delay));if(window.demoFiles)window.demoFiles.reads++;for(const child of children.get(id)??[])yield handles.get(child.id)},
      getDirectoryHandle:async name=>find(name,'directory'),getFileHandle:async(name,options)=>{try{return find(name,'file')}catch(e){if(!options?.create)throw e;const created=make({name,size:0},path,[...relative,name]);children.get(id).push(created);return handles.get(created.id)}},
      createWritable:async()=>({write:async payload=>{e.contents=new Uint8Array(await payload.arrayBuffer());e.size=e.contents.length;e.modifiedMS=Date.now()},close:async()=>{},abort:async()=>{}}),
      removeEntry:async name=>{const list=children.get(id),index=list.findIndex(c=>c.name===name);if(index<0)throw new DOMException('Not found','NotFoundError');list.splice(index,1)},
      getFile:async()=>{window.demoFiles?.fileReads.push(e.name);if(options.metadataDelay)await new Promise(r=>setTimeout(r,options.metadataDelay));if(options.metadataError&&e.name.startsWith('송도'))throw new DOMException('Unavailable','NotReadableError');return new File([e.contents??new Uint8Array(e.size)],e.name,{lastModified:e.modifiedMS??Number(BigInt(e.modified)/1000000n)})},
      resolve:async other=>{const target=entries.get(other?.id);if(target?.path.startsWith(e.path+'\\'))return target.relative.slice(e.relative.length);return null}}
    function find(name,kind){const child=(children.get(id)??[]).find(c=>c.name===name&&c.kind===kind);if(!child)throw new DOMException('Not found','NotFoundError');return handles.get(child.id)}
    handles.set(id,handle)
    if(spec.children)children.set(id,spec.children.map(child=>make(child,path,[...relative,child.name])))
    return e
  }
  const root=make(definitions,options.rootParent||'C:')
  const source=options.independentSource?make({name:'받은자료',children:[{name:'하위원본',children:[{name:'추가검토.pdf',size:128}]},{name:'외부문서.pdf',size:256},{name:'별도견적.xlsx',size:512}]}):root
  window.showDirectoryPicker=async opts=>handles.get(opts?.id==='minfolder-source'?source.id:root.id)
  // FileSystemHandle is structured-cloneable in the browser; mimic that for this fixture.
  window.indexedDB.open=()=>{
    const op={};queueMicrotask(()=>{
      op.result={close(){},transaction(){const tx={objectStore(){return {put(value,key){if(options.persistWorkspace)localStorage.setItem('demo.idb:'+key,JSON.stringify(value));queueMicrotask(()=>tx.oncomplete?.())},get(key){const req={};queueMicrotask(()=>{const saved=options.persistWorkspace?JSON.parse(localStorage.getItem('demo.idb:'+key)||'null'):undefined;req.result=saved?.identity?[...handles.values()].find(h=>h.identity===saved.identity):saved;req.onsuccess?.()});return req}}}};return tx}}
      op.onsuccess?.()
    });return op
  }
  window.demoFiles={readLog:[],delays:new Map(),failures:new Set(),reads:0,fileReads:[],addRootFile(name){const entry=make({name,size:4096},root.path,[name]);children.get(root.id).push(entry);return entry},addFolderFile(folderName,name){const parent=[...entries.values()].find(e=>e.kind==='directory'&&e.name===folderName);if(!parent)throw new Error('Fixture folder missing');const entry=make({name,size:4096},parent.path,[...parent.relative,name]);children.get(parent.id).push(entry);return entry},entries,children}
  if(options.mode==='web')return
  const callbacks={},events={};let callback=0
  const moveHistory=[]
  window.demo={entries:[...entries.values()],events,callbacks,calls:[],history:moveHistory}
  window.isTauri=true
  window.__TAURI_INTERNALS__={metadata:{currentWindow:{label:'main'}},transformCallback(fn){callbacks[++callback]=fn;return callback},unregisterCallback(){},invoke:async(cmd,args)=>{
    window.demo.calls.push({cmd,args})
    if(cmd==='complete_startup')return
    if(cmd==='plugin:app|version')return '0.6.0'
      if(cmd==='plugin:window|is_maximized')return false
      if(cmd==='plugin:window|close'){callbacks[events['tauri://close-requested']]?.({event:'tauri://close-requested',payload:null});return}
      if(cmd==='plugin:window|destroy')return
      if(['plugin:window|set_title','plugin:window|set_decorations','plugin:window|minimize','plugin:window|toggle_maximize','plugin:window|close','plugin:process|restart','prepare_update'].includes(cmd))return
      if(cmd==='plugin:updater|check')return null
      if(cmd==='plugin:event|listen'){events[args.event]=args.handler;return args.handler}
    if(cmd==='plugin:dialog|open')return args.options.directory?(args.options.title==='MinFolder 원본 폴더'?source.path:root.path):null
    if(cmd==='plugin:dialog|message')return window.demo.cancelConfirm?'Cancel':'Ok'
    if(cmd==='connect_root')return structuredClone(root)
    if(cmd==='connect_source')return structuredClone(source)
    if(cmd==='list_directory'||cmd==='list_source_directory'){
      const name=entries.get(args.id)?.name;window.demoFiles.readLog.push(name);if(demoFiles.delays.has(name))await new Promise(r=>setTimeout(r,demoFiles.delays.get(name)));if(demoFiles.failures.has(name))throw '연결이 끊어졌어요.'
      if(options.delay)await new Promise(r=>setTimeout(r,options.delay))
      if(options.error)throw '공유폴더 접근 권한을 확인해 주세요.'
      return {entries:structuredClone(children.get(args.id)??[]),done:true,skipped:0}
    }
    if(cmd==='move_history'){if(options.historyDelay){window.demo.historyPending=true;await new Promise(r=>setTimeout(r,options.historyDelay));window.demo.historyPending=false}return moveHistory.map(r=>({...r}))}
    if(cmd==='clear_move_history'){moveHistory.length=0;return}
    if(cmd==='move_file'||cmd==='move_folder'){
      if(window.demo.moveError)throw window.demo.moveError
      const file=entries.get(args.sourceId),target=entries.get(args.targetId)
      if(!file||!target)throw '항목 없음'
      const sourcePath=file.path,destinationPath=target.path+'\\'+file.name
      const source=[...children.values()].find(list=>list.some(e=>e.id===file.id));source.splice(source.findIndex(e=>e.id===file.id),1)
      children.get(target.id).push(file);file.path=destinationPath
      if(cmd==='move_folder')for(const entry of entries.values()){
        if(entry.path.startsWith(sourcePath+String.fromCharCode(92)))entry.path=destinationPath+entry.path.slice(sourcePath.length)
      }
      const r={id:'move-'+(moveHistory.length+1),undoId:'move-'+(moveHistory.length+1),name:file.name,sourcePath,destinationPath,rootPath:root.path,time:Date.now(),status:cmd==='move_folder'?'폴더 이동 완료':'이동 완료',canUndo:cmd!=='move_folder',fileId:file.id}
      moveHistory.unshift(r);return {...r}
    }
    if(cmd==='undo_move'){
      if(window.demo.undoError)throw window.demo.undoError
      const r=moveHistory.find(r=>r.id===args.id);if(!r?.canUndo)throw '되돌릴 수 없음'
      const file=entries.get(r.fileId),source=[...children.values()].find(list=>list.some(e=>e.id===file.id));source.splice(source.findIndex(e=>e.id===file.id),1)
      const parent=[...entries.values()].find(e=>e.path===r.sourcePath.slice(0,r.sourcePath.lastIndexOf('\\')));children.get(parent.id).push(file);file.path=r.sourcePath;r.canUndo=false;r.status='되돌리기 완료'
      return {sourcePath:r.destinationPath,destinationPath:r.sourcePath,name:r.name,status:r.status,undoId:r.id}
    }
    if(cmd==='create_folder'){
      if(demo.createFolderError)throw demo.createFolderError
      const parent=entries.get(args.parentId),siblings=children.get(parent.id)
      if(siblings.some(entry=>entry.name.toLowerCase()===args.name.toLowerCase()))throw '같은 이름의 파일이나 폴더가 있어요.'
      const entry=make({name:args.name,children:[]},parent.path,[...parent.relative,args.name])
      siblings.push(entry)
      return structuredClone(entry)
    }
    if(cmd==='open_entry')return
    if(cmd==='import_files')return structuredClone([...entries.values()].filter(e=>args.paths.includes(e.path)))
    throw Error('Unsupported demo operation '+cmd)
  }}
}

// The native caption is outside the web DOM; emulate its real close event.
export async function requestNativeClose(page,name='demo'){
 await page.waitForFunction(name=>!!window[name]?.events?.['tauri://close-requested'],name)
 await page.evaluate(name=>{const b=window[name];if(b.emit)return b.emit('tauri://close-requested',null);return b.callbacks[b.events['tauri://close-requested']]({event:'tauri://close-requested',payload:null})},name)
}

export async function useBrowsedDestination(page, mode) {
  if (mode !== 'native') return
  const browsing = page.locator('#use-browsed-destination')
  await (await browsing.isVisible() ? browsing : page.locator('#use-move-destination')).click()
}
