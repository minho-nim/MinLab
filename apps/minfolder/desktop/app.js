import {relocateMailFolders, setupOutlookLinks} from './outlook-links.js'
import {createMoveConfirmation} from '../move-confirmation.js'
import {createFolderTiles} from '../folder-tiles.js'
import {bindFileActivation} from '../file-activation.js'
import {setupWorkspaceKeyboard} from '../workspace-keyboard.js'
import {transferRecommendation} from '../recommendation-feedback.js'
import {observeFolderRead} from '../folder-read-state.js'
import {createTreeExpansion,readTreePages} from '../tree-expansion.js'
import {fileType} from '../file-display.js'
import {setupMapSearch} from '../map-search.js'
import {createDragAssist} from '../drag-assist.js'
import {createSourceView,formatModified,nativeModified} from '../source-view.js'
import {createViewMemory,safeFolderPath} from '../view-memory.js'
import {revealMapFolder} from '../map-layout.js'
import {showWorkspaceView,createMapWorkspace,displayWorkspacePath,withPinRemoval,pinLabel} from '../map-workspace.js'
import {createSelection} from '../selection.js'
import {createDestinationPicker} from '../destination-picker.js'
import {setupFeedback} from '../workspace-feedback.js'
import {createLearning} from '../learning.js'
import {invoke, isTauri} from '@tauri-apps/api/core'
import {getCurrentWindow} from '@tauri-apps/api/window'
import {open, confirm} from '@tauri-apps/plugin-dialog'
import {isProjectRoot,key, norm, predict, matchingProjects} from '../core.js'
import {createMapView} from './map-view.js'
import {rememberFocus,restoreFocus} from './focus.js'
import {setupWindowShell} from './window-shell.js'
import {createExplorerWorkspace} from '../explorer-workspace.js'
import {createRelationshipView} from '../relationship-view.js'
import {createCloseHandler} from './lifecycle.js'
import {createReviewView} from '../review-view.js'
import {setupWorkspaceLayout} from '../workspace-layout.js'
const $=id=>document.getElementById(id)
const element=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
const button=(text,action,cls)=>{const n=element('button',text,cls);n.type='button';n.onclick=action;return n}
const read=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}}
let shell=null,learning=null,viewMemory=null,dragAssist=null,navigation=null
const state={root:null,nodes:new Map(),selected:null,destination:null,source:null,queue:[],checked:new Set(),busy:false,closing:false,installing:false,suppressClickUntil:0,history:[],epoch:0,drag:null,externalSource:null}
const excluded=new Set(['desktop.ini','thumbs.db','ehthumbs.db','.ds_store','$recycle.bin','system volume information'])
const hidden=e=>excluded.has(e.name.toLowerCase())||e.name.startsWith('~$')
const status=text=>{$('status').textContent=text;$('status').title=text}
const folderNodes=()=>[...state.nodes.values()]
const workspace=createMapWorkspace({native:true,isBusy:()=>state.busy||state.closing||state.installing,onMove:moveSelected,onUseTarget:setDestination,onPickTarget:pickMoveFolder,onHistory:()=>feedback.showHistory(true)})
const feedback=setupFeedback({onHistory:()=>void refreshHistory()})
const destinationPicker=createDestinationPicker({native:true,isBusy:()=>state.busy||state.closing||state.installing})
const outlookLinks = setupOutlookLinks({
  invoke,
  isNative: isTauri(),
  startMailDrag: (event, linkMail) => {state.drag={linkMail, pointer:event.pointerId, files:[], x:event.clientX, y:event.clientY, active:false}},
  confirm: message => confirm(message, {title: '관련 메일', kind: 'warning'}),
  pickFolder: ({from, choose}) => destinationPicker.open({
    title: '메일 연결 위치 변경',
    allowEmpty: false,
    getTargets: () => folderNodes()
      .filter(node => node.path !== from)
      .map(node => ({id: node.id, label: node.relative.join(' › ') || node.name, path: node.path})),
    choose: id => {
      const folder = state.nodes.get(id)
      if (folder) choose(folder.path)
    },
  }, $('outlook-relocate')),
})
const sourceView=createSourceView({native:true,isBusy:()=>state.busy||state.closing||state.installing,onChange:metadata=>{const focus=rememberFocus();if(!metadata)$('files').scrollTop=0;renderFiles();applyBusy();restoreFocus(document,focus)}})
const sourceFiles=()=>sourceNode()?.entries.filter(e=>e.kind==='file')??[]
const visibleFiles=()=>sourceView.files(sourceFiles())
const fileSelection=createSelection({get:()=>state.checked,set:value=>state.checked=value,ids:()=>sourceFiles().map(e=>e.id),visibleIds:()=>visibleFiles().map(e=>e.id),onChange:()=>{state.dropFiles=[];state.destination=null;state.quickSuggestion=null;reflectFileSelection();renderTree();applyBusy();void recommendSelection()}})
function reflectFileSelection(){
  const ids=visibleFiles().map(e=>e.id)
  fileSelection.reflect($('select-all'),ids,state.busy||state.closing||state.installing)
  sourceView.render({files:sourceFiles(),shown:visibleFiles().length,selected:state.checked,visibleIds:new Set(ids),done:sourceNode()?.done??true})
  $('clear-selection').dataset.unavailable=String(!state.checked.size)
  $('recommend-all').dataset.unavailable=String(!state.checked.size)
  $('recommend-all').textContent=state.checked.size?`${state.checked.size}개 이동 대기에 추가`:'선택 파일 대기에 추가';renderTransfer()
  for(const check of $('files').querySelectorAll('[data-file-id]')){check.checked=state.checked.has(check.dataset.fileId);check.closest('.file-row').classList.toggle('selected',check.checked)}
}
function pinKey(){return 'minfolder.desktop.pins:'+state.root?.path}
function pinnedPaths(){const saved=read(pinKey(),[]);return Array.isArray(saved)?saved.filter(safeFolderPath):[]}
function renderPins(){
 const pinned=pinnedPaths(),node=browsedFolder(),box=$('pins');$('pin-current').dataset.unavailable=String(!node);$('pin-current').disabled=!node||state.busy
 $('pin-current').textContent=node&&pinned.some(p=>key(p)===key(node.relative))?'선택 폴더 고정 해제':'선택 폴더 고정'
 const signature=JSON.stringify([state.root?.path,pinned]);if(box.dataset.paths===signature)return;box.dataset.paths=signature;box.replaceChildren()
 for(const path of pinned){const b=button(pinLabel(path,state.root?.name),async()=>{
  if(state.busy||state.closing||state.installing)return
  const epoch=state.epoch,node=await findFolder(path,()=>epoch===state.epoch,{left:32})
  if(epoch!==state.epoch)return
  if(!node){status('고정 폴더를 찾지 못했어요. 상위 폴더를 새로고침하거나 직접 펼쳐 주세요.');return}
  $('search').value='';browseMap(node.id)
 });b.title=[state.root?.path,...path].join('\\');b.dataset.focusKey='pin:'+key(path);box.append(withPinRemoval(b,()=>{try{localStorage.setItem(pinKey(),JSON.stringify(pinnedPaths().filter(p=>key(p)!==key(path))));renderPins()}catch{status('고정 폴더를 저장하지 못했어요.')}},()=>state.busy||state.closing||state.installing))}
}
async function findFolder(path,current,budget,nearest=false){
 if(!safeFolderPath(path))return null
 let node=state.nodes.get(state.root?.id)
 for(const name of path){
  let child=node?.entries.find(e=>e.kind==='directory'&&e.name===name)
  for(let page=0;node&&!child&&!node.done&&!node.error&&budget.left>0&&page<3;page++){
   budget.left--;await load(node);if(!current())return null;child=node.entries.find(e=>e.kind==='directory'&&e.name===name)
  }
  if(!current())return null
  const next=state.nodes.get(child?.id);if(!next)return nearest?node:null
  node=next
 }
 if(nearest&&node&&current()){if(!node.loaded&&!node.error)void load(node);return node}
 if(node&&!node.loaded&&budget.left>0){budget.left--;await load(node)}
 return current()&&node?.loaded&&!node.error?node:null
}
async function restoreNavigation(saved,current){
 const budget={left:32}
 const restorePanes=saved.panes?.folders.length>1
 if(restorePanes)columnView.restore({folders:saved.panes.folders.map(()=>null),active:saved.panes.active})
 const paneTasks=restorePanes?saved.panes.folders.map(async(path,i)=>{
  const node=await findFolder(path,current,{left:32},true)
  if(current())columnView.restoreFolder(i,node?.id)
 }):[]
 const [source,selected]=await Promise.all([ findFolder(saved.source,current,{left:32}), findFolder(saved.selected,current,{left:32}) ])
 for(const path of saved.expanded){if(!current())return;await findFolder(path,current,budget)}
 if(!current())return
 const opened=new Set(saved.expanded.map(key))
 for(const node of state.nodes.values()){node.opened=opened.has(key(node.relative));if(node.opened)node.initialOpened=false}
 if(source)state.source=source.id;if(selected)state.selected=selected.id
 render();mapView.restoreCamera(saved.camera);$('files').scrollTop=saved.filesTop
 if(!source||!selected)status('일부 이전 폴더를 찾지 못해 접근 가능한 위치부터 표시했어요.')
 await Promise.all(paneTasks)
}

const destinationBrowser={
  folders:()=>folderNodes().map(node=>({id:node.id,parts:node.relative,name:node.name,path:node.path})),
  async read(id){
    const node=state.nodes.get(id)
    if(!node)return {}
    await load(node)
    return {more:!node.done,error:node.error}
  }
}
function pickTarget(id,opener){
  destinationPicker.open({browser:destinationBrowser,getTargets:()=>{
    const rec=state.queue.find(r=>r.file.id===id),pinned=pinnedPaths(),recent=new Set(state.history.map(h=>parentPath(h.destinationPath??'')))
    return rec?folderNodes().filter(n=>n.path!==parentPath(rec.file.path)).map(n=>({id:n.id,label:n.relative.slice(-2).join(' / ')||n.name,path:n.path,current:n.id===browsedFolder()?.id,pinned:pinned.some(p=>key(p)===key(n.relative)),recent:recent.has(n.path)})):[]
  },choose:value=>{if(state.busy||state.closing||state.installing)return;const rec=state.queue.find(r=>r.file.id===id);if(rec){rec.target=value;rec.auto=false;rec.failed=false;rec.checked=!!value;rec.reason='직접 선택한 폴더예요.';renderQueue()}}},opener)
}
let historyRequest=0
async function refreshHistory(){
  const request=++historyRequest,epoch=state.epoch,rootPath=state.root?.path
  state.historyLoading=true;renderHistory()
  try{
    const saved=await invoke('move_history');if(epoch!==state.epoch||request!==historyRequest)return
    const legacy=read('minfolder.desktop.history:'+rootPath,[])
    const old=Array.isArray(legacy)?legacy.filter(h=>h&&typeof h.name==='string'&&typeof h.destinationPath==='string'&&!saved.some(r=>r.sourcePath===h.sourcePath&&r.destinationPath===h.destinationPath)):[]
    state.history=[...saved,...old.map(h=>({...h,canUndo:false,status:h.status+' · 이전 버전 기록'}))].sort((a,b)=>b.time-a.time).slice(0,100);state.historyError=''
  }catch(e){if(epoch!==state.epoch||request!==historyRequest)return;state.historyError=String(e)}
  state.historyLoading=false;renderHistory()
}
function learningControls(){
  $('learn-approvals').checked=learning?.enabled??true
  $('learn-count').textContent=learning?`이 기준 폴더의 승인 기록 ${learning.count}건 · PC에만 저장`:'폴더를 연결하면 승인 기록을 사용할 수 있어요.'
  $('learn-approvals').disabled=!learning;$('clear-learning').disabled=!learning
}
function makeNode(entry,relative){return {...entry,relative,entries:[],opened:false,loaded:false,done:false,loading:null,error:''}}
let queuePaint=false
function renderFolderState(node){
  const focus=rememberFocus();renderTree()
  if(sourceNode()?.id===node.id)renderFiles()
  if(queuePaint){queuePaint=false;renderQueue()}else renderTransfer()
  applyBusy();restoreFocus(document,focus)
}
function cacheFolderEntries(node,entries){
  graphRevision++
  for(const entry of entries.filter(e=>!hidden(e))){
    if(!node.entries.some(e=>e.id===entry.id))node.entries.push(entry)
    if(entry.kind==='directory'&&!state.nodes.has(entry.id))state.nodes.set(entry.id,makeNode(entry,[...node.relative,entry.name]))
  }
  node.entries.sort((a,b)=>a.kind===b.kind?a.name.localeCompare(b.name,'ko',{numeric:true}):a.kind==='directory'?-1:1)
}
async function load(node,reset=false){
  if(node.loading)return node.loading
  if(node.done&&!reset)return
  const epoch=state.epoch,retrying=!!node.error,started=performance.now()
  node.error=''
  const finishRead=observeFolderRead(node,()=>renderFolderState(node),()=>epoch===state.epoch)
  node.loading=(async()=>{
    try{
      const page=await invoke('list_directory',{id:node.id,reset:reset||!node.loaded})
      if(epoch!==state.epoch)return
      if(reset){node.priorDirectories=[...new Map([...(node.priorDirectories??[]),...node.entries.filter(e=>e.kind==='directory')].map(e=>[e.id,e])).values()];node.entries=[]}
      cacheFolderEntries(node,page.entries)
      if(page.done&&node.priorDirectories){
        const keep=new Set(node.entries.map(e=>e.id))
        for(const old of node.priorDirectories.filter(e=>!keep.has(e.id))){
          const branch=state.nodes.get(old.id)
          if(branch)for(const n of folderNodes())if(branch.relative.every((v,i)=>n.relative[i]===v))state.nodes.delete(n.id)
        }
        node.priorDirectories=null
        for(const rec of state.queue)if(rec.target&&!state.nodes.has(rec.target)){rec.target='';rec.auto=false;rec.reason='폴더 목록이 바뀌었어요. 저장 위치를 다시 골라 주세요.';queuePaint=true}
      }
      node.loaded=true;node.done=page.done;node.error=''
      if(retrying)status(node.name+' 목록을 다시 읽었어요.')
      if(page.skipped)status(`읽지 못한 항목 또는 연결 폴더 ${page.skipped}개를 제외했어요.`)
    }catch(e){if(epoch===state.epoch){graphRevision++;node.error=String(e);status('폴더를 읽지 못했어요. '+e)}}
    finally{finishRead();node.lastReadMs=performance.now()-started;node.loading=null;if(epoch===state.epoch)renderFolderState(node)}
  })()
  renderFolderState(node)
  return node.loading
}
async function connect(path){
  if(state.connecting)return
  state.connecting=true
  try{
  if(state.busy||state.closing||state.installing)return
  if(state.queue.length&&!await confirm('이동 대기 목록을 비우고 기준 폴더를 바꿀까요?',{title:'폴더 변경',kind:'warning'}))return
  treeExpansion.cancel();state.quickSuggestion=null;const root=await invoke('connect_root',{path})
  dragAssist?.stop();viewMemory.pause();sourceView.reset();workspace.reset();state.dropFiles=[];feedback.reset();destinationPicker.close();state.epoch++;mapView.reset();columnView.reset();relationshipView.reset();tileView.reset();state.root=root;state.externalSource=null;state.destination=null;state.nodes.clear();state.queue=[];state.history=[];state.historyError='';fileSelection.reset()
  const node=makeNode(root,[]);node.opened=true;state.nodes.set(root.id,node);state.selected=root.id;state.source=root.id;viewMemory.begin('desktop:'+root.path)
  learning=createLearning({scope:'desktop:'+root.path,onError:status});learningControls()
  try{localStorage.setItem('minfolder.desktop.root',JSON.stringify(path))}catch{}
  $('root-name').textContent=root.name;$('root-name').title=root.path;$('connect').textContent='폴더 변경'
  status('상위 폴더부터 읽고 있어요. 하위 폴더는 필요한 만큼 펼치세요.');render()
  await load(node)
  void refreshHistory()
  if(node.error){status('기준 폴더를 읽지 못했어요. '+node.error);return}
  const epoch=state.epoch
  if(!viewMemory.hasSaved)await treeExpansion.expand(node,{depth:2,maxFolders:8,initial:true,current:()=>epoch===state.epoch&&!state.busy&&!state.closing})
  if(epoch===state.epoch)await viewMemory.restore(restoreNavigation)
  if(epoch===state.epoch)status('폴더 연결 완료 · 탐색기에서 놓거나 선택한 파일은 승인 후 이동해요.')
  }finally{state.connecting=false}
}
async function chooseRoot(){
  if(state.connecting)return
  if(state.busy||state.closing||state.installing)return
  try{const path=await open({directory:true,multiple:false,title:'MinFolder 기준 폴더'});if(path)await connect(path)}catch(e){status('폴더 연결 실패 · '+e)}
}
function browseMap(id){
 if(state.busy||state.closing||state.installing)return
 if(browseMode==='columns'&&columnView.currentFolder()!==id)columnView.navigate(id)
 else browseFolder(id)
}
function browseFolder(id){if(state.busy||state.closing||state.installing)return;navigation?.visit(id);treeExpansion.cancel();select(id);revealMapFolder($('tree'),id)}
function select(id){const node=state.nodes.get(id);if(!node)return;state.selected=id;for(const parent of state.nodes.values())if(parent.relative.length<node.relative.length&&parent.relative.every((name,i)=>node.relative[i]===name))parent.opened=true;renderTree();renderTransfer();applyBusy();void load(node)}
const sourceNode=()=>state.externalSource?.current??state.nodes.get(state.source)??state.nodes.get(state.root?.id)
function resetMoveDraft(){
 state.dropFiles=[];state.destination=null;state.quickSuggestion=null;fileSelection.reset()
}
function useSelectedFolder(){if(state.busy||state.closing||state.installing)return;const node=browsedFolder();if(!node)return;state.externalSource=null;state.source=node.id;resetMoveDraft();render();void load(node)}
const sourceConnect=button('원본 폴더 변경',chooseSource,'source-connect');sourceConnect.id='source-connect';sourceConnect.dataset.unavailable='true'
const sourceUp=button('상위 폴더',()=>{const session=state.externalSource;if(!session||!session.current.relative.length)return;switchSourceNode(session.nodes.get(session.current.relative.slice(0,-1).join('/')))});sourceUp.id='source-up';sourceUp.hidden=true
$('open-folder').before(sourceConnect,sourceUp)
async function chooseSource(){
 if(!state.root||state.busy||state.closing||state.installing||state.drag)return
 const epoch=state.epoch
 try{const path=await open({directory:true,multiple:false,title:'MinFolder 원본 폴더'});if(!path||epoch!==state.epoch||state.busy||state.closing||state.installing)return
  const root=await invoke('connect_source',{path});if(epoch!==state.epoch)return
  const node=makeNode(root,[]);state.externalSource={root,current:node,nodes:new Map([['',node]])};resetMoveDraft();sourceView.reset();render();await loadSource(node)
  if(!node.error)status('원본 폴더를 연결했어요. 지도와 이동할 폴더는 유지됩니다.')
 }catch(e){status('원본 폴더를 연결하지 못했어요. '+e)}
}
function switchSourceNode(node){if(!node||state.busy||state.installing||state.closing)return;state.externalSource.current=node;resetMoveDraft();render();void loadSource(node)}
function navigateSource(entry){const session=state.externalSource;if(!session)return;const path=[...session.current.relative,entry.name],id=path.join('/');if(!session.nodes.has(id))session.nodes.set(id,makeNode(entry,path));switchSourceNode(session.nodes.get(id))}
async function loadSource(node,reset=false){
 const session=state.externalSource,epoch=state.epoch;if(!session)return
 if(node.loading){await node.loading;if(state.externalSource!==session||state.epoch!==epoch)return;return reset?loadSource(node,true):node}
 if(node.done&&!reset)return
 node.error='';const finishRead=observeFolderRead(node,renderFiles,()=>state.externalSource===session&&state.epoch===epoch);node.loading=(async()=>{
  try{const page=await invoke('list_source_directory',{id:node.id,reset:reset||!node.loaded});if(state.externalSource!==session||state.epoch!==epoch)return
   if(reset)node.entries=[];for(const entry of page.entries.filter(e=>!hidden(e)))if(!node.entries.some(e=>e.id===entry.id))node.entries.push(entry)
   node.entries.sort((a,b)=>a.kind===b.kind?a.name.localeCompare(b.name,'ko',{numeric:true}):a.kind==='directory'?-1:1);node.loaded=true;node.done=page.done
  }catch(e){if(state.externalSource===session)node.error=String(e)}finally{finishRead();node.loading=null;if(state.externalSource===session&&state.epoch===epoch)renderFiles()}
 })();renderFiles();return node.loading
}
function selectMapFile(file,parent){
 if(!file||state.busy||state.closing||state.installing)return
 const node=parent??folderNodes().find(n=>n.entries.some(e=>e.id===file.id));if(!node)return
 if(state.externalSource||state.source!==node.id){state.externalSource=null;state.source=node.id;resetMoveDraft();sourceView.reset();renderFiles()}
 state.dropFiles=[];state.destination=null
 browseMap(node.id)
 if(state.checked.size!==1||!state.checked.has(file.id)){fileSelection.reset();fileSelection.toggle(file.id,true)}else {renderTransfer();void recommendSelection()}
}
function empty(node,text){node.replaceChildren(element('p',text,'empty'))}
const mapView=createMapView({state,load,onToggle:node=>{treeExpansion.cancel();for(const parent of folderNodes())if(parent.relative.every((v,i)=>node.relative[i]===v))parent.initialOpened=false},select:browseMap,onFileOpen:file=>{if(Date.now()>state.suppressClickUntil)void openEntry(file.id,false)},onFileSelect:selectMapFile,onFileDrag:startDrag,onFolderDrag:startFolderDrag})
const treeExpansion=createTreeExpansion({read:node=>node.loaded&&!node.error?node.loading:load(node),children:node=>node.entries.filter(e=>e.kind==='directory').map(e=>state.nodes.get(e.id)).filter(Boolean),open:(node,{initial})=>{node.opened=true;node.initialOpened=initial;if(!initial)for(const parent of folderNodes())if(parent.relative.every((v,i)=>node.relative[i]===v))parent.initialOpened=false},isOpen:node=>node.opened&&node.loaded&&!node.error,failed:node=>!!node.error,partial:node=>!node.done,slow:node=>node.lastReadMs>=750,onProgress:progress=>{
 $('map-stop').hidden=!progress.running;$('tree-expansion-state').textContent=progress.running?`펼치는 중 · ${progress.visited}개`:progress.cancelled?'펼침 중지':progress.deferred?'응답이 느려 자동 펼침을 멈췄어요.':progress.errors?'일부 폴더 접근 확인 필요':progress.limited?'읽은 범위까지 표시했어요.':'';renderTree()
}})
viewMemory=createViewMemory({snapshot:()=>({source:state.externalSource?[]:sourceNode()?.relative??[],selected:state.nodes.get(state.selected)?.relative??[],expanded:folderNodes().filter(n=>n.opened).sort((a,b)=>a.relative.length-b.relative.length).map(n=>n.relative),camera:mapView.camera(),filesTop:$('files').scrollTop,panes:columnView.positions(id=>state.nodes.get(id)?.relative)})})
let browseMode=['columns','graph','tiles'].includes(read('minfolder.browse-view.v2','map'))?read('minfolder.browse-view.v2','map'):'map'
const columnView=createExplorerWorkspace({viewport:$('folder-explorer'),query:()=>$('search').value,placeTransfer:slot=>{
    if(slot)outlookLinks?.closeWorkspace()
    workspace.placeTransfer(slot)
  },
  onActiveChange:()=>{renderBrowseContext();renderTransfer()},
  getData:()=>{
    const byPath=new Map(folderNodes().map(n=>[key(n.relative),n.id]))
    const nodes=new Map(folderNodes().map(n=>[n.id,{...n,parent:n.relative.length?byPath.get(key(n.relative.slice(0,-1))):null,children:n.entries.filter(e=>e.kind==='directory').map(e=>e.id),files:n.entries.filter(e=>e.kind==='file')}]))
    return {nodes,root:nodes.get(state.root?.id),selected:state.selected,busy:state.busy||state.installing}
  },select:browseFolder,load:(id,reset)=>{const n=state.nodes.get(id);if(n)return load(n,reset)},
  selectFile:({entry,parent})=>selectMapFile(entry,state.nodes.get(parent.id)),
  fileMetadata:file=>{
    const modified=nativeModified(file)
    return {date:modified===null?'—':formatModified(modified).slice(3),size:Number.isFinite(file.size)?formatSize(file.size):'—'}
  },
  decorateFile:(b,file)=>b.onpointerdown=e=>startDrag(e,file),
  decorateFolder:(b,node)=>b.onpointerdown=e=>startFolderDrag(e,node),
  openFile:({entry})=>openEntry(entry.id,false),
  pickResult:({entry,parent,kind})=>{$('search').value='';browseMap(kind==='directory'?entry.id:parent.id)}
})
const relationshipViewport=document.createElement('div');relationshipViewport.id='relation-graph';relationshipViewport.hidden=true;$('folder-explorer').after(relationshipViewport)
let graphRevision=0
const relationshipView=createRelationshipView({getRevision:()=>graphRevision,viewport:relationshipViewport,getData:()=>columnView.data(),readMore:(id,current,all)=>readTreePages(id,{current,maxPages:all?Infinity:12,folder:id=>{const n=state.nodes.get(id);return n&&{done:n.done,error:n.error,children:n.entries.filter(entry=>entry.kind==='directory').map(entry=>entry.id),lastReadMs:n.lastReadMs}},read:id=>{const n=state.nodes.get(id);return n&&load(n)}}),isBusy:()=>state.busy||state.closing||state.installing,dropFile:node=>recommendDroppedFiles([node.entry]),dropOnFolder:(node,target)=>{if(node.kind==='directory')return moveFolderFromField(node.entry.id,target);return dropFilesOnFolder([node.entry],target)},query:()=>$('search').value,selectFile:({entry,parent})=>selectMapFile(entry,state.nodes.get(parent.id)),openFile:({entry})=>openEntry(entry.id,false),selectFolder:browseMap})
const tileViewport=document.createElement('div');tileViewport.id='folder-tiles';tileViewport.hidden=true;relationshipViewport.after(tileViewport)
const tileView=createFolderTiles({viewport:tileViewport,openMail:isTauri()?id=>{browseMap(id);$('outlook-links-open').click()}:undefined,decorateFolder:(b,node)=>b.onpointerdown=e=>startFolderDrag(e,node),decorateFile:(button,file)=>button.onpointerdown=event=>startDrag(event,file),getData:()=>columnView.data(),query:()=>$('search').value,selectFile:({entry,parent})=>selectMapFile(entry,state.nodes.get(parent.id)),openFile:({entry})=>openEntry(entry.id,false),selectFolder:browseMap})
function setBrowseMode(mode,paint=true){dragAssist?.stop();if(mode!=='columns')workspace.placeTransfer(null);
  if(mode!=='graph')relationshipView.restoreWorkspace()
  browseMode=mode;$('tree').closest('.panel').querySelector('.heading h2').textContent=mode==='columns'?'탐색기':mode==='graph'?'관계 그래프':mode==='tiles'?'폴더 타일':'폴더 지도';try{localStorage.setItem('minfolder.browse-view.v2',JSON.stringify(mode))}catch{}
  const panel=$('tree').closest('.map-panel')
  showWorkspaceView(panel,mode,{map:$('tree'),columns:$('folder-explorer'),graph:relationshipViewport,tiles:tileViewport})
  panel.querySelector('.map-toolbar').hidden=mode!=='map';panel.querySelector('.map-help').hidden=mode!=='map'
  $('view-columns').setAttribute('aria-pressed',String(mode==='columns'));$('view-map').setAttribute('aria-pressed',String(mode==='map'));$('view-graph').setAttribute('aria-pressed',String(mode==='graph'));$('view-tiles').setAttribute('aria-pressed',String(mode==='tiles'))
  if(paint){renderTree(true);renderTransfer()}
}
function browsedFolder(){
 return state.nodes.get(browseMode==='columns'?columnView.currentFolder():state.selected)
}
function renderBrowseContext(){
 const folder=browsedFolder()
 $('browse-path').textContent='선택 폴더 · '+(folder?.path??'폴더를 연결하세요.')
 $('browse-path').title=folder?.path??''
 $('use-folder').dataset.unavailable=String(!folder)
 $('use-folder').title='원본 변경 시 파일 선택 해제 · '+(folder?.path??'')
 const create=$('new-folder'),unavailable=!folder||!isTauri()
 create.dataset.unavailable=String(unavailable)
 create.disabled=unavailable||state.busy||state.closing||state.installing
 renderPins()
}
function renderTree(immediate=false){
 viewMemory?.changed()
 if(browseMode==='columns')columnView.render()
 else if(browseMode==='graph')immediate===true?relationshipView.render():relationshipView.requestRender()
 else if(browseMode==='tiles')tileView.render()
 else mapView.render()
 renderBrowseContext()
}
let renderedSource=null
function renderFiles(){
  const box=$('files'),node=sourceNode(),scroll=renderedSource===node?.id?box.scrollTop:0;renderedSource=node?.id
  sourceView.source(node?.id??null);fileSelection.prune();reflectFileSelection()
  const sourcePath=displayWorkspacePath(node?.path)
  $('selected-path').textContent=sourcePath||'원본 폴더를 선택하세요.'
  $('file-count').textContent=node?(node.error?'확인 필요':(sourceView.options().query||sourceView.options().type!=='all'?visibleFiles().length+' / ':'')+sourceFiles().length+'개'):''
  sourceConnect.dataset.unavailable=String(!state.root);sourceConnect.disabled=state.busy||state.closing||state.installing||!state.root
  $('open-folder').dataset.unavailable=String(!node)
  $('selected-path').title=sourcePath
  $('recommend-all').dataset.unavailable=String(!node||!state.checked.size)
  if(!node){empty(box,'폴더를 연결하고 파일을 선택하세요.');return}
  box.replaceChildren()
  if(sourceView.compact())box.append(sourceView.heading())
  sourceUp.hidden=!state.externalSource?.current?.relative.length
  if(state.externalSource)for(const entry of node.entries.filter(e=>e.kind==='directory')){const row=element('div',undefined,'source-folder');row.append(element('span',entry.name),button('열기',()=>navigateSource(entry)));box.append(row)}
  if(node.error){empty(box,'파일 목록을 읽지 못했어요. '+node.error);box.append(button('다시 읽기',()=>state.externalSource?loadSource(node,true):load(node,true)));return}
  for(const file of visibleFiles()){
    const row=element('div',undefined,'file-row'), check=element('input');check.type='checkbox';check.dataset.focusKey='file-check:'+file.id;check.checked=state.checked.has(file.id);check.setAttribute('aria-label',file.name+' 선택')
    check.dataset.fileId=file.id;check.onclick=e=>fileSelection.toggle(file.id,check.checked,e.shiftKey);row.classList.toggle('selected',check.checked)
    const label=element('button',undefined,'file-label');label.type='button';label.dataset.focusKey='file-open:'+file.id;label.title='더블클릭 또는 Enter 열기 · 끌어서 이동';bindFileActivation(label,{select:e=>{if(!state.checked.has(file.id)||e.shiftKey)fileSelection.toggle(file.id,true,e.shiftKey)},open:()=>openEntry(file.id,false),available:()=>!state.busy&&!state.closing&&!state.installing&&Date.now()>state.suppressClickUntil});label.dataset.fileType=fileType(file.name);label.title=file.name+' · 더블클릭 또는 Enter 열기 · 끌어서 이동';const meta=element('div',undefined,'file-meta'),date=element('span',formatModified(sourceView.modified(file)),'file-modified'),size=element('span',sourceView.sizeLabel(file),'file-size');date.title=date.textContent;meta.append(size,element('span',' · ','meta-separator'),date);label.append(element('div',file.name),meta);label.onpointerdown=e=>startDrag(e,file)
    const add=button('이동 대기에 추가',()=>{addFiles([file]);workspace.openReview()});add.dataset.focusKey='file-sort:'+file.id;row.append(check,label,add);box.append(row)
  }
  if(!visibleFiles().length){if(sourceFiles().length)sourceView.empty(box);else box.append(element('p',node.loading?(node.readSlow?'폴더 응답 대기 중 · 다른 가지는 계속 탐색할 수 있어요.':'읽는 중…'):'표시할 파일이 없어요.','empty'))}
  if(node.loaded&&!node.done){const more=button(node.loading?'읽는 중…':'다음 100개 불러오기',()=>state.externalSource?loadSource(node):load(node));more.dataset.unavailable=String(!!node.loading);box.append(more)}
  box.scrollTop=scroll
}
function formatSize(size){return size<1024?size+' B':size<1024**2?(size/1024).toFixed(1)+' KB':(size/1024**2).toFixed(1)+' MB'}
async function complete(node){for(let n=0;node&&!node.done&&n<5;n++){await load(node);if(node.error)return false}return node?.done}
async function suggest(rec,current=()=>state.queue.includes(rec)){
  const refresh=()=>{if(state.queue.includes(rec))renderQueue()}
  const epoch=state.epoch
  const group=folderNodes().find(n=>n.relative.length===1&&isProjectRoot(n.name))
  const accounting=folderNodes().find(n=>n.relative.length===1&&norm(n.name)==='공무및회계')
  if(accounting)await complete(accounting)
  if(group){
    if(!await complete(group)){rec.reason='계약 폴더가 많아요. 더 읽거나 직접 위치를 골라 주세요.';refresh();return}
    const hits=matchingProjects(rec.file.name,folderNodes().map(n=>n.relative))
    if(hits.length===1){
      const project=folderNodes().find(n=>key(n.relative)===key(hits[0]))
      if(!await complete(project)){rec.reason='해당 계약의 폴더를 다 읽지 못했어요. 직접 골라 주세요.';refresh();return}
      const text=norm(rec.file.name)
      const sub=/작업절차서|작업심의|선번장/u.test(text)?'작업자료':/위험성평가|산안비/u.test(text)?'안전서류':''
      const branch=project.entries.map(e=>state.nodes.get(e.id)).find(n=>n&&norm(n.name)===sub)
      if(branch&&!await complete(branch)){rec.reason='하위 폴더를 다 읽지 못했어요. 직접 골라 주세요.';refresh();return}
    }
  }
  if(epoch!==state.epoch||!current()||!rec.auto)return
  const remembered=learning?.rememberedPath(rec.file.name)
  if(remembered)await findFolder(remembered,()=>epoch===state.epoch&&current()&&rec.auto,{left:32})
  if(epoch!==state.epoch||!current()||!rec.auto)return
  const paths=folderNodes().map(n=>n.relative)
  const prediction=learning?.predict(rec.file.name,paths)??predict(rec.file.name,paths)
  rec.origin=prediction.origin;rec.candidates=prediction.candidates
  const target=prediction.path&&folderNodes().find(n=>key(n.relative)===key(prediction.path))
  if(target&&parentPath(rec.file.path)===target.path){rec.reason='이미 추천 위치에 있는 파일이에요.'}
  else{rec.target=target?.id??'';rec.reason=prediction.reason}
  refresh()
}
function recommendDroppedFiles(files,notice=''){
 if(!files.length||state.busy||state.closing||state.installing)return
 treeExpansion.cancel()
 resetMoveDraft()
 state.dropFiles=files
 render()
 void recommendSelection(notice)
}
async function recommendSelection(notice=''){
 state.quickSuggestion=null
 const files=selectedMoveFiles()
 if(state.busy||state.closing||state.installing||!files.length||state.destination)return
 const rec={auto:true,target:'',reason:'',pending:true},epoch=state.epoch
 state.quickSuggestion=rec
 const current=()=>state.quickSuggestion===rec&&epoch===state.epoch&&!state.busy&&!state.closing&&!state.installing
 renderTransfer()
 // Different contracts cannot share a contract-specific destination. Check the
 // loaded contract list before reading branches; shared and learned rules can override it.
 const paths=folderNodes().map(node=>node.relative)
 let firstContract
 const differentContracts=files.length>1 && files.some(file=>{
  if(learning?.rememberedPath(file.name)||predict(file.name,paths).path?.length<=2)return false
  const matches=matchingProjects(file.name,paths)
  if(matches.length!==1)return false
  const contract=key(matches[0])
  if(!firstContract)firstContract=contract
  return contract!==firstContract
 })
 if(differentContracts){
  rec.pending=false
  rec.reason='모든 파일에 일치하는 추천 위치가 없어요. 공통 목적지를 선택하세요.'
  renderTransfer()
  status(rec.reason+notice)
  return
 }
 for(const file of files){
  const result={file,auto:true,target:'',reason:''}
  await suggest(result,current)
  if(!current())return
  if(files.length===1){Object.assign(rec,result);break}
  if(!result.target||(rec.target&&rec.target!==result.target)){
   rec.target=''
   rec.reason='모든 파일에 일치하는 추천 위치가 없어요. 공통 목적지를 선택하세요.'
   break
  }
  rec.target=result.target
  rec.origin='common'
  rec.reason=`선택한 파일 ${files.length}개가 모두 이 폴더로 추천됐어요.`
 }
 rec.pending=false
 if(rec.target){
  const destination=state.nodes.get(rec.target)
  if(destination){
   for(const node of folderNodes()){
    if(node.relative.length<destination.relative.length&&node.relative.every((name,i)=>destination.relative[i]===name))node.opened=true
   }
   void load(destination)
  }
  status('추천 위치를 확인하고 이동할 폴더를 지정하세요.'+notice)
 }else status('이동할 폴더를 선택하세요.'+notice)
 renderTree();applyBusy()
}
function parentPath(path){return path.slice(0,Math.max(path.lastIndexOf('\\'),path.lastIndexOf('/')))}
function addFiles(files,target=''){
  if(state.busy||state.closing||state.installing)return
  if(!state.root){status('먼저 기준 폴더를 연결해 주세요.');return}
  for(const file of files.filter(e=>!hidden(e))){
    if(target&&state.nodes.get(target)?.path===parentPath(file.path)){status('이미 이 폴더에 있는 파일이에요. 다른 폴더를 골라 주세요.');continue}
    let rec=state.queue.find(q=>q.file.path===file.path)
    if(rec){rec.file=file;rec.failed=false;rec.checked=true;if(target){rec.target=target;rec.auto=false;rec.reason='직접 지정한 폴더예요.'}else if(!rec.target){rec.auto=true;void suggest(rec)}continue}
    rec={file,target,checked:true,auto:!target,reason:target?'직접 지정한 폴더예요.':'파일명과 관련 폴더 확인 중…'}
    state.queue.push(rec);if(!target)void suggest(rec)
  }
  renderQueue()
}
async function importPaths(paths,target='',recommendDrop=false){
  if(state.busy||state.closing||state.installing)return
  if(!state.root){status('먼저 기준 폴더를 연결해 주세요.');return}
  const accepted=paths.filter(path=>!hidden({name:path.split(/[\\/]/u).pop()}))
  const skipped=paths.length-accepted.length
  const notice=skipped?` · 임시·시스템 파일 ${skipped}개 제외`:''
  if(!accepted.length){status(`임시·시스템 파일 ${skipped}개 제외 · 이동할 파일이 없어요.`);return}
  try{
    const files=await invoke('import_files',{paths:accepted})
    if(skipped)status(`파일 ${files.length}개 선택`+notice)
    if(recommendDrop){recommendDroppedFiles(files,notice);return}
    if(target){
      resetMoveDraft()
      await dropFilesOnFolder(files,target)
    }else{addFiles(files);workspace.openReview()}
  }catch(e){status('파일을 추가하지 못했어요. '+e)}

}
async function chooseFiles(){if(state.busy||state.closing||state.installing)return;try{const paths=await open({multiple:true,directory:false,title:'이동할 파일 선택'});if(paths)await importPaths(Array.isArray(paths)?paths:[paths])}catch(e){status(String(e))}}
const reviewView=createReviewView({container:$('queue'),filters:$('review-filters'),isBusy:()=>state.busy||state.closing||state.installing,
  onFilter:()=>updateSummary(),onPick:pickTarget,onRetry:id=>{const rec=state.queue.find(r=>r.file.id===id);if(rec){rec.failed=false;rec.checked=!!rec.target;renderQueue()}},
  records:()=>{const folders=folderNodes().sort((a,b)=>a.path.localeCompare(b.path,'ko',{numeric:true}));return state.queue.map(rec=>({id:rec.file.id,name:rec.file.name,source:rec.file.path,operation:'이동',checked:rec.checked,target:rec.target,valid:!!rec.target&&state.nodes.has(rec.target),failed:rec.failed,reason:rec.reason,recommended:rec.auto&&!!rec.target,
    targets:folders.filter(n=>parentPath(rec.file.path)!==n.path).map(n=>({id:n.id,label:n.relative.slice(-2).join(' / ')||n.name,path:n.path}))}))},
  onCheck:(id,value)=>{const rec=state.queue.find(r=>r.file.id===id);if(rec)rec.checked=value;updateSummary()},
  onTarget:(id,value)=>{const rec=state.queue.find(r=>r.file.id===id);if(rec){rec.target=value;rec.checked=!!value;rec.auto=false;rec.reason='직접 선택한 폴더예요.';rec.failed=false;renderQueue()}},
  onRemove:id=>{state.queue=state.queue.filter(r=>r.file.id!==id);renderQueue()}
})
function renderQueue(){reviewView.render();$('queue-count').textContent=state.queue.length+'건';updateSummary();applyBusy()}
function ready(){return state.queue.filter(r=>!r.failed&&r.checked&&r.target&&state.nodes.has(r.target))}
function selectedMoveFiles(){return state.dropFiles?.length?state.dropFiles:sourceNode()?.entries.filter(e=>e.kind==='file'&&state.checked.has(e.id))??[]}
function canUseDestination(node,files=selectedMoveFiles()){
 return !!node&&files.length>0&&files.every(file=>parentPath(file.path)!==node.path)
}
function setDestination(id,{dropped=false}={}){
 const node=state.nodes.get(id)
 if(state.busy||state.closing||state.installing||!canUseDestination(node))return false
 state.destination=id;state.droppedDestination=dropped;state.quickSuggestion=null
 renderTree();applyBusy();void load(node);return true
}
function pickMoveFolder(from){
 destinationPicker.open({browser:destinationBrowser,title:'이동할 폴더 선택',allowEmpty:false,getTargets:()=>folderNodes()
  .filter(node=>canUseDestination(node))
  .map(node=>({id:node.id,label:node.relative.join(' › ')||node.name,path:node.path,current:node.id===browsedFolder()?.id})),
  choose:setDestination},from)
}
function renderTransfer(){
 const files=selectedMoveFiles(),browsing=browsedFolder(),record=state.quickSuggestion
 const fixed=files.length?state.nodes.get(state.destination):null
 const suggested=files.length&&!record?.pending?state.nodes.get(record?.target):null
 const target=fixed??suggested??browsing
 outlookLinks?.setContext({
   root:state.root?.path,path:browsing?.path,name:browsing?.name,fileCount:sourceFiles().length,
   enabled:!!browsing&&!state.busy&&!state.closing&&!state.installing,
 })
 const recommendation=transferRecommendation({count:files.length,manual:!!fixed,dropped:state.droppedDestination,record,matches:!!suggested,resolve:path=>{
  const node=folderNodes().find(n=>key(n.relative)===key(path))
  return node?{name:node.name,path:node.path,choose:()=>{browseMap(node.id);navigation?.focus(node.id)}}:null
 }})
 workspace.render({
  recommendation,showFileNames:!!state.dropFiles?.length,count:files.length,path:target?.path??'',
  label:target?.relative.join(' › ')||target?.name,valid:!!fixed&&canUseDestination(fixed,files),
  destinationState:fixed?'confirmed':suggested?'suggested':'browse',destinationChoice:canUseDestination(target,files)?target.id:null,
  browseChoice:browsing!==target&&canUseDestination(browsing,files)?browsing.id:null,
  queued:state.queue.length,names:files.map(f=>f.name),origins:[...new Set(files.map(f=>parentPath(f.path)))],
  preview:target?{id:target.id,entries:target.entries,loading:!!target.loading,slow:!!target.readSlow,error:target.error,done:target.done,navigate:e=>browseMap(e.id),openFile:e=>openEntry(e.id,false),more:()=>load(target),retry:()=>load(target,true)}:null,
 })
}
async function moveSelected(){
 if(state.busy||state.closing||state.installing)return
 const files=selectedMoveFiles(),target=state.nodes.get(state.destination)
 if(!canUseDestination(target,files))return
 await approve(files.filter(file=>!hidden(file)).map(file=>({file,target:target.id,checked:true,auto:false})),true)
}
function updateSummary(){renderTransfer();const n=ready().length,hidden=reviewView.hiddenSelected();$('summary').textContent=`이동 대상 ${n}건 · 전체 ${state.queue.length}건`+(hidden?` · 숨겨진 선택 ${hidden}건`:'');$('approve').textContent=`${n}개 파일 이동 검토`;$('approve').disabled=state.busy||state.closing||state.installing||!n}
function renderHistory(){
  const box=$('history');box.replaceChildren()
  if(state.historyError){empty(box,'이동 내역 확인 필요 · '+state.historyError);box.append(button('다시 읽기',refreshHistory));return}
  if(!state.history.length){empty(box,state.historyLoading?'이동 내역을 읽는 중…':'아직 이동한 파일이 없어요.');return}
  for(const h of state.history.slice(0,100)){
    const row=element('div',undefined,'history-item');row.append(element('strong',h.name),element('small','원래 위치 · '+h.sourcePath),element('small','이동 위치 · '+h.destinationPath),element('small',h.status+' · '+new Date(h.time).toLocaleString('ko-KR')))
    if(h.canUndo){const undo=button('원래 위치로 되돌리기',()=>undoMove(h));undo.dataset.focusKey='undo:'+h.id;row.append(undo)}
    box.append(row)
  }
}
async function undoMove(record){
  if(state.busy||state.closing||state.installing)return
  state.busy=true;applyBusy()
  try{
    if(!await confirm(`${record.name}\n${record.sourcePath}\n원래 위치로 되돌릴까요? 수정되거나 같은 이름이 있으면 중단해요.`,{title:'이동 되돌리기',kind:'warning'}))return
    status(record.name+' 되돌리는 중…')
    const result=await invoke('undo_move',{id:record.id})
    if(record.rootPath)createLearning({scope:'desktop:'+record.rootPath,onError:status}).forget(record.id)
    if(record.rootPath===state.root?.path)learning=createLearning({scope:'desktop:'+state.root.path,onError:status})
    learningControls()
    for(const path of [parentPath(result.sourcePath),parentPath(result.destinationPath)]){const node=folderNodes().find(n=>n.path===path);if(node)await load(node,true);if(state.externalSource?.current?.path===path)await loadSource(state.externalSource.current,true)}
    // A queued entry for the restored file must be selected afresh.
    state.queue=state.queue.filter(r=>r.file.path!==result.sourcePath&&r.file.path!==result.destinationPath)
    feedback.complete(1,0,'되돌리기');status('원래 위치로 되돌렸어요. · '+record.name)
  }catch(e){status('되돌리지 못했어요. '+e)}
  finally{await refreshHistory();state.busy=false;render()}
}
function applyBusy(){for(const node of document.querySelectorAll('button,input,select'))if(!node.closest('.titlebar-actions,#app-info,#settings,#move-confirmation,#outlook-links,#outlook-pane,#outlook-details-pane,.outlook-tab'))node.disabled=state.busy||state.closing||state.installing||node.dataset.unavailable==='true';updateSummary();shell?.refresh()}
function render(){const focus=rememberFocus();renderTree();renderFiles();renderQueue();renderHistory();applyBusy();restoreFocus(document,focus)}
const confirmMoves=createMoveConfirmation()
async function approve(requested,oneOff=false){
  if(state.busy||state.closing||state.installing)return
  const batch=Array.isArray(requested)?requested.filter(r=>!r.failed&&r.target&&state.nodes.has(r.target)):ready();if(!batch.length)return
  // Keep the batch stable while its paths are under review.
  state.busy=true;applyBusy()
  let ok=0,failed=0
  const historyWarnings=[]
  try{
    const visible=new Set(visibleFiles().map(f=>f.id)),hidden=Array.isArray(requested)?batch.filter(r=>state.checked.has(r.file.id)&&!visible.has(r.file.id)).length:0
    const entries=batch.map(({file,target})=>{
      const folder=state.nodes.get(target)
      const conflict=folder.entries.some(entry=>entry.name.normalize('NFC').toLowerCase()===file.name.normalize('NFC').toLowerCase())
      return {name:file.name,from:file.path,to:folder.path.replace(/[\\/]+$/u,'')+'\\'+file.name,conflict}
    })
    const targets=new Set(),duplicates=new Set()
    for(const entry of entries){
      const key=entry.to.normalize('NFC').toLowerCase()
      if(targets.has(key))duplicates.add(key)
      targets.add(key)
    }
    for(const entry of entries)entry.duplicate=duplicates.has(entry.to.normalize('NFC').toLowerCase())
    if(!await confirmMoves(entries,hidden))return
    for(const rec of batch){
      try{
        workspace.progress(ok+failed+1,batch.length,rec.file.name);feedback.progress(ok+failed+1,batch.length,rec.file.name);status(`${ok+failed+1}/${batch.length} · ${rec.file.name} 이동 중…`)
        const result=await invoke('move_file',{sourceId:rec.file.id,targetId:rec.target})
        if(result.status?.includes('기록 저장 실패'))historyWarnings.push(rec.file.name)
        const targetPath=state.nodes.get(rec.target)?.relative
        if(targetPath)learning?.learn(rec.file.name,targetPath,result.undoId)
        learningControls();await refreshHistory()
        state.queue=state.queue.filter(r=>oneOff?r.file.path!==rec.file.path:r!==rec);ok++
        // Update only known source and destination lists; preserve other expanded branches.
        const source=folderNodes().find(n=>n.path===parentPath(rec.file.path)),target=state.nodes.get(rec.target)
        if(source)await load(source,true)
        if(state.externalSource?.current?.path===parentPath(rec.file.path))await loadSource(state.externalSource.current,true)
        if(target)await load(target,true)
      }catch(e){
        rec.reason=String(e);rec.checked=false;rec.failed=true;failed++
        if(oneOff){state.queue=state.queue.filter(r=>r.file.path!==rec.file.path);state.queue.push(rec)}
      }
    }
    if(oneOff){
      state.dropFiles=(state.dropFiles??[]).filter(file=>state.queue.some(rec=>rec.file.id===file.id&&rec.failed))
      if(!state.dropFiles.length&&!state.checked.size)state.destination=null
    }
    workspace.complete(ok,failed);feedback.complete(ok,failed);status(`이동 완료 ${ok}건 · 처리하지 못함 ${failed}건`+(historyWarnings.length?` · 기록 저장 실패 ${historyWarnings.length}건 (${historyWarnings.join(', ')})`:''))
  }catch(e){status('이동 중 오류 · '+e)}
  finally{workspace.stop();feedback.stop();state.busy=false;render()}
}
function folderMoveProblem(source,target){
  if(!source?.relative.length||!target)return '옮길 폴더와 위치를 다시 선택해 주세요.'
  if(source.relative.every((name,i)=>target.relative[i]===name))return '폴더를 자기 자신이나 하위 폴더로 옮길 수 없어요.'
  if(key(source.relative.slice(0,-1))===key(target.relative))return '이미 이 폴더에 있어요.'
  if(target.entries.some(entry=>entry.name.localeCompare(source.name,'ko',{sensitivity:'accent'})===0))return '목적지에 같은 이름이 있어요.'
  return ''
}
async function moveFolderFromField(sourceId,targetId){
  if(state.busy||state.closing||state.installing)return
  const source=state.nodes.get(sourceId),target=state.nodes.get(targetId)
  const problem=folderMoveProblem(source,target)
  if(problem){status(problem);return}
  treeExpansion.cancel();state.busy=true;applyBusy()
  try{
    const to=target.path.replace(/[\\/]+$/u,'')+'\\'+source.name
    if(!await confirmMoves([{name:source.name,from:source.path,to,directory:true}],0))return
    const result=await invoke('move_folder',{sourceId,targetId})
    let mailWarning = ''
    try {
      relocateMailFolders(state.root.path, result.sourcePath, result.destinationPath)
      outlookLinks?.invalidate()
    }
    catch { mailWarning = ' · 메일 연결 경로를 갱신하지 못했어요.' }
    const parent=folderNodes().find(node=>key(node.relative)===key(source.relative.slice(0,-1)))
    const movedPaths=[source.path+'\\',source.path+'/']
    const insideMoved=path=>movedPaths.some(prefix=>path.startsWith(prefix))
    // Paths and native IDs for the moved subtree must be read afresh.
    state.queue=state.queue.filter(rec=>!insideMoved(rec.file.path))
    state.dropFiles=[];state.quickSuggestion=null
    if(state.nodes.get(state.source)?.path===source.path||insideMoved(state.nodes.get(state.source)?.path??'')){
      state.source=parent?.id??state.root.id
      fileSelection.reset()
    }
    state.selected=targetId;target.opened=true
    await Promise.all([parent,target].filter(Boolean).map(async node=>{
      if(node.loading)await node.loading
      await load(node,true)
    }))
    status(result.status+' · '+source.name+mailWarning)
    await refreshHistory()
  }catch(e){status('폴더 이동 실패 · '+e)}
  finally{state.busy=false;render()}
}
function dropFilesOnFolder(files,target){
  if(!state.nodes.has(target))return
  treeExpansion.cancel();state.destination=null;state.quickSuggestion=null;state.dropFiles=files
  if(setDestination(target,{dropped:true})){if(!columnView.isExpanded())return moveSelected();return}
  render();status('선택한 파일의 원본과 다른 목적지를 골라 주세요.')
}
function startFolderDrag(event,node){
  if(!node.relative.length||state.busy||state.closing||state.installing||event.button!==0)return
  state.drag={folder:node,files:[],x:event.clientX,y:event.clientY,active:false}
}
let externalDragCount=0
 dragAssist=createDragAssist({viewport:$('tree'),isBusy:()=>state.busy||state.closing||state.installing,folderAt:dropFolder,describe:id=>{
  const node=state.nodes.get(id);if(!node)return null
  const files=state.drag?.files??[];return {id,name:node.name,path:node.path,opened:node.opened,canDrop:state.drag?.folder?!folderMoveProblem(state.drag.folder,node):files.every(f=>parentPath(f.path)!==node.path)}
 },expand:async id=>{if(state.busy||state.closing||state.installing)return;const node=state.nodes.get(id);if(!node||node.opened)return;$('search').value='';node.opened=true;renderTree();await load(node)}})
function startDrag(event,file){
  if(state.busy||state.closing||state.installing||event.button!==0)return
  const files=state.checked.has(file.id)?sourceNode()?.entries.filter(e=>e.kind==='file'&&state.checked.has(e.id))??[file]:[file]
  state.drag={file,files,x:event.clientX,y:event.clientY,active:false}
}
function dropFolder(x,y){return document.elementFromPoint(x,y)?.closest(state.drag?.linkMail?'[data-folder],[data-tab-folder]':'[data-folder]')}
function clearHot(){document.querySelectorAll('.hot').forEach(n=>n.classList.remove('hot'))}
document.addEventListener('pointermove',event=>{
  const drag=state.drag;if(!drag||(drag.linkMail&&drag.pointer!==event.pointerId))return
  if(!event.buttons){state.drag=null;dragAssist.stop();$('drag-label').hidden=true;clearHot();return}
  if(!drag.active&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<6)return
  drag.active=true;window.getSelection()?.removeAllRanges()
  dragAssist.move(event.clientX,event.clientY,{count:drag.folder?1:drag.files.length,operation:drag.linkMail?'메일 연결':'이동'})
  clearHot();(dropFolder(event.clientX,event.clientY)??(!drag.linkMail&&document.elementFromPoint(event.clientX,event.clientY)?.closest('#transfer-panel')||null))?.classList.add('hot')
})
document.addEventListener('pointerup',event=>{
  const drag=state.drag
  if(drag?.linkMail&&drag.pointer!==event.pointerId)return
  const hit=drag?.active&&dropFolder(event.clientX,event.clientY)
  state.drag=null;dragAssist.stop();$('drag-label').hidden=true;clearHot()
  if(!drag?.active)return
  state.suppressClickUntil=Date.now()+300
  const target=hit?.dataset.folder??hit?.dataset.tabFolder
  if(drag.linkMail){
    const folder=state.nodes.get(target)
    if(folder)drag.linkMail(folder)
    return
  }
  if(drag.folder){
    if(target)void moveFolderFromField(drag.folder.id,target)
    else status('목적지 폴더 위에 놓아 주세요.')
  }else if(target)void dropFilesOnFolder(drag.files,target)
  else if(document.elementFromPoint(event.clientX,event.clientY)?.closest('#transfer-panel'))recommendDroppedFiles(drag.files)
  else status('이동할 폴더 위에 파일을 놓아 주세요.')
})
window.addEventListener('blur',()=>{state.drag=null;dragAssist.stop();$('drag-label').hidden=true;clearHot()})
document.addEventListener('pointercancel',()=>{state.drag=null;dragAssist.stop();clearHot()})
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&state.drag){state.suppressClickUntil=Date.now()+300;state.drag=null;dragAssist.stop();clearHot()}})
async function openEntry(id,directory){if(state.busy||state.closing||state.installing||!id)return;try{await invoke('open_entry',{id,directory});status(directory?'Windows 탐색기로 폴더를 열었어요.':'기본 프로그램에 파일 열기를 요청했어요.')}catch(e){status(String(e))}}
const newFolderDialog=$('new-folder-dialog'),newFolderName=$('new-folder-name')
const newFolderError=$('new-folder-error'),newFolderForm=$('new-folder-form')
let newFolderParent=null
$('new-folder').onclick=()=>{
 if(state.busy||state.closing||state.installing||state.connecting||!isTauri())return
 const parent=browsedFolder()
 if(!parent)return
 newFolderParent=parent
 $('new-folder-path').textContent=displayWorkspacePath(parent.path)
 newFolderError.textContent=''
 newFolderName.value=''
 newFolderDialog.showModal()
}
$('new-folder-cancel').onclick=()=>newFolderDialog.close()
newFolderDialog.addEventListener('cancel',event=>{if(state.busy)event.preventDefault()})
newFolderDialog.addEventListener('close',()=>{newFolderParent=null})
newFolderName.oninput=()=>{newFolderError.textContent=''}
newFolderForm.onsubmit=async event=>{
 event.preventDefault()
 const parent=newFolderParent,name=newFolderName.value
 if(!parent||state.busy||state.closing||state.installing)return
 if(hidden({name})){newFolderError.textContent='기본 목록에서 숨기는 이름이에요. 다른 이름을 입력해 주세요.';return}
 treeExpansion.cancel()
 state.busy=true
 newFolderError.textContent='폴더 만드는 중…'
 applyBusy()
 let created=false
 try{
  const entry=await invoke('create_folder',{parentId:parent.id,name})
  created=true
  parent.opened=true
  if(parent.loading)await parent.loading
  if(entry)cacheFolderEntries(parent,[entry])
  else await load(parent,true)
  status(name+' 폴더를 만들었어요.')
 }catch(e){
  if(created)status(name+' 폴더를 만들었어요. 목록 갱신이 필요해요.')
  else newFolderError.textContent=String(e)
 }finally{
  state.busy=false
  render()
  if(created)newFolderDialog.close()
  else newFolderName.focus()
 }
}
$('open-folder').onclick=()=>openEntry(sourceNode()?.id,true)
$('use-folder').onclick=useSelectedFolder
$('connect').onclick=chooseRoot;$('add-files').onclick=chooseFiles;$('approve').onclick=approve
$('search').oninput=()=>{treeExpansion.cancel();renderTree()}
$('view-columns').onclick=()=>setBrowseMode('columns')
$('view-map').onclick=()=>setBrowseMode('map')
$('view-graph').onclick=()=>setBrowseMode('graph')
$('view-tiles').onclick=()=>setBrowseMode('tiles')
$('map-expand').onclick=()=>{if(state.busy||state.closing||state.installing)return;const node=state.nodes.get(state.selected??state.root?.id);if(node){$('search').value='';void treeExpansion.expand(node,{current:()=>state.nodes.get(node.id)===node&&!state.busy&&!state.closing&&!state.installing})}}
$('map-collapse').onclick=()=>{if(state.busy||state.closing||state.installing)return;treeExpansion.cancel();for(const node of state.nodes.values())node.opened=node.id===state.root?.id;$('search').value='';renderTree()}
$('map-collapse-selected').onclick=()=>{if(state.busy||state.closing||state.installing)return;const branch=state.nodes.get(state.selected);if(!branch)return;treeExpansion.cancel();for(const n of folderNodes())if(branch.relative.every((v,i)=>n.relative[i]===v)){n.opened=false;n.initialOpened=false}$('search').value='';renderTree()}
$('map-stop').onclick=()=>treeExpansion.cancel()
$('refresh').onclick=async()=>{treeExpansion.cancel();if(state.busy||state.closing||state.installing)return;const id=browseMode==='columns'?columnView.currentFolder():state.selected;const node=state.nodes.get(id);if(node)await load(node,true)}
$('select-all').onchange=()=>fileSelection.all(visibleFiles().map(e=>e.id),$('select-all').checked)
$('clear-selection').onclick=()=>{resetMoveDraft();reflectFileSelection();renderTree();applyBusy()}
$('recommend-all').onclick=()=>{const node=sourceNode();if(node)addFiles(node.entries.filter(e=>state.checked.has(e.id)));workspace.openReview()}
$('clear-history').onclick=async()=>{
  if(state.busy||state.closing||state.installing)return
  state.busy=true;applyBusy()
  try{if(await confirm('이 PC의 이동 내역과 되돌리기 정보를 지울까요? 파일은 현재 위치에 남아요.',{title:'기록 지우기',kind:'warning'})){await invoke('clear_move_history');try{for(const key of Object.keys(localStorage))if(key.startsWith('minfolder.desktop.history:'))localStorage.removeItem(key)}catch{}await refreshHistory()}}catch(e){status(String(e))}finally{workspace.stop();feedback.stop();state.busy=false;render()}
}
$('learn-approvals').onchange=()=>{learning?.setEnabled($('learn-approvals').checked);learningControls()}
$('clear-learning').onclick=async()=>{if(!learning||state.busy||state.closing||state.installing)return;state.busy=true;applyBusy();try{if(await confirm('이 기준 폴더의 추천 기록을 지울까요? 이동 내역과 파일은 유지돼요.',{title:'추천 기록 지우기',kind:'warning'})){learning.clear();learningControls()}}finally{state.busy=false;applyBusy()}}
learningControls()
setupMapSearch({input:$('search'),isBusy:()=>state.busy||state.closing||state.installing,getTargets:()=>folderNodes().flatMap(n=>[{id:n.id,name:n.name,path:n.path,parentPath:parentPath(n.path),kind:'directory'},...n.entries.filter(e=>e.kind==='file').map(e=>({id:n.id,fileId:e.id,name:e.name,path:e.path,parentPath:n.path,kind:'file'}))]),choose:target=>{browseMap(target.id);if(target.kind==='file')status('파일이 있는 폴더를 표시했어요. 원본 파일 선택은 유지됩니다.')},openFile:target=>openEntry(target.fileId,false)})
navigation=setupWorkspaceKeyboard({map:$('tree'),files:$('files'),search:$('search'),sourceSearch:$('source-search'),isBusy:()=>state.busy||state.closing||state.installing||!!state.drag,scope:()=>state.epoch,current:()=>state.selected,choose:browseMap,
 model:()=>{const nodes=folderNodes(),byPath=new Map(nodes.map(n=>[key(n.relative),n.id]));return new Map(nodes.map(n=>[n.id,{id:n.id,parent:n.relative.length?byPath.get(key(n.relative.slice(0,-1))):null,opened:n.opened}]))},
 toggle:async(id,opened)=>{const node=state.nodes.get(id);if(!node)return;treeExpansion.cancel();for(const parent of folderNodes())if(parent.relative.every((v,i)=>node.relative[i]===v))parent.initialOpened=false;node.opened=opened;renderTree();if(opened)await load(node)},selectAll:()=>fileSelection.all(visibleFiles().map(f=>f.id),true)})
$('pin-current').onclick=()=>{if(state.busy||state.closing||state.installing)return;const node=browsedFolder();if(!node)return;const pinned=pinnedPaths(),saved=pinned.some(p=>key(p)===key(node.relative))?pinned.filter(p=>key(p)!==key(node.relative)):[node.relative,...pinned].slice(0,20);try{localStorage.setItem(pinKey(),JSON.stringify(saved));renderPins()}catch{status('고정 폴더를 저장하지 못했어요.')}}
const settings=$('settings');let settingsReturnFocus=true
function openSettings(){settingsReturnFocus=true;if($('app-info').open)$('app-info').close();if(!settings.open)settings.show();$('settings-close').focus()}
$('settings-open').onclick=openSettings;$('open-settings').onclick=openSettings;$('settings-close').onclick=()=>settings.close()
settings.addEventListener('close',()=>{if(settingsReturnFocus)$('settings-open').focus()})
settings.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();settings.close()}})
document.addEventListener('pointerdown',e=>{if(settings.open&&!settings.contains(e.target)&&!e.target.closest('#settings-open,#open-settings')){settingsReturnFocus=false;settings.close()}})
$('settings-update').onclick=()=>{settingsReturnFocus=false;settings.close();$('window-version').click()}
setupWorkspaceLayout({workspace:document.querySelector('main'),panes:document.querySelector('.work-panels'),horizontal:$('resize-explorer'),vertical:$('resize-source'),storageKey:'minfolder.map-layout.v2',mapFirst:true,fixedHeight:96,defaultLowerMin:332})
setBrowseMode(browseMode,false)
render()
document.body.classList.remove('app-starting')
if(isTauri()){
  const win=getCurrentWindow()
  await win.onCloseRequested(createCloseHandler({
    isBusy:()=>state.busy,isInstalling:()=>state.installing,hasPendingWork:()=>state.queue.length>0,
    confirmClose:()=>confirm('이동 대기 목록은 종료하면 비워져요. 파일은 현재 위치에 그대로 남습니다. 창을 닫을까요?',{title:'MinFolder 종료',kind:'warning'}),
    destroy:()=>{viewMemory.flush();return win.destroy()},setClosing:value=>{state.closing=value;applyBusy()},onError:status
  }))
  shell=await setupWindowShell({isBusy:()=>state.busy||state.closing||state.installing,hasPendingWork:()=>state.queue.length>0,onError:status,onInstallState:value=>{state.installing=value;applyBusy()}})
  await getCurrentWindow().onDragDropEvent(({payload})=>{
    if(state.busy||state.closing||state.installing)return
    if(payload.type==='leave'){externalDragCount=0;dragAssist.stop();clearHot();return}
    if(payload.type!=='over'&&payload.type!=='drop'&&payload.type!=='enter')return
    const x=payload.position.x/window.devicePixelRatio,y=payload.position.y/window.devicePixelRatio
    if(payload.paths?.length)externalDragCount=payload.paths.length
    if(payload.type!=='drop')dragAssist.move(x,y,{count:externalDragCount,operation:'이동'})
    const folder=dropFolder(x,y),area=document.elementFromPoint(x,y)?.closest('.review-panel,.transfer-panel')
    clearHot();(folder||area)?.classList.add('hot')
    if(payload.type==='drop'){externalDragCount=0;dragAssist.stop();clearHot();if(folder||area)void importPaths(payload.paths,folder?.dataset.folder??'',!folder&&area?.id==='transfer-panel');else status('폴더 상자 또는 파일 분류 영역에 놓아 주세요.')}
  })
  const saved=read('minfolder.desktop.root',null)
  if(saved)requestAnimationFrame(()=>setTimeout(()=>{
    if(state.root||state.connecting||state.closing)return
    void connect(saved).catch(e=>status('기억한 폴더에 접근하지 못했어요. 폴더를 다시 연결해 주세요. '+e))
  },0))
}else{shell=await setupWindowShell({isBusy:()=>false,onError:status,onInstallState:()=>{}});status('Windows 앱에서 폴더 연결과 실제 이동을 사용할 수 있어요. 현재 화면은 미리보기예요.');$('connect').disabled=true;$('add-files').disabled=true}
