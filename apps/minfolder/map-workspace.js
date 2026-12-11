import {bindFileActivation,markFile} from './file-activation.js'
const element=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}

// Only animate deliberate view changes. The app keeps handling input throughout.
export function showWorkspaceView(panel, mode, views) {
 const changed=panel.dataset.view!==mode
 const main=panel.closest('main'),toggle=main.querySelector('.file-work-toggle')
 if(changed&&toggle){
  toggle.hidden=mode==='columns'
  let open=mode==='columns'
  try{open||=localStorage.getItem('minfolder.file-work.'+mode)==='open'}catch{}
  toggle.setAttribute('aria-expanded',String(open))
  main.classList.toggle('browse-only',!open)
 }
 panel.dataset.view=mode
 for(const [name,view] of Object.entries(views))view.hidden=name!==mode
 if(changed)pulse(views[mode],[
  {opacity:.6,transform:'translateY(3px)'},
  {opacity:1,transform:'translateY(0)'}
 ],150)
}

function pulse(element,frames,duration) {
 if(!element?.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 element.animate(frames,{duration,easing:'cubic-bezier(.2,.65,.3,1)'})
}
export function displayWorkspacePath(path=''){
 return path.replace(/^\\\\\?\\UNC\\/i,'\\\\').replace(/^\\\\\?\\(?=[A-Z]:\\)/i,'')
}

export function createMapWorkspace({native=false,isBusy,onMove,onUseTarget,onPickTarget,onHistory}){
 const $=id=>document.getElementById(id),main=document.querySelector('main'),panes=document.querySelector('.work-panels,.right'),review=document.querySelector('.review-panel,.results')
 main.classList.add('map-workspace');document.body.classList.add('map-first')
 const shortcuts=document.querySelector('.pinbar');shortcuts.classList.add('workspace-shortcuts');shortcuts.setAttribute('aria-label','고정 폴더 바로가기');shortcuts.setAttribute('role','navigation')
 const label=element('span','고정 폴더','shortcuts-label');shortcuts.replaceChildren(label,$(native?'pin-current':'pin'),$('pins'));document.querySelector('.map-toolbar,.map-controls').before(shortcuts)
 const toolbar=document.querySelector('.map-toolbar,.map-controls'),secondary=element('div',undefined,'map-secondary');toolbar.before(secondary);secondary.append(shortcuts,toolbar)
 const options=element('details',undefined,'map-display-options'),summary=element('summary','표시 옵션'),body=element('div');options.append(summary,body);const controls=toolbar.querySelector('.map-options')??toolbar;for(const node of [...controls.children])if(!['map-fit','map-expand','map-collapse'].includes(node.id)&&!node.classList.contains('map-camera'))body.append(node);controls.prepend(options);$('map-fit').textContent='선택 경로 맞춤';$('map-fit').title='선택한 경로를 중심으로 지도를 맞춥니다.';$('map-expand').textContent='하위 2단계 펼치기';$('map-collapse').textContent='모두 접기';const collapse=element('button','선택 가지 접기');collapse.id='map-collapse-selected';collapse.type='button';$('map-collapse').before(collapse);const stop=element('button','펼침 중지');stop.id='map-stop';stop.hidden=true;stop.type='button';controls.append(stop);const expandState=element('span','','tree-expansion-state');expandState.id='tree-expansion-state';expandState.setAttribute('role','status');expandState.setAttribute('aria-live','polite');shortcuts.append(expandState)
 const workToggle=element('button','파일 작업','file-work-toggle')
 workToggle.type='button';workToggle.title='아래 파일 작업 영역 열기 또는 접기'
 workToggle.setAttribute('aria-expanded','false')
 workToggle.onclick=()=>{
  const open=!main.classList.toggle('browse-only')
  workToggle.setAttribute('aria-expanded',String(open))
  const mode=main.querySelector('[data-view]')?.dataset.view
  try{localStorage.setItem('minfolder.file-work.'+mode,open?'open':'closed')}catch{}
 }
 secondary.append(workToggle)
 const tools=element('dialog',undefined,'workspace-tools'),close=element('button','닫기','tools-close');tools.id='workspace-tools';tools.setAttribute('aria-label','이동 대기 및 이동 내역');close.type='button';close.onclick=()=>tools.close();tools.append(review);document.body.append(tools)
 review.querySelector('.heading').append(close)
 let opener=null
 tools.addEventListener('close',()=>{if(opener?.isConnected&&(document.activeElement===document.body||tools.contains(document.activeElement)))opener.focus()})
 tools.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();tools.close()}})
 function open(history=false){opener=document.activeElement;if(!tools.open)native?tools.show():tools.showModal();history?onHistory():$('tab-queue').click();close.focus()}
 const panel=element('section',undefined,'transfer-panel');panel.id='transfer-panel';panel.setAttribute('aria-labelledby','transfer-title');const title=element('h2','이동할 폴더');title.id='transfer-title'
 const path=element('p','지도에서 폴더를 선택하세요.','transfer-path');path.id='transfer-path';path.tabIndex=-1;const count=element('div','','transfer-count');count.id='transfer-count'
 const heading=element('div',undefined,'transfer-heading'),useFolder=$('use-folder');useFolder.textContent=onUseTarget?'탐색 폴더를 원본으로':'이 폴더를 원본으로';useFolder.title='이 폴더를 원본으로 변경하고 파일 선택을 해제합니다.';heading.append(title,useFolder)
 if(native)panel.classList.add('native-transfer')
 const copyPath=element('button','경로 복사','destination-copy-path')
 copyPath.type='button';copyPath.hidden=true
 const manualCopy=element('label','Ctrl+C로 복사하세요.','destination-manual-copy')
 const copyInput=element('input')
 copyInput.type='text';copyInput.readOnly=true;copyInput.setAttribute('aria-label','복사할 전체 경로')
 manualCopy.append(copyInput);manualCopy.hidden=true
 if(native)heading.append(copyPath)
 const locationState=element('span',undefined,'destination-state');locationState.hidden=true
 const destinationActions=element('div',undefined,'destination-actions'),useTarget=element('button','추천 위치 사용'),pickTarget=element('button','다른 목적지 선택'),useBrowse=element('button','탐색 위치 사용')
 useTarget.id='use-move-destination';pickTarget.id='pick-move-destination';useBrowse.id='use-browsed-destination'
 useTarget.type=pickTarget.type=useBrowse.type='button';destinationActions.append(useTarget,useBrowse,pickTarget);destinationActions.hidden=true
 pickTarget.onclick=()=>onPickTarget?.(pickTarget)
 const dropHint=element('p','파일을 여기에 놓으면 이동할 폴더를 추천해요.','transfer-drop-hint')
 const selectedFiles=element('ul',undefined,'transfer-file-names');selectedFiles.setAttribute('aria-label','이동 대상 파일')
 const selectedBlock=element('div',undefined,'transfer-selection'),selectedLabel=element('strong',undefined,'transfer-selection-label')
 const originsBlock=element('div',undefined,'transfer-origins'),originList=element('ul')
 originsBlock.append(element('strong','현재 위치'),originList)
 selectedBlock.append(selectedLabel,selectedFiles);selectedBlock.hidden=true
 const toggleFiles=element('button',undefined,'transfer-files-toggle')
 if(native){
  toggleFiles.type='button'
  selectedFiles.id='transfer-selected-files'
  toggleFiles.setAttribute('aria-controls',selectedFiles.id)
  selectedBlock.append(toggleFiles)
  toggleFiles.onclick=()=>setFilesExpanded(toggleFiles.getAttribute('aria-expanded')!=='true')
 }
 function setFilesExpanded(expanded){
  const extra=selectedFiles.childElementCount-1
  toggleFiles.hidden=extra<1
  toggleFiles.textContent=expanded?'접기':`외 ${extra}개 ▾`
  toggleFiles.setAttribute('aria-expanded',String(expanded))
  selectedBlock.classList.toggle('files-expanded',expanded)
 }
 let shownFiles='',shownDestination='',shownOrigins=''
 const contents=element('div',undefined,'destination-contents');contents.id='destination-contents';contents.setAttribute('aria-label','선택 폴더 내용')
 const collision=element('p','','destination-conflicts');collision.id='destination-conflicts';collision.setAttribute('role','status');let previewKey='',previewFolder=''
 function preview(data,names=[]){
  const {id='',entries=[],loading=false,slow=false,error='',done=false,navigate,openFile,more,retry}=data??{}
  const signature=JSON.stringify([id,entries.map(e=>[e.id,e.path,e.name,e.kind]),loading,slow,error,done,isBusy()]);
  const existing=new Set(entries.map(e=>e.name.normalize('NFC').toLowerCase())),conflicts=names.filter(name=>existing.has(name.normalize('NFC').toLowerCase()));
  collision.textContent=conflicts.length?`같은 이름 ${conflicts.length}개 · 덮어쓰지 않아요.`:'';collision.hidden=!conflicts.length
  if(signature===previewKey)return;previewKey=signature;const scroll=previewFolder===id?contents.scrollTop:0;previewFolder=id;contents.replaceChildren()
  const summary=element('p',!id?'폴더를 누르면 이곳에서 내용을 확인할 수 있어요.':error?'폴더를 읽지 못했어요. '+error:loading?(slow?'이 폴더의 응답을 기다려요. 다른 가지는 계속 탐색할 수 있어요.':'폴더 내용을 읽는 중…'):entries.length?`폴더 ${entries.filter(e=>e.kind==='directory').length}개 · 파일 ${entries.filter(e=>e.kind==='file').length}개${done?'':' · 읽은 항목 기준'}`:done?'빈 폴더예요.':'내용을 읽는 중…','destination-summary');contents.append(summary);contents.setAttribute('aria-busy',String(loading))
  if(error){const b=element('button','다시 읽기');b.type='button';b.disabled=isBusy();b.onclick=async()=>{await retry?.();path.focus({preventScroll:true})};contents.append(b);return}
  for(const entry of entries){
   const row=element('div',undefined,'destination-entry'),icon=element('span',entry.kind==='directory'?'폴더':'파일','destination-kind');
   const name=element(entry.kind==='directory'||openFile?'button':'span',entry.name);name.title=entry.name
   if(entry.kind==='directory'){name.type='button';name.disabled=isBusy();name.onclick=()=>{navigate?.(entry);path.focus()}}
   if(entry.kind==='file'&&openFile){name.type='button';name.disabled=isBusy();bindFileActivation(name,{select:()=>markFile(name),open:()=>openFile(entry),available:()=>!isBusy()});const launch=element('button','열기','destination-file-open');launch.type='button';launch.setAttribute('aria-label',entry.name+' 열기');launch.disabled=isBusy();launch.onclick=()=>openFile(entry);row.append(icon,name,launch)}else row.append(icon,name);contents.append(row)
  }
  if(id&&!done&&!loading){const b=element('button','다음 항목 불러오기');b.type='button';b.disabled=isBusy();b.onclick=async()=>{await more?.();path.focus({preventScroll:true})};contents.append(b)}
  contents.scrollTop=scroll
 }
 const progress=element('progress');progress.id='transfer-progress';progress.hidden=true;const message=element('p','','transfer-message');message.id='transfer-message';message.setAttribute('role','status')
 const move=element('button','이동 검토','primary');move.id='move-selected';move.type='button';move.onclick=onMove;move.disabled=true;move.dataset.unavailable='true'
 const location=element('div',undefined,'destination-location'),fullPath=element('small','','destination-full-path');fullPath.id='transfer-full-path';location.append(locationState,path,fullPath);panel.append(heading,location,dropHint,selectedBlock,originsBlock,count,destinationActions,contents,collision,progress,message,move);panes.append(panel)
 if(native)heading.after(manualCopy,selectedBlock)
 let copyFeedbackTimer
 if(native)copyPath.onclick=async()=>{
  const value=fullPath.textContent
  try{
   await navigator.clipboard.writeText(value)
   if(fullPath.textContent!==value)return
   manualCopy.hidden=true
   copyPath.textContent='복사됨'
   clearTimeout(copyFeedbackTimer)
   copyFeedbackTimer=setTimeout(()=>{copyPath.textContent='경로 복사'},1400)
  }catch{
   if(fullPath.textContent!==value)return
   manualCopy.hidden=false
   copyInput.value=value
   copyInput.focus()
   copyInput.select()
  }
 }
 const queueLabel=native?'이동 대기':'이동·복사 대기'
 const footer=document.querySelector('footer'),actions=element('span',undefined,'workspace-utilities'),recommend=element('button',queueLabel),history=element('button','이동 내역')
 recommend.id='open-review';history.id='open-history';recommend.type=history.type='button';recommend.onclick=()=>open(false);history.onclick=()=>open(true);actions.append(recommend,history);footer.append(actions)
 return {openReview:()=>open(false),openHistory:()=>open(true),
  placeTransfer(slot){const host=slot??panes;if(panel.parentElement!==host)host.append(panel)},

  render({count:selected=0,path:target='',label='',valid=false,operation='이동',queued=0,preview:listing,names=[],origins=[],showFileNames=false,recommendation=null,destinationState=null,destinationChoice=null,browseChoice=null}){preview(listing,(valid||destinationChoice)?names:[])
   panel.dataset.destinationState=destinationState??''
   locationState.hidden=!destinationState||!target||!selected
   locationState.textContent=destinationState==='confirmed'?'목적지 지정됨':destinationState==='suggested'?'추천 위치':'탐색 위치'
   destinationActions.hidden=!onUseTarget||!selected
   pickTarget.textContent=native&&selected>1?'공통 목적지 선택':'다른 목적지 선택'
   useTarget.hidden=!destinationChoice||destinationState==='confirmed'
   useTarget.textContent=destinationState==='suggested'?'추천 위치 사용':'탐색 위치 사용'
   useTarget.onclick=()=>onUseTarget?.(destinationChoice)
   useBrowse.hidden=!browseChoice
   useBrowse.onclick=()=>onUseTarget?.(browseChoice)
   useTarget.disabled=pickTarget.disabled=useBrowse.disabled=isBusy()

   const displayedNames=native||showFileNames?names:names.slice(0,2)
   panel.classList.toggle('has-drop-files',showFileNames&&displayedNames.length>0)
   panel.classList.toggle('has-selection',selected>0)
   dropHint.hidden=selected>0
   selectedBlock.hidden=!displayedNames.length
   title.textContent=selected||!onUseTarget?`${operation}할 폴더`:'탐색 폴더'
   selectedLabel.textContent=`${operation}할 파일 ${selected}개`
   const fileKey=JSON.stringify([displayedNames,showFileNames])
   if(fileKey!==shownFiles){
    shownFiles=fileKey
    selectedFiles.replaceChildren()
    for(const name of displayedNames){const item=element('li',name);item.title=name;selectedFiles.append(item)}
    if(native)setFilesExpanded(showFileNames&&displayedNames.length>1)
   }

   const originKey=JSON.stringify(origins)
   originsBlock.hidden=!selected||!origins.length
   if(originKey!==shownOrigins){
    shownOrigins=originKey
    originList.replaceChildren(...origins.map(origin=>{
     const text=displayWorkspacePath(origin),item=element('li',text);item.title=text;return item
    }))
   }

   const destinationKey=JSON.stringify([target,label])
   if(destinationKey!==shownDestination){
    const wasRendered=!!shownDestination
    shownDestination=destinationKey
    const crumbs=label.split(' › ')
    const readablePath=displayWorkspacePath(target)
    path.replaceChildren()
    if(label){
     const name=element('strong',crumbs.at(-1),'destination-name')
     const parent=element('small',crumbs.slice(0,-1).join(' › '),'destination-parent')
     if(!native&&crumbs.length>1)path.append(parent)
     path.append(name)
     if(native&&crumbs.length>1)path.append(parent)
    }else path.textContent=readablePath||'이동할 폴더를 선택하세요.'
    path.title=readablePath
    fullPath.textContent=readablePath;fullPath.title=readablePath;fullPath.hidden=!target
    if(native){
     fullPath.classList.add('sr')
     manualCopy.hidden=true
     copyInput.value=''
     copyPath.hidden=!target
     clearTimeout(copyFeedbackTimer)
     copyPath.textContent='경로 복사'
     copyPath.title=readablePath
     panel.classList.toggle('has-location',!!target)
    }
    if(wasRendered&&target&&recommendation&&valid)pulse(location,[{backgroundColor:'var(--mint)'},{backgroundColor:'transparent'}],180)
   }

   count.replaceChildren();count.hidden=!selected&&!recommendation
   if(recommendation){
    const evidence=element('div',undefined,'recommendation-evidence');evidence.id='recommendation-evidence';evidence.setAttribute('role','status')
    evidence.append(element('b',recommendation.label),element('span',recommendation.reason))
    if(recommendation.candidates?.length){
     const candidates=element('div',undefined,'recommendation-candidates');candidates.setAttribute('aria-label','관련 계약 폴더 후보')
     for(const candidate of recommendation.candidates){
      const b=element('button',candidate.name+' 보기');b.type='button';b.title=displayWorkspacePath(candidate.path);b.disabled=isBusy();b.onclick=candidate.choose;candidates.append(b)
     }
     evidence.append(candidates)
    }
    count.append(evidence)
   }
   if(selected&&valid&&collision.hidden&&!listing?.done){
    count.append(element('small','나머지 항목의 이름 충돌은 실행 전에 확인해요.'))
   }
   move.textContent=selected?`${selected}개 ${operation} 검토`:'이동 검토'
   move.dataset.unavailable=String(!selected||!valid);move.disabled=isBusy()||!selected||!valid
   recommend.textContent=`${queueLabel} ${queued}건`
  },
  progress(n,total,name){progress.hidden=false;progress.max=total;progress.value=n-1;message.textContent=`${n}/${total} · ${name}`},
  complete(ok,failed){progress.hidden=true;message.textContent=`완료 ${ok}건`+(failed?` · 확인 필요 ${failed}건`:'');if(failed)open(false)},
  stop(){progress.hidden=true},reset(){previewKey='';tools.close();message.textContent='';progress.hidden=true}
 }
}

export function withPinRemoval(open,onRemove,isBusy){
 const item=element('span',undefined,'shortcut-item'),remove=element('button','×','shortcut-remove');remove.type='button';remove.setAttribute('aria-label',open.textContent+' 고정 해제');remove.title='고정 해제';remove.disabled=isBusy();remove.onclick=()=>{if(isBusy())return;onRemove();document.getElementById('pin-current')?.focus();document.getElementById('pin')?.focus()};item.append(open,remove);return item
}

export function pinLabel(path,rootName){const leaf=path.at(-1),context=path[0]==='계약별공사자료'?path[1]:path[0];return context&&context!==leaf?context+' · '+leaf:leaf||rootName}
