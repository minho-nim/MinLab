import {createMoveConfirmation} from './move-confirmation.js'
import {createFolderTiles} from './folder-tiles.js'
import {bindFileActivation} from './file-activation.js'
import {setupWorkspaceKeyboard} from './workspace-keyboard.js'
import {transferRecommendation} from './recommendation-feedback.js'
import {observeFolderRead,folderReadBadge} from './folder-read-state.js'
import {createTreeExpansion,readTreePages} from './tree-expansion.js'
import {fileType,openWebFile} from './file-display.js'
import {setupMapSearch} from './map-search.js'
import {createDragAssist} from './drag-assist.js'
import {createSourceView} from './source-view.js'
import {createViewMemory,safeFolderPath} from './view-memory.js'
import {layoutFolderMap,fitSelectedRoute,rememberMapViewport,revealMapFolder} from './map-layout.js'
import {showWorkspaceView,createMapWorkspace,withPinRemoval,pinLabel} from './map-workspace.js'
import {createSelection} from './selection.js'
import {createDestinationPicker} from './destination-picker.js'
import {setupFeedback} from './workspace-feedback.js'
import {createLearning} from './learning.js'
import {isProjectRoot,key,norm,predict,matchingProjects,openDir,transfer,filesEqual} from './core.js'
import {createExplorerWorkspace} from './explorer-workspace.js'
import {createRelationshipView} from './relationship-view.js'
import {matchesName} from './name-search.js'
import {createReviewView} from './review-view.js'
import {setupWorkspaceLayout} from './workspace-layout.js'
const $=s=>document.getElementById(s)
const el=(t,text,cls)=>{const e=document.createElement(t);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.addEventListener('click',fn);return b}
const empty=(container,message)=>container.replaceChildren(el('p',message,'empty'))
const msg=t=>$('alert').textContent=t
const parts=(root,p)=>[root?.name,...p].filter(Boolean).join(' > ')
const busySet=b=>{S.busy=b;learningControls();renderHistory();for(const id of ['workspace','refresh','view-columns','view-map','view-graph','view-tiles','use-folder','tab-queue','tab-history','completion-history'])$(id).disabled=b||$(id).dataset.unavailable==='true';renderQueue();renderInbox();if(browseMode==='columns')columnView.render();if(browseMode==='graph')relationshipView.render();if(browseMode==='tiles')tileView.render()}
let sequence=0,dropSequence=0,learning=null,viewMemory=null,dragAssist=null,navigation=null
const undoEntries=new Map()
const S={externalSource:null,root:null,scanId:0,scanning:false,entries:new Map(),folders:[],filesByDir:new Map(),mapStatus:null,lookup:new Map(),expanded:new Set(),selected:null,sub:[],inbox:[],queue:[],pins:[],history:[],skip:[],busy:false,checked:new Set()}
const treeExpansion=createTreeExpansion({read:node=>node.loaded&&!node.denied?node.task:readFolder(node.path),children:node=>node.children.map(p=>S.entries.get(key(p))).filter(Boolean),open:(node,{initial})=>{const id=key(node.path);S.expanded.add(id);if(initial)S.initialExpanded.add(id);else for(let i=0;i<=node.path.length;i++)S.initialExpanded.delete(key(node.path.slice(0,i)))},isOpen:node=>S.expanded.has(key(node.path))&&node.loaded&&!node.denied,failed:node=>node.denied,partial:node=>!node.done,slow:node=>node.lastReadMs>=750,onProgress:progress=>{
 $('map-stop').hidden=!progress.running;$('tree-expansion-state').textContent=progress.running?`펼치는 중 · ${progress.visited}개`:progress.cancelled?'펼침 중지':progress.deferred?'응답이 느려 자동 펼침을 멈췄어요.':progress.errors?'일부 폴더 접근 확인 필요':progress.limited?'읽은 범위까지 표시했어요.':'';renderTree()
}})
const workspace=createMapWorkspace({isBusy:()=>S.busy||S.preparing,onMove:moveSelected,onHistory:()=>feedback.showHistory(true)})
const feedback=setupFeedback({onHistory:()=>renderHistory()})
const destinationPicker=createDestinationPicker({isBusy:()=>S.busy})
const fileId=h=>key([...S.sub,h.name])
const sourceView=createSourceView({isBusy:()=>S.busy||S.preparing,onChange:metadata=>{const focus=metadata?document.activeElement?.dataset.fileId:null;if(!metadata){const listing=sourceListing();if(listing)listing.listPage=0;$('inbox').scrollTop=0}renderInbox();if(focus)([...$('inbox').querySelectorAll('[data-file-id]')].find(n=>n.dataset.fileId===focus)??$('select-all')).focus({preventScroll:true})}})
const fileSelection=createSelection({get:()=>S.checked,set:value=>S.checked=value,ids:()=>S.inbox.filter(h=>h.kind==='file').map(fileId),visibleIds:()=>inboxPage().filter(h=>h.kind==='file').map(fileId),onChange:()=>{clearDropDraft();reflectFileSelection();renderTree();void recommendSelection()}})
function reflectFileSelection(){
  fileSelection.reflect($('select-all'),inboxPage().filter(h=>h.kind==='file').map(fileId),S.busy)
  renderTransfer()
  const listing=sourceListing();sourceView.render({files:S.inbox,shown:inboxPage().filter(h=>h.kind==='file').length,selected:S.checked,visibleIds:new Set(inboxPage().filter(h=>h.kind==='file').map(fileId)),done:listing?.done??true,loading:!!listing?.task})
  $('clear-selection').disabled=S.busy||S.preparing||!S.checked.size
  $('in-all').disabled=S.busy||S.preparing||!S.checked.size
  $('in-all').textContent=S.checked.size?`${S.checked.size}개 이동 대기에 추가`:'선택 파일 대기에 추가'
  for(const check of $('inbox').querySelectorAll('[data-file-id]')){check.checked=S.checked.has(check.dataset.fileId);check.disabled=S.busy;check.closest('.entry').classList.toggle('selected',check.checked)}
}
function pickTarget(id,opener){
  destinationPicker.open({browser:{
    folders:()=>S.folders.map(p=>({id:'folder:'+key(p),parts:p,name:p.at(-1)||S.root.name,path:parts(S.root,p)})),
    async read(id){
      const path=S.lookup.get(id.slice(7))
      if(!path)return {}
      const node=await readFolder(path)
      return {more:!node?.done,error:node?.error}
    }
  },getTargets:()=>{const q=S.queue.find(q=>q.id===id);return q?S.folders.filter(p=>!sameDestination(q,p)).map(p=>({id:'folder:'+key(p),label:p.slice(-2).join(' / ')||S.root.name,path:parts(S.root,p),current:key(p)===key(S.selected??[]),pinned:S.pins.some(pin=>key(pin)===key(p)),recent:S.history.some(h=>key(h.path)===key(p))})):[]},choose:value=>{if(S.busy)return;const q=S.queue.find(q=>q.id===id);if(q){q.target=value.startsWith('folder:')?S.lookup.get(value.slice(7))??null:null;q.targetHandle=q.target&&S.entries.get(key(q.target))?.handle;q.checked=q.target!==null;q.auto=false;q.failed=false;q.reason='직접 선택한 위치예요.';renderQueue()}}},opener)
}
const dragMime='application/x-minfolder-inbox'
let dragItem=null
let dragSerial=0
let mapZoom=10, pan=null
const localRead=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}
const localWrite=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
const localKey=()=> 'minfolder.pages.v1:'+S.root?.name
const pinKey=()=> 'minfolder.web.pins:'+S.pinScope
let browseMode=['columns','graph','tiles'].includes(localRead('minfolder.browse-view.v2','map'))?localRead('minfolder.browse-view.v2','map'):'map'
const columnView=createExplorerWorkspace({viewport:$('folder-explorer'),query:()=>$('search').value,placeTransfer:workspace.placeTransfer,
  getData:()=>{
    const nodes=new Map([...S.entries].map(([id,n])=>[id,{id,name:n.path.at(-1)??S.root?.name,path:parts(S.root,n.path),parent:n.path.length?key(n.path.slice(0,-1)):null,children:n.children.map(key),files:n.files.map(h=>({id:key([...n.path,h.name]),name:h.name,handle:h})),loaded:n.loaded,done:n.done,loading:!!(n.task||n.refreshing),readSlow:!!n.readSlow,error:n.denied?(n.error||'이 위치의 접근 권한을 확인해 주세요.'):''}]))
    return {nodes,root:nodes.get(key([])),selected:!S.manualDestination&&S.quickSuggestion?.target!=null?(columnView.currentFolder()??key(S.selected??[])):key(S.selected??[]),busy:S.busy}
  },select:id=>{const n=S.entries.get(id);if(n)browseMap(n.path)},
  load:(id,reset)=>{const n=S.entries.get(id);if(n)return reset?refreshBranch(n.path):readFolder(n.path)},
  retainElement:()=>dragItem?.source,
  decorateFolder:(b,n)=>bindDrop(b,S.entries.get(n.id).path),
  decorateFile:(b,entry,parent)=>bindInternalDrag(b,{handle:entry.handle,parent:S.entries.get(parent.id).path,sourceContext:{root:S.root,scope:S.pinScope}}),
  selectFile:({entry,parent})=>selectMapFile(entry.handle,S.entries.get(parent.id)?.path),
  openFile:({entry})=>openMapFile(entry.handle),
  pickResult:({entry,parent,kind})=>{$('search').value='';const n=S.entries.get(kind==='directory'?entry.id:parent.id);if(n){browseMap(n.path)}}
})
const relationshipViewport=document.createElement('div');relationshipViewport.id='relation-graph';relationshipViewport.hidden=true;$('folder-explorer').after(relationshipViewport)
const relationshipView=createRelationshipView({viewport:relationshipViewport,getData:()=>columnView.data(),readMore:(id,current,all)=>readTreePages(id,{current,maxPages:all?Infinity:12,folder:id=>{const n=S.entries.get(id);return n&&{done:n.done,error:n.denied,children:n.children.map(key),lastReadMs:n.lastReadMs}},read:id=>{const n=S.entries.get(id);return n&&readFolder(n.path)}}),isBusy:()=>S.busy||S.preparing,dropFile:node=>{const parent=S.entries.get(node.parent.id);if(parent)void recommendDroppedFiles([{handle:node.entry.handle,parent:parent.path,sourceContext:{root:S.root,scope:S.pinScope}}])},query:()=>$('search').value,selectFile:({entry,parent})=>selectMapFile(entry.handle,S.entries.get(parent.id)?.path),openFile:({entry})=>openMapFile(entry.handle),selectFolder:id=>{const n=S.entries.get(id);if(n)browseMap(n.path)}})
const tileViewport=document.createElement('div');tileViewport.id='folder-tiles';tileViewport.hidden=true;relationshipViewport.after(tileViewport)
const tileView=createFolderTiles({viewport:tileViewport,decorateFolder:(b,n)=>bindDrop(b,S.entries.get(n.id).path),decorateFile:(button,entry,parent)=>bindInternalDrag(button,{handle:entry.handle,parent:S.entries.get(parent.id).path,sourceContext:{root:S.root,scope:S.pinScope}}),getData:()=>columnView.data(),query:()=>$('search').value,selectFile:({entry,parent})=>selectMapFile(entry.handle,S.entries.get(parent.id)?.path),openFile:({entry})=>openMapFile(entry.handle),selectFolder:id=>{const n=S.entries.get(id);if(n)browseMap(n.path)}})
function setBrowseMode(mode,paint=true){dragAssist?.stop();if(mode!=='columns')workspace.placeTransfer(null);
  if(mode!=='graph')relationshipView.restoreWorkspace()
  browseMode=mode;$('tree').closest('.panel').querySelector('.heading h2').textContent=mode==='columns'?'탐색기':mode==='graph'?'관계 그래프':mode==='tiles'?'폴더 타일':'폴더 지도';localWrite('minfolder.browse-view.v2',mode)
  showWorkspaceView($('tree').closest('.panel'),mode,{map:$('tree'),columns:$('folder-explorer'),graph:relationshipViewport,tiles:tileViewport})
  for(const n of document.querySelectorAll('.map-controls,.map-gesture'))n.hidden=mode!=='map'
  $('view-columns').setAttribute('aria-pressed',String(mode==='columns'));$('view-map').setAttribute('aria-pressed',String(mode==='map'));$('view-graph').setAttribute('aria-pressed',String(mode==='graph'));$('view-tiles').setAttribute('aria-pressed',String(mode==='tiles'))
  if(paint)renderTree(true)
}
function remember(){localWrite(localKey(),{history:S.history,skip:S.skip});localWrite(pinKey(),S.pins)}
const protectedNames=new Set(['desktop.ini','thumbs.db','ehthumbs.db','.ds_store','$recycle.bin','system volume information'])
const lower=name=>String(name).normalize('NFKC').toLowerCase().trim()
function isExcluded(name,kind='file'){
  const k=lower(name)
  return protectedNames.has(k)||(kind==='file'&&k.startsWith('~$'))||S.skip.includes(k)
}
let savedHandle=null, connectionEpoch=0
const permission={mode:'readwrite'}
function workspaceDB(){
  return new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){reject(Error('IndexedDB 사용 불가'));return}
    const op=indexedDB.open('minfolder-local',1)
    op.onupgradeneeded=()=>op.result.createObjectStore('settings')
    op.onsuccess=()=>resolve(op.result)
    op.onerror=()=>reject(op.error)
    op.onblocked=()=>reject(Error('다른 탭에서 저장소 사용 중'))
  })
}
async function rememberHandle(handle){
  const db=await workspaceDB()
  try{
    await new Promise((resolve,reject)=>{
      const t=db.transaction('settings','readwrite')
      t.oncomplete=resolve
      t.onerror=()=>reject(t.error)
      t.onabort=()=>reject(t.error)
      t.objectStore('settings').put(handle,'workspace')
    })
  }finally{db.close()}
}
async function readHandle(){
  const db=await workspaceDB()
  try{
    return await new Promise((resolve,reject)=>{
      const q=db.transaction('settings','readonly').objectStore('settings').get('workspace')
      q.onsuccess=()=>resolve(q.result)
      q.onerror=()=>reject(q.error)
    })
  }finally{db.close()}
}
async function learningScope(handle){
  try{
    const db=await workspaceDB()
    try{
      const saved=await new Promise((resolve,reject)=>{const q=db.transaction('settings','readonly').objectStore('settings').get('learning-scopes');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})
      const scopes=Array.isArray(saved)?saved:[]
      for(const item of scopes)if(await handle.isSameEntry(item.handle))return {id:item.id,persistent:true}
      const id=crypto.randomUUID();scopes.push({id,handle})
      await new Promise((resolve,reject)=>{const t=db.transaction('settings','readwrite');t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);t.objectStore('settings').put(scopes.slice(-100),'learning-scopes')})
      return {id,persistent:true}
    }finally{db.close()}
  }catch{return {id:crypto.randomUUID(),persistent:false}}
}
function learningControls(){
  $('learn-approvals').checked=learning?.enabled??true
  $('learn-approvals').disabled=!learning||S.busy;$('clear-learning').disabled=!learning||S.busy
  $('learn-count').textContent=learning?`이 기준 폴더의 승인 기록 ${learning.count}건 · `+(S.learningPersistent?'이 브라우저에만 저장':'이번 연결에서만 사용'):'폴더를 연결하면 승인 기록을 사용할 수 있어요.'
}
function activate(h,scope){
  dragAssist?.stop();viewMemory.pause();sourceView.reset();S.pinScope=scope.id
  S.prepareToken=(S.prepareToken??0)+1;S.preparing=false;clearDropDraft();workspace.reset();feedback.reset();destinationPicker.close();fileSelection.reset();columnView.reset();relationshipView.reset();tileView.reset()
  undoEntries.clear();learning=createLearning({scope:'web:'+scope.id,onError:msg});S.learningPersistent=scope.persistent;learningControls()
  S.root=h;S.externalSource=null;mapZoom=10;S.sub=[];S.inbox=[];S.selected=null;S.queue=[];dragItem=null
  S.expanded=new Set([key([])]);S.folders=[];S.lookup.clear();S.filesByDir.clear();S.mapStatus=null
  const state=localRead(localKey(),{})
  const pins=localRead(pinKey(),state.pins??[]);S.pins=Array.isArray(pins)?pins.filter(safeFolderPath):[]
  S.history=Array.isArray(state.history)?state.history:[]
  S.skip=Array.isArray(state.skip)?state.skip:[]
  $('exclusions').value=S.skip.join(', ')
  $('workspace-name').textContent=h.name
  $('workspace').textContent='폴더 변경'
  $('restore-workspace').hidden=true
  viewMemory.begin('web:'+scope.id)
  msg(h.name+' 연결됨 · 상위 폴더부터 불러오는 중')
  render()
  void initializeMap()
}
async function connect(){
  if(!window.showDirectoryPicker){msg('이 브라우저에서는 폴더 연결을 지원하지 않아요. HTTPS의 Edge 또는 Chrome으로 열어 주세요.');return}
  const epoch=++connectionEpoch
  try{
    const h=await showDirectoryPicker({...permission,id:'minfolder-workspace'})
    if(epoch!==connectionEpoch)return
    const scope=await learningScope(h);if(epoch!==connectionEpoch)return
    savedHandle=h;activate(h,scope)
    try{await rememberHandle(h)}catch{if(epoch===connectionEpoch)msg('연결은 됐지만 브라우저가 연결 정보를 저장하지 못했어요. 다음 방문 때 다시 선택해 주세요.')}
  }catch(e){
    if(e.name!=='AbortError')msg('폴더 연결 실패 · 브라우저가 보호하는 위치라면 그 안의 작업용 폴더를 선택하세요. '+e.message)
  }
}
async function restoreWorkspace(){
  const epoch=connectionEpoch
  try{
    const h=await readHandle()
    if(!h||epoch!==connectionEpoch)return
    savedHandle=h
    const status=await h.queryPermission(permission)
    if(epoch!==connectionEpoch)return
    if(status==='granted'){const scope=await learningScope(h);if(epoch===connectionEpoch)activate(h,scope);return}
    $('workspace-name').textContent=h.name+' · 기억됨'
    $('restore-workspace').hidden=false
    msg('지난번 폴더를 기억하고 있어요. 브라우저 권한이 끝났다면 ‘기억한 폴더 열기’를 눌러 주세요.')
  }catch{}
}
async function requestSaved(){
  if(!savedHandle)return
  const epoch=++connectionEpoch
  try{
    const result=await savedHandle.requestPermission(permission)
    if(epoch!==connectionEpoch)return
    if(result==='granted'){const h=savedHandle,scope=await learningScope(h);if(epoch===connectionEpoch)activate(h,scope);return}
    msg('폴더 권한이 허용되지 않았어요. 다른 폴더를 선택하거나 브라우저에서 권한을 확인해 주세요.')
  }catch(e){msg('기억한 폴더를 열 수 없어요. 폴더를 다시 선택해 주세요. '+e.message)}
}
const PAGE=100, RAW_PAGE=240
const order=(a,b)=>a.localeCompare(b,'ko',{numeric:true})
function cacheNode(path,handle){
  const id=key(path)
  if(!S.entries.has(id))S.entries.set(id,{path,handle,children:[],files:[],iterator:null,done:false,loaded:false,denied:false,excluded:0,task:null,viewPage:0,listPage:0})
  return S.entries.get(id)
}
function syncIndex(){
  const entries=[...S.entries.values()].filter(n=>!n.denied)
  S.folders=entries.map(n=>n.path)
  S.lookup=new Map(S.folders.map(p=>[key(p),p]))
  S.filesByDir=new Map(entries.map(n=>[key(n.path),n.files.map(h=>h.name)]))
  S.inbox=sourceListing()?.files??[]
  S.mapStatus={fileCount:entries.reduce((n,x)=>n+x.files.length,0),
    excluded:entries.reduce((n,x)=>n+x.excluded,0),
    unreadable:S.entries.size-entries.length,limited:entries.some(n=>n.loaded&&!n.done)}
}
async function readFolder(path){
  const n=S.entries.get(key(path)), generation=S.scanId,started=performance.now()
  if(!n||n.done||n.denied)return n
  if(n.task)return n.task
  const finishRead=observeFolderRead(n,()=>{renderTree();if(!S.externalSource&&key(path)===key(S.sub))renderInbox()},()=>generation===S.scanId&&S.entries.get(key(path))===n)
  n.task=(async()=>{
    try{
      n.iterator??=n.handle.values()[Symbol.asyncIterator]()
      let count=0
      for(let raw=0;raw<RAW_PAGE&&count<PAGE;raw++){
        const {value:h,done}=await n.iterator.next()
        if(generation!==S.scanId||S.entries.get(key(path))!==n)return n
        if(done){n.done=true;break}
        if(isExcluded(h.name,h.kind)){n.excluded++;continue}
        if(h.kind==='directory'){
          const next=[...path,h.name]
          cacheNode(next,h);if(!n.children.some(p=>p.at(-1)===h.name))n.children.push(next);count++
        }else if(h.kind==='file'){n.files.push(h);count++}
      }
      n.loaded=true;n.files.sort((a,b)=>order(a.name,b.name))
      n.children.sort((a,b)=>order(a.at(-1),b.at(-1)))
      if(n.done&&n.priorChildren){
        const present=new Set(n.children.map(key))
        for(const prior of n.priorChildren)if(!present.has(key(prior)))forgetBranch(prior)
        n.priorChildren=null
      }
    }catch(e){
      if(generation!==S.scanId||S.entries.get(key(path))!==n)return n
      n.denied=true;n.error=e.message
      if(!path.length){
        S.mapStatus={error:e.message}
        msg('기준 폴더를 읽지 못했어요. 접근 권한을 확인하거나 다시 연결해 주세요.')
      }else msg(parts(S.root,path)+' · 접근할 수 없어 제외했어요.')
    }finally{
      finishRead();n.lastReadMs=performance.now()-started;n.task=null
      if(generation===S.scanId&&S.entries.get(key(path))===n){
        const rootError=!path.length&&n.denied&&S.mapStatus?.error
        syncIndex()
        if(rootError)S.mapStatus.error=rootError
        renderTree()
        if(!S.externalSource&&key(path)===key(S.sub))renderInbox();counts()
      }
    }
    return n
  })()
  return n.task
}
async function loadInbox(){
  const n=sourceListing()
  if(n&&!n.loaded)await readSource(S.sub)
  S.inbox=sourceListing()?.files??[]
  renderInbox()
}
async function initializeMap(){
  if(!S.root)return
  treeExpansion.cancel();S.initialExpanded=new Set();S.quickSuggestion=null;S.manualDestination=false;const gen=++S.scanId
  S.entries=new Map()
  S.selected=null;S.sub=[];S.inbox=[]
  S.expanded=new Set([key([])]);S.scanning=true;S.folders=[];S.lookup=new Map();S.filesByDir=new Map()
  const root=cacheNode([],S.root)
  await readFolder([])
  if(gen!==S.scanId)return
  if(!root.denied&&!viewMemory.hasSaved)await treeExpansion.expand(root,{depth:2,maxFolders:8,initial:true,current:()=>gen===S.scanId&&!S.busy&&!S.preparing})
  if(gen!==S.scanId)return
  S.scanning=false
  await viewMemory.restore(restoreNavigation)
  if(gen!==S.scanId)return
  render()
  reroute();void recommendSelection()
}
const within=(path,base)=>base.every((seg,i)=>path[i]===seg)
function forgetBranch(path){
  for(const n of S.entries.values()){
    if(within(n.path,path)){
      S.entries.delete(key(n.path));S.expanded.delete(key(n.path))
    }
  }
  if(S.selected&&within(S.selected,path))S.selected=path.slice(0,-1)
  if(within(S.sub,path))S.sub=path.slice(0,-1)
}
function invalidateTarget(rec){
  rec.target=null;rec.targetHandle=null;rec.auto=false;rec.failed=true;rec.checked=false
  rec.reason='저장 폴더가 바뀌었거나 접근할 수 없어요. 위치를 다시 골라 주세요.'
}
const branchRefreshes=new Map()
function refreshBranch(path){
 const id=S.scanId+':'+key(path)
 if(branchRefreshes.has(id))return branchRefreshes.get(id)
 const task=refreshBranchOnce(path).finally(()=>branchRefreshes.delete(id));branchRefreshes.set(id,task);return task
}
async function refreshBranchOnce(path){
  const root=S.root, gen=S.scanId, id=key(path)
  if(!root)return
  const prior=S.entries.get(id)
  if(prior?.task)await prior.task
  if(gen!==S.scanId||root!==S.root)return
  // Read only one page of this folder. Reuse all other branch caches.
  let handle
  const stopWaiting=prior?observeFolderRead(prior,renderTree,()=>gen===S.scanId):null
  if(prior){prior.refreshing=true;renderTree()}
  try{handle=await openDir(root,path)}
  catch(e){
    if(gen!==S.scanId)return
    if(path.length&&(e.name==='NotFoundError'||e.name==='TypeMismatchError')){
      forgetBranch(path)
      const parent=S.entries.get(key(path.slice(0,-1)))
      if(parent)parent.children=parent.children.filter(p=>key(p)!==id)
      for(const rec of S.queue)if(rec.target&&within(rec.target,path))invalidateTarget(rec)
      syncIndex();render()
    }else if(prior){prior.denied=true;prior.error=e.message}
    msg('이 폴더를 열 수 없어요. 연결 상태를 확인해 주세요.')
    return
  }finally{
    stopWaiting?.()
    if(prior)prior.refreshing=false
    if(gen===S.scanId)renderTree()
  }
  if(gen!==S.scanId)return
  let same=false
  if(prior?.handle?.isSameEntry){
    try{same=await prior.handle.isSameEntry(handle)}catch{}
    if(gen!==S.scanId)return
    if(!same){
      forgetBranch(path)
      for(const rec of S.queue)if(rec.target&&within(rec.target,path))invalidateTarget(rec)
    }
  }
  S.entries.delete(id)
  const n=cacheNode(path,handle)
  n.priorChildren=[...(prior?.children??[]),...(prior?.priorChildren??[])]
  // The old iterator has no pending read now. Release it without delaying the new listing.
  void prior?.iterator?.return?.().catch(()=>{})
  S.expanded.add(id)
  await readFolder(path)
  if(gen!==S.scanId)return
  if(n.denied&&same&&prior?.loaded){
    n.files=prior.files;n.children=prior.children;n.loaded=true
    syncIndex()
  }
  for(const rec of S.queue)if(rec.target&&!S.lookup.has(key(rec.target)))invalidateTarget(rec)
  render()
}
function expand(p){
  S.expanded.add(key(p));renderTree()
  const n=S.entries.get(key(p))
  if(n&&!n.loaded)void readFolder(p)
}
async function reveal(p,current=()=>true){
  const gen=S.scanId,root=S.root
  for(let i=0;i<=p.length;i++){
    const part=p.slice(0,i)
    if(part.some(n=>isExcluded(n,'directory'))||gen!==S.scanId||!current())return
    try{
      if(!S.entries.has(key(part))){
        const handle=await openDir(root,part)
        if(gen!==S.scanId)return
        cacheNode(part,handle)
        const parent=S.entries.get(key(part.slice(0,-1)))
        if(part.length&&parent&&!parent.children.some(p=>key(p)===key(part)))parent.children.push(part)
      }
    }
    catch{msg('폴더가 없어졌거나 접근할 수 없어요.');return}
    const n=await readFolder(part)
    if(!n||n.denied||gen!==S.scanId||!current())return
    S.expanded.add(key(part))
  }
  if(current())select(p)
}
async function loadBranch(path, maxPages=5){
  let n=S.entries.get(key(path))
  for(let i=0;n&&!n.done&&!n.denied&&i<maxPages;i++)n=await readFolder(path)
  return n
}
async function prepareSuggestion(rec){
  const gen=S.scanId
  const text=norm(rec.name)
  const projects=S.folders.find(p=>p.length===1&&isProjectRoot(p[0]))
  const accounting=S.folders.find(p=>p.length===1&&norm(p[0])==='공무및회계')
  if(accounting&&/하도급승낙|매입세금계산서|대금지급/u.test(text))await loadBranch(accounting)
  if(projects&&!/총괄장|정산현황|취합본/u.test(text)){
    const list=await loadBranch(projects)
    if(gen!==S.scanId)return
    if(list&&!list.done&&!list.denied){
      rec.reason='계약이 많아 추천 범위를 다 확인하지 못했어요. 지도에서 직접 골라 주세요.'
      renderQueue();return
    }
    const hits=matchingProjects(rec.name,S.folders)
    if(hits.length===1){
      const base=await loadBranch(hits[0])
      if(!base?.done&&!base?.denied){rec.reason='해당 계약의 폴더가 많아요. 저장 위치를 직접 골라 주세요.';renderQueue();return}
      if(gen!==S.scanId)return
      const subgroup=/작업절차서|작업심의|선번장/u.test(text)?'작업자료':/위험성평가|산안비/u.test(text)?'안전서류':''
      const branch=base?.children.find(p=>norm(p.at(-1))===subgroup)
      if(branch){const loaded=await loadBranch(branch);if(!loaded?.done&&!loaded?.denied){rec.reason='관련 폴더를 다 확인하지 못했어요. 저장 위치를 직접 골라 주세요.';renderQueue();return}}
    }
  }
  if(gen!==S.scanId||!activeSuggestion(rec)||!rec.auto||rec.failed)return
  const remembered=learning?.rememberedPath(rec.name)
  if(remembered)await restoreFolder(remembered,()=>gen===S.scanId&&activeSuggestion(rec)&&rec.auto&&!rec.failed,{left:32})
  if(gen!==S.scanId||!activeSuggestion(rec)||!rec.auto||rec.failed)return
  const p=suggest(rec);rec.target=p.path;rec.targetHandle=p.path&&S.entries.get(key(p.path))?.handle;rec.reason=p.reason;rec.origin=p.origin;rec.candidates=p.candidates
  renderQueue()
}
function reroute(){
  for(const q of S.queue){
    if(q.auto&&q.target===null&&!q.failed)void prepareSuggestion(q)
  }
}
function accepts(e){return Array.from(e.dataTransfer?.types||[]).some(t=>t==='Files'||t===dragMime&&!!dragItem)}
function bindDrop(node,requestedPath,stage){
  node.ondragover=e=>{
    const path=typeof requestedPath==='function'?requestedPath():requestedPath
    if(!accepts(e)||S.busy)return
    e.preventDefault();e.stopPropagation()
    e.dataTransfer.dropEffect=dragItem?'move':'copy'
    node.classList.add('hot')
    if(path)$('target').textContent='저장 위치 · '+parts(S.root,path)
  }
  node.ondragleave=e=>{if(!node.contains(e.relatedTarget))node.classList.remove('hot')}
  node.ondrop=async e=>{
    const path=typeof requestedPath==='function'?requestedPath():requestedPath
    if(!accepts(e)||S.busy)return
    e.preventDefault();e.stopPropagation();dragAssist.stop();node.classList.remove('hot')
    if(stage){
      const internal=e.dataTransfer.getData(dragMime)===String(dragSerial)&&dragItem
      const items=internal?(dragItem.items??[dragItem]):[]
      dragItem=null
      await stage(items,Array.from(e.dataTransfer.files))
      return
    }
    const internal=e.dataTransfer.getData(dragMime)===String(dragSerial)&&dragItem
    const items=internal?(dragItem.items??[dragItem]):[],files=internal?[]:Array.from(e.dataTransfer.files)
    dragItem=null
    if(path===null){
      if(internal)await Promise.all(items.map(f=>queueInternal(f.handle,f.parent,f.name,f.sourceContext)))
      else queueExternal(files)
      return
    }
    const root=S.root,ticket=++dropSequence,expanded=columnView.isExpanded()
    if(!root)return
    const records=await readDroppedRecords(items,files,path)
    if(!records.length||root!==S.root||ticket!==dropSequence||S.busy)return
    treeExpansion.cancel();S.quickSuggestion=null;S.manualDestination=true;S.selected=[...path];S.dropRecs=records
    S.explorerDrop=expanded?{records,path:[...path]}:null
    renderTree();renderTransfer()
    if(!expanded&&await approve(records,true)){clearDropDraft();renderTransfer()}
  }
}
function clearDropDraft(){dropSequence++;S.dropRecs=[];S.explorerDrop=null}
function explorerDropPath(){return S.explorerDrop&&S.explorerDrop.records===S.dropRecs?S.explorerDrop.path:null}

function updateZoomControls(ready=!!S.folders.length){
  $('zoom-level').textContent=mapZoom*10+'%'
  $('zoom-out').disabled=!ready||mapZoom<=5
  $('zoom-in').disabled=!ready||mapZoom>=16
}
function zoomMap(step, x, y){
  const viewport=$('tree'), graph=viewport.querySelector('.map-graph')
  const old=mapZoom, next=Math.max(5,Math.min(16,old+step))
  if(!graph||next===old)return
  x??=viewport.clientWidth/2;y??=viewport.clientHeight/2
  const left=(viewport.scrollLeft+x)*next/old-x
  const top=(viewport.scrollTop+y)*next/old-y
  mapZoom=next
  graph.setAttribute('data-zoom',mapZoom)
  viewport.scrollLeft=left;viewport.scrollTop=top
  updateZoomControls(true)
}
function endPan(e){
  if(!pan||e.pointerId!==pan.id)return
  const viewport=$('tree')
  pan=null
  viewport.classList.remove('is-panning')
  if(viewport.hasPointerCapture?.(e.pointerId))viewport.releasePointerCapture(e.pointerId)
}
function bindCamera(){
  const viewport=$('tree')
  $('map-fit').onclick=()=>fitSelectedRoute($('tree'),mapZoom,step=>zoomMap(step))
  $('zoom-out').onclick=()=>zoomMap(-1)
  $('zoom-in').onclick=()=>zoomMap(1)
  // Suppress native middle-button autoscroll only on the map.
  viewport.addEventListener('mousedown',e=>{if(e.button===1)e.preventDefault()})
  viewport.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault()})
  viewport.addEventListener('pointerdown',e=>{
    if(e.button!==1||!S.folders.length)return
    e.preventDefault()
    pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop}
    viewport.classList.add('is-panning')
    viewport.setPointerCapture?.(e.pointerId)
  })
  viewport.addEventListener('pointermove',e=>{
    if(!pan||e.pointerId!==pan.id)return
    if(!(e.buttons&4)){endPan(e);return}
    e.preventDefault();viewport.scrollLeft=pan.left+pan.x-e.clientX;viewport.scrollTop=pan.top+pan.y-e.clientY
  })
  for(const type of ['pointerup','pointercancel','lostpointercapture'])viewport.addEventListener(type,endPan)
}
function renderTree(immediate=false){viewMemory?.changed();const restoreViewport=rememberMapViewport($('tree'));$('browse-path').textContent='선택 폴더 · '+(S.root?parts(S.root,S.selected??[]):'폴더를 연결하세요.');$('browse-path').title=S.root?parts(S.root,S.selected??[]):'';renderPins();renderTransfer();
  $('use-folder').disabled=!S.root||S.selected===null||S.busy||S.preparing
  const ready=!!S.root && !!S.folders.length
  if(browseMode==='tiles'){tileView.render();return}
  if(browseMode==='graph'){immediate===true?relationshipView.render():relationshipView.requestRender();return}
  if(browseMode==='columns'){columnView.render();renderPins();$('map-hint').textContent='열을 따라 폴더를 여세요. 검색은 불러온 이름만 대상으로 하며 초성·여러 낱말을 지원해요.';return}
  for(const id of ['map-expand','map-collapse','map-collapse-selected','show-files'])$(id).disabled=!ready
  updateZoomControls(ready)
  if(!ready){
    const hint=S.mapStatus?.error?'저장 폴더에 접근할 수 없어요. 저장 폴더를 다시 연결해 주세요.':(S.root?'저장 폴더를 읽고 있어요.':'저장 폴더를 연결하면 실제 폴더 구조가 여기에 나타나요.')
    $('map-hint').textContent=hint
    empty($('tree'),hint);if(S.root&&S.entries.get(key([]))?.denied)$('tree').append(button('기준 폴더 다시 읽기',()=>refreshBranch([])));$('target').textContent='';renderPins();return
  }
  const q=$('search').value.trim()
  const showFiles=$('show-files').checked
  const m=S.mapStatus
  $('map-hint').textContent='폴더 '+(S.folders.length-1)+'개 · 파일 '+m.fileCount+'개'+(m.limited?' · 큰 폴더는 더 보기로 추가 표시':'')+(m.excluded?' · 규칙으로 제외 '+m.excluded+'개':'')+(m.unreadable?' · 접근 불가 제외 '+m.unreadable+'개':'')+(S.scanning?' · 하위 폴더 읽는 중':'')+' · 파일을 폴더 상자에 놓으면 승인 목록으로 보내요.'
  const branches=new Map()
  for(const [id,n] of S.entries)branches.set(id,n.children.filter(p=>S.entries.has(key(p))))
  const fileMatch=name=>matchesName(name,$('search').value)
  const inSearch=new Set()
  if(q){
    for(const p of S.folders){
      if(p.some(n=>matchesName(n,$('search').value)) || (showFiles&&(S.filesByDir.get(key(p))||[]).some(fileMatch))){
        for(let n=0;n<=p.length;n++)inSearch.add(key(p.slice(0,n)))
      }
    }
    if(matchesName(S.root.name,$('search').value))for(const p of S.folders)inSearch.add(key(p))
  }
  let remaining=420
  function makeNode(p){
    remaining--
    const id=key(p)
    const nodes=(branches.get(id)||[]).filter(child=>!q||inSearch.has(key(child)))
    const matchingFolder=!q||matchesName(S.root.name,$('search').value)||p.some(n=>matchesName(n,$('search').value))
    const files=showFiles?(S.filesByDir.get(id)||[]).filter(name=>matchingFolder||fileMatch(name)):[]
    const record=S.entries.get(id)
    const more=record&&!record.done&&!record.denied
    const hasChildren=!!(nodes.length||files.length||more||record?.denied)
    const opened=!!q||S.expanded.has(id)
    const branch=el('div',null,'map-node')
    const card=el('div',null,'map-folder')
    card.dataset.folder=id
    card.classList.toggle('selected',S.selected!==null&&id===key(S.selected))
    card.classList.toggle('is-source',!S.externalSource&&id===key(S.sub))
    card.classList.toggle('is-destination',S.selected!==null&&id===key(S.selected)&&(S.externalSource||id!==key(S.sub)))
    branch.classList.toggle('on-route',S.selected!==null&&p.every((v,i)=>S.selected[i]===v))
    const folder=button('',()=>browseMap(p))
    folder.append(el('span',p.at(-1)||S.root.name,'map-folder-label'))
    folder.className='map-name'
    folder.title=parts(S.root,p)
    card.append(folder)
    if((!S.externalSource&&id===key(S.sub))||S.selected!==null&&id===key(S.selected))card.append(el('small',!S.externalSource&&id===key(S.sub)?'원본':'목적지','map-role'))
    if(hasChildren){
      const toggle=button(opened?'−':'+',()=>{treeExpansion.cancel();S.quickSuggestion=null;for(let i=0;i<=p.length;i++)S.initialExpanded?.delete(key(p.slice(0,i)));
        if(q)$('search').value=''
        if(opened){S.expanded.delete(id);renderTree()}else expand(p)
      })
      toggle.className='map-toggle'
      toggle.setAttribute('aria-label',opened?'하위 항목 접기':'하위 항목 펼치기')
      toggle.setAttribute('aria-expanded',opened)
      card.append(toggle)
    }
    folderReadBadge(card,{loading:!!record?.task,slow:!!record?.readSlow,error:record?.denied?(record.error||'접근 권한이나 연결을 확인해 주세요.'):'',retry:()=>{if(!S.busy&&!S.preparing)void refreshBranch(p)},busy:S.busy||S.preparing});bindDrop(card,p)
    branch.append(card)
    if(opened&&hasChildren){
      const childList=el('div',null,'map-children')
      const items=[...nodes.map(path=>({path})),...files.map(name=>({name}))]
      const offset=(record?.viewPage??0)*PAGE
      for(const item of items.slice(offset,offset+PAGE)){
        if(remaining<=0)break
        if(item.path){childList.append(makeNode(item.path));continue}
        remaining--
        const fileBranch=el('div',null,'map-node')
        const file=button(item.name,()=>{});const handle=record?.files.find(h=>h.name===item.name);bindFileActivation(file,{select:()=>selectMapFile(handle,p),open:()=>handle&&openMapFile(handle),available:()=>!S.busy&&!S.preparing})
        file.className='map-file';file.title=parts(S.root,[...p,item.name])+' · 더블클릭 또는 Enter 열기 · 끌어서 이동'
        bindInternalDrag(file,{name:item.name,parent:p,sourceContext:{root:S.root,scope:S.pinScope}})
        fileBranch.append(file);childList.append(fileBranch)
      }
      if(offset>0){
        const prev=el('div',null,'map-node')
        prev.append(button('이전 100개',()=>{record.viewPage--;renderTree()}));childList.append(prev)
      }
      if(more||items.length>offset+PAGE){
        const b=button(record.task?'읽는 중…':'다음 항목 불러오기',async()=>{
          if(items.length<=offset+PAGE&&more)await readFolder(p)
          const now=record.children.length+(showFiles?record.files.length:0)
          if(!q&&now>offset+PAGE||q&&items.length>offset+PAGE)record.viewPage++
          renderTree()
        })
        b.disabled=!!record.task
        const next=el('div',null,'map-node');next.append(b);childList.append(next)
      }
      branch.append(childList)
    }
    return branch
  }
  if(q&&!inSearch.size)empty($('tree'),'검색 결과가 없어요.')
  else{
    const board=el('div',null,'map-graph')
    board.setAttribute('data-zoom',mapZoom)
    board.append(makeNode([]))
    if(remaining<=0)board.append(el('p','표시할 항목이 많아요. 다른 가지를 접거나 검색해서 범위를 줄여 주세요.','hint'))
    const retained=dragItem?.source?.closest('.map-graph')
    if(retained&&$('tree').contains(retained)){
      retained.classList.add('drag-source-retained');retained.setAttribute('aria-hidden','true');for(const card of retained.querySelectorAll('.map-folder'))card.classList.remove('map-folder')
      for(const child of [...$('tree').children])if(child!==retained)child.remove();$('tree').append(board)
    }else $('tree').replaceChildren(board)
    layoutFolderMap(board);restoreViewport()
  }
  $('target').textContent=S.selected?'선택한 폴더 · '+parts(S.root,S.selected):''
  renderPins()
}
function browseMap(p){if(S.busy||S.preparing)return;navigation?.visit(key(p));treeExpansion.cancel();S.manualDestination=true;S.quickSuggestion=null;select(p);revealMapFolder($('tree'),key(p))}
function select(p){
  S.selected=p
  for(let i=0;i<p.length;i++)S.expanded.add(key(p.slice(0,i)))
  renderTree()
  const n=S.entries.get(key(p));if(n&&!n.loaded)void readFolder(p)
}
function selectMapFile(file,path){
 if(!file||!path||S.busy||S.preparing)return
 const changed=!!S.externalSource||key(S.sub)!==key(path)
 if(changed){S.externalSource=null;S.sub=[...path];S.inbox=S.entries.get(key(path))?.files??[];fileSelection.reset();sourceView.reset();renderInbox()}
 clearDropDraft();S.manualDestination=false
 if(S.checked.size!==1||!S.checked.has(fileId(file))){fileSelection.reset();fileSelection.toggle(fileId(file),true)}else {renderTransfer();void recommendSelection()}
}
function useSource(p){if(!S.root||S.busy)return;S.externalSource=null;S.prepareToken=(S.prepareToken??0)+1;S.preparing=false;clearDropDraft();fileSelection.reset();S.sub=[...p];S.inbox=[];renderInbox();void loadInbox()}
function renderPins(){
 const box=$('pins'),selected=S.selected!==null,pinned=selected&&S.pins.some(p=>key(p)===key(S.selected))
 $('pin').disabled=!selected||S.busy;$('pin').textContent=pinned?'선택 폴더 고정 해제':'선택 폴더 고정'
 for(const button of box.querySelectorAll('button'))button.disabled=S.busy||S.preparing
 const signature=JSON.stringify([S.pinScope,S.pins]);if(box.dataset.paths===signature)return;box.dataset.paths=signature;box.replaceChildren()
 for(const p of S.pins.filter(safeFolderPath)){
  if(p.some(n=>isExcluded(n,'directory')))continue
  const b=button(pinLabel(p,S.root.name),async()=>{if(S.busy||S.preparing)return;treeExpansion.cancel();S.quickSuggestion=null;S.manualDestination=true;$('search').value='';await reveal(p);revealMapFolder($('tree'),key(p))})
  b.title=parts(S.root,p);b.disabled=S.busy||S.preparing;box.append(withPinRemoval(b,()=>{S.pins=S.pins.filter(path=>key(path)!==key(p));remember();renderPins()},()=>S.busy||S.preparing))
 }
}
async function restoreFolder(path,current,budget,nearest=false){
 if(!safeFolderPath(path)||path.some(n=>isExcluded(n,'directory')))return null
 for(let i=0;i<=path.length;i++){
  if(!current())return null
  const part=path.slice(0,i);let node=S.entries.get(key(part))
  if(!node){
   const parent=S.entries.get(key(part.slice(0,-1)));if(!parent||budget.left<=0)return nearest?parent:null
   try{budget.left--;const handle=await parent.handle.getDirectoryHandle(part.at(-1));if(!current())return null;node=cacheNode(part,handle);if(!parent.children.some(p=>key(p)===key(part)))parent.children.push(part)}catch{return current()&&nearest?parent:null}
  }
  if(nearest&&i===path.length){if(!node.loaded&&!node.denied)void readFolder(part);return node}
  if(!node.loaded&&budget.left>0){budget.left--;await readFolder(part)}
  if(!current()||node.denied)return null
 }
 return S.entries.get(key(path))
}
async function restoreNavigation(saved,current){
 const budget={left:48}
 const restorePanes=saved.panes?.folders.length>1
 if(restorePanes)columnView.restore({folders:saved.panes.folders.map(()=>null),active:saved.panes.active})
 const paneTasks=restorePanes?saved.panes.folders.map(async(path,i)=>{
  const node=await restoreFolder(path,current,{left:48},true)
  if(current())columnView.restoreFolder(i,node?key(node.path):null)
 }):[]
 const [source,selected]=await Promise.all([ restoreFolder(saved.source,current,{left:48}), restoreFolder(saved.selected,current,{left:48}) ])
 for(const path of saved.expanded){if(!current())return;await restoreFolder(path,current,budget)}
 if(!current())return
 S.expanded=new Set(saved.expanded.filter(p=>S.entries.has(key(p))).map(key));S.initialExpanded?.clear()
 if(source){S.sub=source.path;S.inbox=source.files}if(selected){S.selected=selected.path;S.manualDestination=selected.path.length>0}
 mapZoom=saved.camera.zoom;render();$('tree').scrollLeft=saved.camera.left;$('tree').scrollTop=saved.camera.top;$('inbox').scrollTop=saved.filesTop
 if(!source||!selected)msg('일부 이전 폴더를 찾지 못해 접근 가능한 위치부터 표시했어요.')
 await Promise.all(paneTasks)
}

function currentSource(){return S.externalSource?{root:S.externalSource.root,scope:S.externalSource.scope}:{root:S.root,scope:S.pinScope}}
function sourceListing(path=S.sub){return (S.externalSource?.nodes??S.entries).get(key(path))}
function sameDestination(rec,path){return rec.kind==='move'&&(rec.sourceScope??S.pinScope)===S.pinScope&&key(rec.parent)===key(path)}
const sourceConnect=button('원본 폴더 변경',chooseSource);sourceConnect.id='source-connect';$('in-path').closest('.source-location').append(sourceConnect)
async function chooseSource(){
 if(!S.root||S.busy||S.preparing||dragItem)return
 const target=S.root
 try{
  const root=await showDirectoryPicker({mode:'readwrite',id:'minfolder-source'});if(target!==S.root||S.busy||S.preparing)return
  const inside=await S.root.isSameEntry(root)?[]:await S.root.resolve(root)
  if(inside!==null){await restoreFolder(inside,()=>target===S.root,{left:48});if(target===S.root)useSource(inside);return}
  if(await root.resolve(S.root)!==null){msg('원본은 지도 기준 폴더와 분리된 폴더를 선택해 주세요.');return}
  const scope=await learningScope(root);if(target!==S.root)return
  const node={path:[],handle:root,children:[],files:[],iterator:null,done:false,loaded:false,denied:false,task:null,listPage:0}
  S.externalSource={root,scope:scope.id,nodes:new Map([[key([]),node]])};S.sub=[];S.inbox=[];clearDropDraft();fileSelection.reset();sourceView.reset();render();await readSource([])
  if(target===S.root)msg('원본 폴더를 연결했어요. 지도와 이동할 폴더는 유지됩니다.')
 }catch(e){if(e.name!=='AbortError')msg('원본 폴더를 연결하지 못했어요. '+e.message)}
}
async function readSource(path,reset=false){
 const session=S.externalSource;if(!session)return readFolder(path)
 const node=session.nodes.get(key(path));if(!node)return
 if(node.task){await node.task;if(S.externalSource!==session)return;return reset?readSource(path,true):node}
 if(reset){node.iterator=null;node.files=[];node.children=[];node.done=false;node.loaded=false;node.denied=false;node.listPage=0}
 if(node.done||node.denied)return node
 const finishRead=observeFolderRead(node,renderInbox,()=>S.externalSource===session)
 node.task=(async()=>{
  try{
   node.iterator??=node.handle.values()[Symbol.asyncIterator]();let count=0
   for(let raw=0;raw<RAW_PAGE&&count<PAGE;raw++){
    const {value:entry,done}=await node.iterator.next();if(S.externalSource!==session)return
    if(done){node.done=true;break}if(isExcluded(entry.name,entry.kind))continue;count++
    if(entry.kind==='file')node.files.push(entry)
    else if(entry.kind==='directory'){const next=[...path,entry.name];node.children.push(next);if(!session.nodes.has(key(next)))session.nodes.set(key(next),{path:next,handle:entry,children:[],files:[],iterator:null,done:false,loaded:false,denied:false,task:null,listPage:0})}
   }
   node.loaded=true;node.files.sort((a,b)=>order(a.name,b.name));node.children.sort((a,b)=>order(a.at(-1),b.at(-1)))
  }catch(e){node.denied=true;msg('원본 폴더를 읽지 못했어요. '+e.message)}finally{finishRead();node.task=null;if(S.externalSource===session){S.inbox=sourceListing()?.files??[];renderInbox();counts()}}
  return node
 })();return node.task
}
function useExternalSource(path){if(!S.externalSource||S.busy||S.preparing)return;clearDropDraft();fileSelection.reset();S.sub=[...path];S.inbox=sourceListing()?.files??[];renderInbox();void readSource(path)}

function inboxPage(){
  const listing=sourceListing()
  if(!listing||listing.denied)return []
  const start=listing.listPage*PAGE
  const filtered=sourceView.options().query||sourceView.options().type!=='all',folders=filtered?[]:listing.children.map(path=>({kind:'directory',path}))
  return [...folders,...sourceView.files(listing.files)].slice(start,start+PAGE)
}
let renderedInbox=null
function renderInbox(){
  if(dragItem)return
  const sourceKey=currentSource().scope+':'+key(S.sub),sameSource=renderedInbox===sourceKey,scroll=sameSource?$('inbox').scrollTop:0,active=document.activeElement,focus=sameSource&&$('inbox').contains(active)?{check:active.dataset.fileId,open:active.dataset.openFile}:null;renderedInbox=sourceKey
  sourceView.source(S.root?currentSource().scope+':'+sourceKey:null);const current=sourceListing();if(current?.loaded&&!current.denied)S.inbox=current.files
  fileSelection.prune();reflectFileSelection()
  $('in-count').textContent=(sourceView.options().query||sourceView.options().type!=='all'?sourceView.files(S.inbox).length+' / ':'')+S.inbox.filter(h=>h.kind==='file').length
  $('in-all').disabled=S.busy||S.preparing||!S.checked.size||!S.root
  $('in-path').textContent=S.root?parts(currentSource().root,S.sub):'';sourceConnect.disabled=!S.root||S.busy||S.preparing
  $('in-back').hidden=!S.sub.length
  $('in-back').disabled=S.busy
  if(!S.root){empty($('inbox'),'기준 폴더를 연결하면 여기에서 파일을 선택하고 이동할 수 있어요.');return}
  if(sourceListing()?.denied){empty($('inbox'),'원본 폴더를 읽지 못했어요. 연결과 권한을 확인해 주세요.');$('inbox').append(button('다시 읽기',()=>S.externalSource?readSource(S.sub,true):refreshBranch(S.sub)));return}
  if(!sourceListing()?.loaded){empty($('inbox'),sourceListing()?.readSlow?'원본 폴더 응답 대기 중 · 다른 가지는 계속 탐색할 수 있어요.':'선택한 폴더를 읽는 중이에요.');return}
  const frag=document.createDocumentFragment()
  if(sourceView.compact())frag.append(sourceView.heading())
  const listing=sourceListing()
  for(const item of inboxPage()){
    const row=el('div',null,'entry')
    if(item.kind==='directory'){
      const b=button('열기',()=>S.externalSource?useExternalSource(item.path):useSource(item.path))
      b.disabled=S.busy;row.append(el('span',item.path.at(-1)),b)
    }else{
      const path=[...S.sub],b=button('이동 대기에 추가',()=>queueInternal(item,path));b.disabled=S.busy
      const check=el('input');check.type='checkbox';check.dataset.fileId=fileId(item);check.checked=S.checked.has(fileId(item));check.disabled=S.busy;check.setAttribute('aria-label',item.name+' 선택');check.onclick=e=>fileSelection.toggle(fileId(item),check.checked,e.shiftKey)
      row.classList.toggle('selected',check.checked);const name=button(item.name,()=>{});bindFileActivation(name,{select:e=>{if(!S.checked.has(fileId(item))||e.shiftKey)fileSelection.toggle(fileId(item),true,e.shiftKey)},open:()=>openSourceFile(item),available:()=>!S.busy&&!S.preparing});name.dataset.fileType=fileType(item.name);name.dataset.openFile=fileId(item);name.className='source-file-name';name.title=item.name;name.textContent='';name.append(el('span',item.name,'source-file-title'));if(sourceView.compact()){const date=el('small',sourceView.modified(item)===null?'—':sourceView.dateLabel(item),'file-modified'),size=el('small',sourceView.sizeLabel(item),'file-size');date.title='웹 파일 정보는 최근 수정순을 선택하면 확인해요.';name.append(date,size)}else if(sourceView.options().sort==='modified'){const date=el('small',sourceView.dateLabel(item),'source-file-meta');name.append(date)}
      bindInternalDrag(row,{handle:item,parent:path,sourceContext:currentSource()});row.append(check,name,b)
    }
    frag.append(row)
  }
  if(!inboxPage().length&&listing?.files.length&&(sourceView.options().query||sourceView.options().type!=='all'))sourceView.empty(frag)
  const filtered=sourceView.options().query||sourceView.options().type!=='all',total=sourceView.files(listing?.files??[]).length+(filtered?0:listing?.children.length??0)
  if(listing?.listPage>0)frag.append(button('이전 100개',()=>{listing.listPage--;renderInbox()}))
  if(listing&&!listing.denied&&(!listing.done||total>(listing.listPage+1)*PAGE)){
    const more=button('다음 항목 불러오기',async()=>{
      if(total<=(listing.listPage+1)*PAGE&&!listing.done)await readSource(listing.path)
      const now=sourceView.files(listing.files).length+(filtered?0:listing.children.length);if(now>(listing.listPage+1)*PAGE)listing.listPage++
      renderInbox()
    });more.disabled=S.busy;frag.append(more)
  }
  if(!listing?.files.length&&!listing?.children.length&&listing?.done)frag.append(el('p','이 폴더에는 항목이 없어요.','empty'))
  $('inbox').replaceChildren(frag);$('inbox').scrollTop=scroll;if(focus){const selector=focus.check?'[data-file-id]':'[data-open-file]';[...$('inbox').querySelectorAll(selector)].find(n=>focus.check?n.dataset.fileId===focus.check:n.dataset.openFile===focus.open)?.focus({preventScroll:true})}
}
function bindInternalDrag(node,item){
  node.draggable=!S.busy
  node.ondragstart=e=>{
    if(S.busy||!S.root){e.preventDefault();return}
    const name=item.handle?.name??item.name
    const context=item.sourceContext??{root:S.root,scope:S.pinScope},items=context.scope===currentSource().scope&&key(item.parent)===key(S.sub)&&S.checked.has(key([...item.parent,name]))?S.inbox.filter(h=>S.checked.has(fileId(h))).map(handle=>({handle,parent:[...S.sub],sourceContext:context})):[{...item,sourceContext:context}]
    dragItem={...item,items,source:node};dragSerial++
    e.dataTransfer.setData(dragMime,String(dragSerial));e.dataTransfer.effectAllowed='move'
  }
  node.ondragend=()=>{dragItem=null;dragAssist.stop({resetNativeScroll:true});renderTree();renderInbox()}
}
function activeSuggestion(rec){return S.queue.includes(rec)||S.quickSuggestion===rec}
async function recommendDroppedFiles(items,files=[]){
 if(!S.root||S.busy||S.preparing)return
 treeExpansion.cancel();S.preparing=true;S.quickSuggestion=null;S.manualDestination=false
 const root=S.root
 try{
  const records=await readDroppedRecords(items,files,null)
  if(S.root!==root)return
  S.dropRecs=records
  if(!S.dropRecs.length)return
  fileSelection.reset();S.selected=null;reflectFileSelection();renderTree();renderQueue()
 }finally{if(S.root===root)S.preparing=false}
 if(S.root!==root)return
 renderInbox();renderTree();renderQueue()
 if(S.dropRecs.length===1)await recommendSelection(S.dropRecs[0])
 else if(S.dropRecs.length)msg('파일 '+S.dropRecs.length+'개를 받았어요. 공통 목적지를 직접 고르세요.')
}
async function recommendSelection(droppedRecord){
 S.quickSuggestion=null
 if(!S.root||S.busy||S.preparing||(!droppedRecord&&S.scanning)||(!droppedRecord&&S.checked.size!==1)||S.manualDestination)return
 const handle=S.inbox.find(f=>S.checked.has(fileId(f)));if(!handle&&!droppedRecord)return
 const context=currentSource(),rec={...(droppedRecord??{kind:'move',name:handle.name,handle,parent:[...S.sub],sourceRoot:context.root,sourceScope:context.scope}),auto:true,target:null,pending:true},gen=S.scanId
 S.quickSuggestion=rec;renderTransfer();await prepareSuggestion(rec)
 if(S.quickSuggestion!==rec||gen!==S.scanId||S.busy||S.preparing)return
 if(rec.target!==null){for(const id of S.initialExpanded??[]){const node=S.entries.get(id);if(node&&!within(rec.target,node.path))S.expanded.delete(id)}await reveal(rec.target,()=>S.quickSuggestion===rec&&gen===S.scanId&&!S.busy&&!S.preparing);if(S.quickSuggestion===rec&&gen===S.scanId){revealMapFolder($('tree'),key(rec.target));rec.pending=false;renderTransfer();msg('파일명 추천 · '+parts(S.root,rec.target)+' · 확인 후 이동하세요.')}}
 else{rec.pending=false;S.selected=null;renderTree();msg('이동할 폴더를 선택하세요.')}
}
function openMapFile(handle){if(S.busy||S.preparing)return;const root=S.root;void openWebFile(handle,{report:msg,valid:()=>S.root===root&&!S.busy&&!S.preparing})}
function openSourceFile(handle){if(S.busy||S.preparing)return;const context=currentSource(),root=S.root;void openWebFile(handle,{report:msg,valid:()=>S.root===root&&currentSource().scope===context.scope&&!S.busy&&!S.preparing})}
function suggest(rec){
  const p=learning?.predict(rec.name,S.folders)??predict(rec.name,S.folders)
  if(p.path&&sameDestination(rec,p.path))return {path:null,reason:'이미 추천 위치에 있는 파일이에요. 다른 폴더를 고르면 이동할 수 있어요.'}
  return p
}
function sameRecordedMove(record,other){
 return record.kind==='move'&&other.kind==='move'&&record.name===other.name&&
  (record.sourceScope??S.pinScope)===(other.sourceScope??S.pinScope)&&key(record.parent)===key(other.parent)
}
function createTransferRecord(record,path){
 return {...record,id:++sequence,target:path,targetHandle:path&&S.entries.get(key(path))?.handle,auto:false,checked:true}
}
function add(rec){
  const existing=S.queue.find(other=>sameRecordedMove(rec,other))
  if(existing)return existing
  const candidate=createTransferRecord(rec,null)
  candidate.auto=true;candidate.reason='관련 폴더 확인 중…'
  S.queue.push(candidate)
  if(!S.scanning)void prepareSuggestion(candidate)
  return candidate
}
async function readMoveRecord(handle,parent,name,context=currentSource()){
  if(!S.root||S.busy||isExcluded(handle?.name??name)||parent.some(n=>isExcluded(n,'directory')))return
  try {
    const targetRoot=S.root
    if(!handle)handle=await (await openDir(context.root,parent)).getFileHandle(name)
    const file=await handle.getFile()
    if(targetRoot!==S.root||S.busy)return
    return {sourceRoot:context.root,sourceScope:context.scope,kind:'move',name:file.name,handle,parent,size:file.size,modified:file.lastModified}
  }catch(e){msg('파일을 읽지 못했어요. '+e.message)}
}
async function readDroppedRecords(items,files,path){
 const records=(await Promise.all(items.map(item=>readMoveRecord(item.handle,item.parent,item.name,item.sourceContext)))).filter(Boolean)
 for(const file of files)if(!isExcluded(file.name))records.push({kind:'copy',name:file.name,file})
 return records.filter(record=>path===null||!sameDestination(record,path)).map(record=>createTransferRecord(record,path))
}
async function queueInternal(handle,parent,name,context=currentSource()){
  const record=await readMoveRecord(handle,parent,name,context)
  if(!record)return
  add(record)
  tab(false);renderQueue();workspace.openReview()
}
function queueExternal(files){
  if(!S.root){msg('먼저 기준 폴더를 연결해 주세요.');return}
  if(S.busy||!files.length)return
  for(const file of files)if(!isExcluded(file.name))add({kind:'copy',name:file.name,file})
  tab(false);renderQueue()
  msg('탐색기에서 가져온 파일은 승인 후 복사해요. 원본은 그대로예요.');workspace.openReview()
}
function eligible(q){return !!q.targetHandle&&q.target!==null&&S.lookup.has(key(q.target))&&!q.target.some(n=>isExcluded(n,'directory'))&&!isExcluded(q.name)}
function ready(){return S.queue.filter(q=>!q.failed&&q.checked&&eligible(q))}
function renderTransfer(){
 const pending=S.dropRecs??[],n=pending.length||S.checked.size,dropPath=explorerDropPath(),path=dropPath??S.selected,listing=path!==null?S.entries.get(key(path)):null
 const record=S.quickSuggestion,recommendation=transferRecommendation({count:n,manual:!!dropPath||S.manualDestination,dropped:!!dropPath,record,matches:record?.target!=null&&key(record.target)===key(path??[]),resolve:p=>S.entries.has(key(p))?{name:p.at(-1)||S.root.name,path:parts(S.root,p),choose:()=>{$('search').value='';browseMap(p);navigation?.focus(key(p))}}:null})
 const valid=!!S.root&&path!==null&&n>0&&(!record||dropPath||S.manualDestination||!record.pending&&record.target!==null&&key(record.target)===key(path))&&(pending.length?pending.every(r=>!sameDestination(r,path)):S.externalSource||key(S.sub)!==key(path))
 workspace.render({recommendation,showFileNames:pending.length>0,count:n,path:S.root&&path!==null?parts(S.root,path):'',label:path!==null?(path.join(' › ')||S.root?.name):'',valid,operation:pending.length&&pending.every(r=>r.kind==='copy')?'복사':'이동',queued:S.queue.length,names:pending.length?pending.map(r=>r.name):S.inbox.filter(h=>S.checked.has(fileId(h))).map(h=>h.name),origins:pending.length?[...new Set(pending.map(r=>r.kind==='move'?parts(r.sourceRoot??S.root,r.parent):'외부에서 추가한 파일'))]:n?[parts(currentSource().root,S.sub)]:[],destinationState:dropPath||S.manualDestination?'confirmed':record?.target?'suggested':'browse',preview:listing?{id:'folder:'+key(path),entries:[...listing.children.map(p=>({name:p.at(-1),kind:'directory',path:p})),...listing.files],loading:!!listing.task,slow:!!listing.readSlow,error:listing.denied?'접근 권한이나 연결 상태를 확인하세요.':'',done:listing.done,navigate:e=>browseMap(e.path),openFile:openMapFile,more:()=>readFolder(path),retry:()=>refreshBranch(path)}:null})
}
async function moveSelected(){
 const dropPath=explorerDropPath(),target=dropPath??S.selected
 if(S.busy||S.preparing||!S.root||target===null||S.quickSuggestion?.pending&&!S.manualDestination&&!dropPath)return
 const context=currentSource(),root=S.root,path=[...target],source=[...S.sub],files=S.inbox.filter(h=>S.checked.has(fileId(h)))
 let records=S.dropRecs??[]
 if(!records.length&&(!files.length||!S.externalSource&&key(source)===key(path)))return
 if(!records.length){
  S.preparing=true;renderTransfer()
  try{records=await readDroppedRecords(files.map(handle=>({handle,parent:source,sourceContext:context})),[],path)}finally{S.preparing=false;renderTransfer()}
  if(root!==S.root||context.scope!==currentSource().scope||key(source)!==key(S.sub)||key(path)!==key(S.selected))return
 }
 for(const q of records){q.target=path;q.targetHandle=S.entries.get(key(path))?.handle;q.auto=false;q.checked=true;q.failed=false}
 if(await approve(records,true)){clearDropDraft();renderTransfer()}
}
function counts(){renderTransfer();
  const r=ready(), moves=r.filter(q=>q.kind==='move').length
  $('summary').textContent=r.length ? '승인 대상 '+r.length+'건 · 이동 '+moves+' / 복사 '+(r.length-moves) : '위치가 정해진 항목을 선택하세요.'
  $('approve').disabled=S.busy||S.preparing||!r.length
  const hidden=reviewView.hiddenSelected();if(hidden)$('summary').textContent+=` · 숨겨진 선택 ${hidden}건`
  $('approve').textContent=`${r.length}개 파일 `+(moves&&moves<r.length?'이동·복사':r.length&&!moves?'복사':'이동')+' 검토'
}
const reviewView=createReviewView({container:$('queue'),filters:$('review-filters'),readyLabel:'위치 지정됨',onPick:pickTarget,onRetry:id=>{const q=S.queue.find(q=>q.id===id);if(q){q.failed=false;q.checked=eligible(q);renderQueue()}},isBusy:()=>S.busy,
  onFilter:()=>counts(),
  records:()=>S.queue.map(q=>{
    const choices=S.folders;if(q.target!==null&&!choices.some(p=>key(p)===key(q.target)))choices.push(q.target)
    return {id:q.id,name:q.name,source:q.kind==='copy'?'탐색기에서 추가 · 원본 유지 / '+q.name:parts(q.sourceRoot??S.root,q.parent??[])+' / '+q.name,operation:q.kind==='move'?'이동':'복사',checked:q.checked,target:q.target!==null?'folder:'+key(q.target):'',valid:eligible(q),failed:q.failed,reason:q.reason,recommended:q.auto&&q.target!==null,
      targets:choices.filter(p=>!sameDestination(q,p)).map(p=>({id:'folder:'+key(p),label:p.slice(-2).join(' / ')||S.root.name,path:parts(S.root,p)}))}
  }),
  onCheck:(id,value)=>{const q=S.queue.find(q=>q.id===id);if(q)q.checked=value;counts()},
  onTarget:(id,value)=>{const q=S.queue.find(q=>q.id===id);if(q){q.target=value.startsWith('folder:')?S.lookup.get(value.slice(7))??null:null;q.targetHandle=q.target&&S.entries.get(key(q.target))?.handle;q.checked=q.target!==null;q.auto=false;q.failed=false;q.reason='직접 선택한 위치예요.';renderQueue()}},
  onRemove:id=>{S.queue=S.queue.filter(q=>q.id!==id);renderQueue()}
})
function renderQueue(){reviewView.render();$('q-count').textContent=S.queue.length;counts()}
function renderHistory(){
  if(!S.history.length){empty($('history'),'아직 저장한 파일이 없어요.');return}
  const frag=document.createDocumentFragment()
  for(const h of S.history){
    const row=el('div',null,'hrow')
    row.append(el('b',h.name),el('small',h.status+' · '+new Date(h.time).toLocaleString('ko-KR')),el('small',parts(S.root,h.path)))
    row.append(button('지도에서 보기',()=>{$('search').value='';void reveal(h.path)}))
    if(undoEntries.has(h.id)){const undo=button('원래 위치로 되돌리기',()=>undoMove(h));undo.disabled=S.busy;row.append(undo)}
    frag.append(row)
  }
  $('history').replaceChildren(frag)
}
function render(){renderTree();renderInbox();renderQueue();renderHistory()}
function tab(history){feedback.showHistory(history)}
const confirmMoves=createMoveConfirmation()
async function approve(requested,direct=false){
  const batch=Array.isArray(requested)?requested.filter(q=>!q.failed&&eligible(q)):ready()
  if(!batch.length||S.busy||S.preparing)return
  const visible=new Set(inboxPage().filter(h=>h.kind==='file').map(fileId)),hidden=Array.isArray(requested)?batch.filter(q=>q.kind==='move'&&(q.sourceScope??S.pinScope)===currentSource().scope&&key(q.parent)===key(S.sub)&&S.checked.has(key([...q.parent,q.name]))&&!visible.has(key([...q.parent,q.name]))).length:0
  const entries=batch.map(q=>({name:q.name,copy:q.kind!=='move',
    from:q.kind==='move'?parts(q.sourceRoot??S.root,[...q.parent,q.name]):'외부에서 추가한 파일 › '+q.name,
    to:parts(S.root,[...q.target,q.name])}))
  busySet(true)
  try{
    if(!await confirmMoves(entries,hidden)){busySet(false);return}
  }catch(e){busySet(false);msg('승인 화면을 열지 못했어요. '+e.message);return}
  let ok=0, errors=0, retained=0
  const changed=new Map()
  const run=async()=>{
    for(const q of batch){
      try {
        workspace.progress(ok+errors+1,batch.length,q.name);feedback.progress(ok+errors+1,batch.length,q.name)
        const status=await transfer({entry:q,target:q.target,expectedTarget:q.targetHandle,sourceRoot:q.sourceRoot??S.root,destRoot:S.root})
        changed.set(key(q.target),q.target)
        if(q.kind==='move'&&(q.sourceScope??S.pinScope)===S.pinScope)changed.set(key(q.parent),q.parent)
        if(status.includes('원본'))retained++
        const id=crypto.randomUUID()
        S.history.unshift({id,name:q.name,path:q.target,source:q.parent??null,status,time:Date.now()})
        if(status==='이동 완료'||status==='복사 완료')learning?.learn(q.name,q.target,id)
        if(status==='이동 완료'){
          try{
            const targetFolder=await openDir(S.root,q.target),originalFolder=await openDir(q.sourceRoot??S.root,q.parent),handle=await targetFolder.getFileHandle(q.name),file=await handle.getFile()
            undoEntries.set(id,{sourceRoot:q.sourceRoot??S.root,sourceScope:q.sourceScope??S.pinScope,destRoot:S.root,handle,file,originalFolder,targetFolder,parent:[...q.target],original:[...q.parent]})
          }catch{msg('이동은 완료됐지만 되돌리기 정보를 확인하지 못했어요.')}
        }
        learningControls()
        S.history=S.history.slice(0,40)
        const kept=new Set(S.history.map(h=>h.id));for(const id of undoEntries.keys())if(!kept.has(id))undoEntries.delete(id)
        S.queue=S.queue.filter(x=>x!==q&&(!direct||!sameRecordedMove(q,x)))
        remember();ok++
      }catch(e){
        if(e.code==='TARGET_CHANGED')invalidateTarget(q);else {q.reason=e.message;q.checked=false;q.failed=true}
        if(direct){S.queue=S.queue.filter(other=>!sameRecordedMove(q,other));S.queue.push(q)}
        errors++
      }
    }
  }
  try{
    if(navigator.locks?.request)await navigator.locks.request('minfolder-write',run);else await run()
    for(const p of changed.values())await refreshBranch(p)
    if(S.externalSource)await readSource(S.sub,true)
    workspace.complete(ok,errors);feedback.complete(ok,errors,'이동·복사');msg('저장 '+ok+'건 · 처리 안 됨 '+errors+'건'+(retained?' · 원본 유지 '+retained+'건':''))
    return true
  }catch(e){msg('작업이 중단됐어요. '+e.message)}
  finally{workspace.stop();feedback.stop();busySet(false)}
}
async function undoMove(record){
  const saved=undoEntries.get(record.id);if(!saved||S.busy)return
  if(!confirm(`${record.name}\n${parts(saved.sourceRoot??S.root,saved.original)}\n원래 위치로 되돌릴까요? 같은 이름이 있거나 파일이 변경됐으면 중단해요.`))return
  busySet(true)
  const run=async()=>{
    const currentFolder=await openDir(saved.destRoot??S.root,saved.parent),originalFolder=await openDir(saved.sourceRoot??S.root,saved.original)
    const handle=await currentFolder.getFileHandle(record.name),file=await handle.getFile()
    if(!await saved.targetFolder.isSameEntry(currentFolder)||!await saved.originalFolder.isSameEntry(originalFolder)||!await saved.handle.isSameEntry(handle)||file.lastModified!==saved.file.lastModified||!await filesEqual(file,saved.file))throw Error('파일 또는 폴더가 변경됐어요. 되돌리지 않았어요.')
    const status=await transfer({entry:{kind:'move',name:record.name,parent:saved.parent,handle,size:file.size,modified:file.lastModified},target:saved.original,expectedTarget:saved.originalFolder,sourceRoot:saved.destRoot??S.root,destRoot:saved.sourceRoot??S.root})
    undoEntries.delete(record.id)
    record.status=status==='이동 완료'?'되돌리기 완료':'되돌리기 확인 필요 · '+status
    if(status==='이동 완료'){record.path=saved.original;learning?.forget(record.id)}
    S.queue=S.queue.filter(q=>q.name!==record.name||!q.parent||!(((q.sourceScope??S.pinScope)===S.pinScope&&key(q.parent)===key(saved.parent))||((q.sourceScope??S.pinScope)===(saved.sourceScope??S.pinScope)&&key(q.parent)===key(saved.original))))
    remember();learningControls()
    await refreshBranch(saved.parent);if((saved.sourceScope??S.pinScope)===S.pinScope)await refreshBranch(saved.original);else if(S.externalSource?.scope===saved.sourceScope)await readSource(S.sub,true)
    feedback.complete(status==='이동 완료'?1:0,status==='이동 완료'?0:1,'되돌리기');msg(record.status)
  }
  try{if(navigator.locks?.request)await navigator.locks.request('minfolder-write',run);else await run()}catch(e){msg('되돌리지 못했어요. '+e.message)}finally{busySet(false);renderHistory()}
}
$('learn-approvals').onchange=()=>{learning?.setEnabled($('learn-approvals').checked);learningControls()}
$('clear-learning').onclick=()=>{if(!learning||S.busy)return;if(confirm('이 기준 폴더의 추천 기록을 지울까요? 파일과 이동 내역은 유지돼요.')){learning.clear();learningControls()}}
learningControls()
$('workspace').onclick=connect
$('use-folder').onclick=()=>useSource(S.selected??[])
$('view-columns').onclick=()=>setBrowseMode('columns')
$('view-map').onclick=()=>setBrowseMode('map')
$('view-graph').onclick=()=>setBrowseMode('graph')
$('view-tiles').onclick=()=>setBrowseMode('tiles')
$('restore-workspace').onclick=requestSaved
$('save-exclusions').onclick=()=>{
  if(!S.root||S.busy){msg('먼저 폴더를 연결해 주세요.');return}
  S.skip=[...new Set($('exclusions').value.split(/[,\n]+/).map(lower).filter(Boolean))].slice(0,100)
  S.queue=S.queue.filter(q=>!isExcluded(q.name)&&!(q.parent||[]).some(n=>isExcluded(n,'directory')))
  if(S.sub.some(n=>isExcluded(n,'directory')))S.sub=[]
  remember();renderQueue();void initializeMap()
  msg('제외 규칙을 저장했어요. 지정한 이름은 지도와 분류 목록에서 제외해요.')
}
$('refresh').onclick=async()=>{
  if(!S.root||S.busy||S.preparing)return
  const active=browseMode==='columns'?S.entries.get(columnView.currentFolder()):null
  const path=active?.path??S.selected??S.sub,generation=S.scanId
  msg(parts(S.root,path)+' · 바로 아래 목록을 갱신하는 중')
  await refreshBranch(path)
  if(generation===S.scanId&&!S.busy&&key((browseMode==='columns'?S.entries.get(columnView.currentFolder())?.path:null)??S.selected??S.sub)===key(path)&&S.entries.get(key(path))?.loaded&&!S.entries.get(key(path))?.denied)msg(parts(S.root,path)+' · 목록 확인 완료')
};$('search').oninput=()=>{treeExpansion.cancel();for(const n of S.entries.values())n.viewPage=0;renderTree()}
$('show-files').onchange=()=>renderTree()
$('map-expand').onclick=()=>{if(S.busy||S.preparing)return;S.quickSuggestion=null;const node=S.entries.get(key(S.selected??[])),gen=S.scanId;if(node){$('search').value='';void treeExpansion.expand(node,{current:()=>gen===S.scanId&&!S.busy&&!S.preparing})}}
$('map-collapse').onclick=()=>{if(S.busy||S.preparing)return;treeExpansion.cancel();S.quickSuggestion=null;S.expanded=new Set([key([])]);$('search').value='';renderTree()}
$('map-collapse-selected').onclick=()=>{if(S.busy||S.preparing||S.selected===null)return;treeExpansion.cancel();S.quickSuggestion=null;for(const n of S.entries.values())if(within(n.path,S.selected)){S.expanded.delete(key(n.path));S.initialExpanded?.delete(key(n.path))}$('search').value='';renderTree()}
$('map-stop').onclick=()=>{treeExpansion.cancel();S.quickSuggestion=null}
$('pin').onclick=()=>{
  if(S.selected===null)return
  const id=key(S.selected)
  S.pins=S.pins.some(p=>key(p)===id)?S.pins.filter(p=>key(p)!==id):[S.selected,...S.pins].slice(0,20)
  remember();renderPins()
}
$('in-back').onclick=()=>S.externalSource?useExternalSource(S.sub.slice(0,-1)):useSource(S.sub.slice(0,-1))
$('select-all').onchange=()=>fileSelection.all(inboxPage().filter(h=>h.kind==='file').map(fileId),$('select-all').checked)
$('clear-selection').onclick=()=>{fileSelection.reset();reflectFileSelection()}
$('in-all').onclick=async()=>{
  if(S.busy||S.preparing)return
  const context=currentSource(),path=[...S.sub],root=S.root,files=S.inbox.filter(h=>S.checked.has(fileId(h)))
  const token=S.prepareToken=(S.prepareToken??0)+1
  S.preparing=true;reflectFileSelection();counts()
  try{
    const prepared=await Promise.allSettled(files.map(async handle=>({handle,file:await handle.getFile()})))
    if(token!==S.prepareToken||root!==S.root||context.scope!==currentSource().scope||key(path)!==key(S.sub)||S.busy)return
    let failed=0
    for(const result of prepared){if(result.status==='rejected'){failed++;continue}const {handle,file}=result.value;add({sourceRoot:context.root,sourceScope:context.scope,kind:'move',name:file.name,handle,parent:path,size:file.size,modified:file.lastModified})}
    tab(false);renderQueue();workspace.openReview();if(failed)msg(`${failed}개 파일을 읽지 못했어요. 원본 목록을 새로고침한 뒤 다시 선택해 주세요.`)
  }finally{if(token===S.prepareToken){S.preparing=false;reflectFileSelection();counts()}}
}
$('drop').onclick=()=>$('files').click()
$('files').onchange=e=>{queueExternal(Array.from(e.target.files));e.target.value=''}
bindDrop($('drop'),null)
bindDrop($('transfer-panel'),null,recommendDroppedFiles)
dragAssist=createDragAssist({viewport:$('tree'),isBusy:()=>S.busy||S.preparing,folderAt:(x,y)=>document.elementFromPoint(x,y)?.closest('[data-folder]'),describe:id=>{
 const path=S.lookup.get(id),node=S.entries.get(id);if(!path||!node)return null
 return {id,name:path.at(-1)||S.root.name,path:parts(S.root,path),opened:S.expanded.has(id),canDrop:!dragItem||(dragItem.items??[dragItem]).every(f=>(f.sourceContext?.scope??S.pinScope)!==S.pinScope||key(f.parent)!==id)}
},expand:id=>{const path=S.lookup.get(id);if(!path||S.busy||S.preparing||S.expanded.has(id))return;$('search').value='';expand(path)}})
document.addEventListener('dragover',event=>{if(!accepts(event)||S.busy||S.preparing)return;dragAssist.move(event.clientX,event.clientY,{count:dragItem?.items?.length||event.dataTransfer?.items?.length||0,operation:dragItem?'이동':'복사'})},true)
document.addEventListener('drop',()=>{dragAssist.stop();requestAnimationFrame(()=>{if(!dragItem){renderTree();renderInbox()}})},true)
document.addEventListener('dragend',()=>{dragAssist.stop({resetNativeScroll:true});dragItem=null;renderTree();renderInbox()})
document.addEventListener('dragleave',event=>{if(!event.relatedTarget&&(event.clientX<=0||event.clientY<=0||event.clientX>=innerWidth||event.clientY>=innerHeight))dragAssist.stop()})
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&dragItem){dragAssist.stop();dragItem=null;renderTree();renderInbox()}})
setupMapSearch({input:$('search'),isBusy:()=>S.busy||S.preparing,getTargets:()=>[...S.entries.values()].flatMap(n=>[{id:key(n.path),path:parts(S.root,n.path),parentPath:parts(S.root,n.path.slice(0,-1)),name:n.path.at(-1)??S.root?.name??'',kind:'directory'},...n.files.map(f=>({id:key(n.path),handle:f,name:f.name,path:parts(S.root,[...n.path,f.name]),parentPath:parts(S.root,n.path),kind:'file'}))]),choose:async target=>{treeExpansion.cancel();S.manualDestination=true;S.quickSuggestion=null;const path=S.lookup.get(target.id);if(path){await reveal(path);revealMapFolder($('tree'),target.id);if(target.kind==='file')msg('파일이 있는 폴더를 표시했어요. 원본 파일 선택은 유지됩니다.')}},openFile:target=>{if(S.busy||S.preparing)return;const root=S.root;void openWebFile(target.handle,{report:msg,valid:()=>S.root===root&&!S.busy&&!S.preparing})}})
navigation=setupWorkspaceKeyboard({map:$('tree'),files:$('inbox'),search:$('search'),sourceSearch:$('source-search'),isBusy:()=>S.busy||S.preparing||!!dragItem,scope:()=>S.scanId,current:()=>S.selected!==null?key(S.selected):null,choose:id=>{const n=S.entries.get(id);if(n)browseMap(n.path)},
 model:()=>new Map([...S.entries].map(([id,n])=>[id,{id,parent:n.path.length?key(n.path.slice(0,-1)):null,opened:S.expanded.has(id)}])),
 toggle:async(id,opened)=>{const n=S.entries.get(id);if(!n)return;treeExpansion.cancel();S.quickSuggestion=null;for(let i=0;i<=n.path.length;i++)S.initialExpanded?.delete(key(n.path.slice(0,i)));if(opened)S.expanded.add(id);else S.expanded.delete(id);renderTree();if(opened)await readFolder(n.path)},selectAll:()=>fileSelection.all(inboxPage().filter(h=>h.kind==='file').map(fileId),true)})
viewMemory=createViewMemory({snapshot:()=>({source:S.externalSource?[]:S.sub,selected:S.selected??[],expanded:[...S.expanded].map(id=>S.entries.get(id)?.path).filter(Array.isArray).sort((a,b)=>a.length-b.length),camera:{zoom:mapZoom,left:$('tree').scrollLeft,top:$('tree').scrollTop},filesTop:$('inbox').scrollTop,panes:columnView.positions(id=>S.entries.get(id)?.path)})})
bindCamera()
$('approve').onclick=approve
$('tab-queue').onclick=()=>tab(false);$('tab-history').onclick=()=>tab(true)
const settings=$('settings'),settingsOpen=$('settings-open')
settingsOpen.onclick=()=>{settings.showModal();settingsOpen.setAttribute('aria-expanded','true')}
settings.addEventListener('close',()=>{settingsOpen.setAttribute('aria-expanded','false');settingsOpen.focus()})
settings.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return
  const controls=[...settings.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],summary')].filter(x=>x.getClientRects().length)
  const first=controls[0],last=controls.at(-1)
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
})
settings.addEventListener('click',e=>{
  if(e.target!==settings)return
  const r=settings.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)settings.close()
})
document.addEventListener('dragover',e=>{if(accepts(e))e.preventDefault()})
document.addEventListener('drop',e=>{if(accepts(e))e.preventDefault()})
setupWorkspaceLayout({workspace:document.querySelector('.board'),panes:document.querySelector('.right'),horizontal:$('resize-explorer'),vertical:$('resize-source'),fixedHeight:14,mapFirst:true,storageKey:'minfolder.map-layout.v2'})
setBrowseMode(browseMode,false)
render()
void restoreWorkspace()
if(!window.showDirectoryPicker)msg('폴더 연결을 지원하지 않는 환경이에요. HTTPS의 Edge 또는 Chrome에서 열어 주세요.')
