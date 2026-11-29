// A second view of the current source, using the same selection and file actions.
export function createInlineFiles({getState,onOpen,onMove,onAll,onClear,isBusy,isAvailable}){
 const $=id=>document.getElementById(id),el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n},viewport=$('tree')
 const panel=el('section',null,'inline-files-panel');panel.id='inline-files';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','지도 옆 원본 파일');panel.tabIndex=-1
 const header=el('div',null,'inline-files-heading'),title=el('h3'),close=el('button','×','inline-files-close');close.type='button';close.setAttribute('aria-label','지도 옆 파일 목록 닫기');header.append(title,close)
 const controls=el('div',null,'source-toolbar'),fields={}
 for(const id of ['source-search','source-type','source-sort']){const original=$(id),field=original.cloneNode(true);field.id='inline-'+id;fields[id]=field;field.addEventListener(id==='source-search'?'input':'change',()=>{original.value=field.value;original.dispatchEvent(new Event(id==='source-search'?'input':'change',{bubbles:true}))});controls.append(field)}
 const selection=el('div',null,'inline-files-selection'),all=el('input'),label=el('label'),count=el('span'),clear=el('button','선택 해제');all.type='checkbox';all.id='inline-select-all';label.append(all,document.createTextNode(' 보이는 파일 전체 선택'));clear.type='button';selection.append(label,count,clear)
 const list=el('div',null,'inline-files-list');list.id='inline-file-list'
 const footer=el('div',null,'inline-files-footer'),target=el('p'),message=el('p'),move=el('button','선택한 파일 이동','primary');move.id='inline-move';move.type='button';message.setAttribute('role','status');footer.append(target,message,move);panel.append(header,controls,selection,list,footer);viewport.parentElement.append(panel)
 const open=el('button','옆에서 파일 보기');open.type='button';open.id='open-inline-files';open.setAttribute('aria-controls',panel.id);open.setAttribute('aria-expanded','false');open.title='폴더 더블클릭 또는 Shift+Enter로 옆에서 파일을 봅니다. 파일 선택 중에는 현재 원본을 유지합니다.';document.querySelector('.map-options,.map-controls').append(open)
 let source=null,signature='',frame=0,manual=null,moving=null
 title.tabIndex=0;title.title='제목을 끌거나 방향키로 목록을 이동할 수 있어요.'
 function position(){
  if(panel.hidden)return
  const area=viewport.getBoundingClientRect(),anchor=[...viewport.querySelectorAll('.map-folder')].find(n=>n.dataset.folder===source)?.getBoundingClientRect()??area,width=Math.min(540,innerWidth-24),height=Math.min(420,Math.max(360,area.height-16),innerHeight-80)
  let left=anchor.right+12;if(left+width>innerWidth-12)left=anchor.left-width-12
  left=Math.max(12,Math.min(innerWidth-width-12,manual?.left??left));const top=Math.max(12,Math.min(innerHeight-height-12,manual?.top??Math.max(area.top+8,Math.min(anchor.top,area.bottom-height-8))))
  Object.assign(panel.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'})
 }
 function place(){if(!frame&&!panel.hidden)frame=requestAnimationFrame(()=>{frame=0;position()})}
 function dismiss(focus=false){if(panel.hidden)return;if(moving&&header.hasPointerCapture?.(moving.id))header.releasePointerCapture(moving.id);moving=null;manual=null;panel.hidden=true;open.setAttribute('aria-expanded','false');signature='';if(focus){const card=[...viewport.querySelectorAll('.map-folder')].find(n=>n.dataset.folder===source);(card?.querySelector('.folder-name,.map-name')??open).focus({preventScroll:true})}source=null}
 function refresh(){
  const available=isAvailable();open.dataset.unavailable=String(!available||viewport.hidden);open.disabled=isBusy()||!available||viewport.hidden
  if(panel.hidden)return
  const state=getState()
  if(!state||state.sourceId!==source||viewport.hidden){dismiss();return}
  title.textContent=state.name+' · 읽은 파일 '+state.total+'개';title.title=state.path+' · 제목을 끌거나 방향키로 목록 이동';count.textContent=$('selection-count').textContent;count.title='아래 원본 목록과 같은 파일 선택입니다.'
  all.checked=$('select-all').checked;all.indeterminate=$('select-all').indeterminate;all.disabled=isBusy()||!state.files.length;all.dataset.unavailable=String(!state.files.length);clear.disabled=isBusy()||!state.selected.size;clear.dataset.unavailable=String(!state.selected.size)
  for(const [id,field]of Object.entries(fields)){if(field.value!==$(id).value)field.value=$(id).value;field.disabled=isBusy()}
  target.textContent=state.canMove?'목적지 · '+state.target:'파일을 선택하고 지도에서 다른 목적지를 고르세요.';target.title=state.target;message.textContent=state.message||'';message.hidden=!message.textContent
  move.textContent=state.selected.size?`선택한 ${state.selected.size}개 이동 →`:'선택한 파일 이동';move.disabled=isBusy()||!state.canMove;move.dataset.unavailable=String(!state.canMove)
  const next=JSON.stringify([source,state.files.map(f=>[state.id(f),f.name,state.stamp(f)]),state.loading,state.error,state.done,fields['source-search'].value,fields['source-type'].value,fields['source-sort'].value])
  if(next!==signature){
   const active=list.contains(document.activeElement)?document.activeElement:null,focus=active?.dataset.focusKey,fileId=active?.dataset.fileId,scroll=list.scrollTop;signature=next;list.replaceChildren()
   if(state.error){list.append(el('p','파일 목록을 읽지 못했어요. '+state.error,'empty'));const retry=el('button','다시 읽기');retry.type='button';retry.onclick=state.retry;list.append(retry)}
   else{
    for(const file of state.files){const row=state.row(file);for(const n of row.querySelectorAll('[data-focus-key]'))n.dataset.focusKey='inline:'+n.dataset.focusKey;list.append(row)}
    if(!state.files.length){list.append(el('p',state.loading?'파일 목록을 읽는 중…':state.total?'검색·필터에 맞는 파일이 없어요.':'표시할 파일이 없어요.','empty'));if(state.total){const reset=el('button','검색·필터 초기화');reset.type='button';reset.onclick=()=>{$('source-search').value='';$('source-type').value='all';$('source-type').dispatchEvent(new Event('change',{bubbles:true}));fields['source-search'].focus()};list.append(reset)}}
    if(!state.done){const more=el('button',state.loading?'읽는 중…':'다음 항목 읽기');more.type='button';more.disabled=!!state.loading||isBusy();more.dataset.unavailable=String(!!state.loading);more.onclick=state.more;list.append(more)}
   }
   list.scrollTop=scroll
   if(active){const nodes=[...list.querySelectorAll('button,input')],replacement=focus?nodes.find(n=>n.dataset.focusKey===focus):nodes.find(n=>n.dataset.fileId===fileId);(replacement??fields['source-search']).focus({preventScroll:true})}
  }
  for(const b of list.querySelectorAll('button'))b.disabled=isBusy()||b.dataset.unavailable==='true'
  for(const check of list.querySelectorAll('[data-file-id]')){check.checked=state.selected.has(check.dataset.fileId);check.disabled=isBusy();check.closest('.file-row,.entry')?.classList.toggle('selected',check.checked)}
  place()
 }
 function show(id){source=id;signature='';manual=null;panel.hidden=false;open.setAttribute('aria-expanded','true');refresh();position();close.focus({preventScroll:true})}
 header.addEventListener('pointerdown',event=>{if(event.button!==0||event.target.closest('button'))return;event.preventDefault();const rect=panel.getBoundingClientRect();moving={id:event.pointerId,x:event.clientX,y:event.clientY,left:rect.left,top:rect.top};header.setPointerCapture(event.pointerId)})
 header.addEventListener('pointermove',event=>{if(!moving||moving.id!==event.pointerId)return;manual={left:moving.left+event.clientX-moving.x,top:moving.top+event.clientY-moving.y};position()})
 const endMove=event=>{if(!moving||moving.id!==event.pointerId)return;moving=null;if(header.hasPointerCapture?.(event.pointerId))header.releasePointerCapture(event.pointerId)}
 for(const type of ['pointerup','pointercancel','lostpointercapture'])header.addEventListener(type,endMove)
 title.onkeydown=event=>{const delta={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]}[event.key];if(!delta)return;event.preventDefault();const rect=panel.getBoundingClientRect();manual={left:rect.left+delta[0],top:rect.top+delta[1]};position()}
 open.onclick=()=>onOpen();close.onclick=()=>dismiss(true);all.onchange=()=>onAll(all.checked);clear.onclick=onClear;move.onclick=onMove
 viewport.addEventListener('click',event=>{const card=event.target.closest('.map-folder');if(event.detail===2&&card&&!event.target.closest('.toggle,.map-toggle')){event.preventDefault();event.stopImmediatePropagation();onOpen(card.dataset.folder)}},true)
 viewport.addEventListener('keydown',event=>{const card=event.target.closest('.map-folder');if(event.key==='Enter'&&event.shiftKey&&card){event.preventDefault();event.stopImmediatePropagation();onOpen(card.dataset.folder)}},true)
 document.addEventListener('pointerdown',event=>{if(panel.hidden||panel.contains(event.target)||event.target.closest('#open-inline-files'))return;if(event.target.closest('#tree .map-folder')&&getState()?.selected.size)return;dismiss()},true)
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('dialog[open]')&&!panel.hidden){event.preventDefault();dismiss(true)}})
 viewport.addEventListener('scroll',place,{passive:true});window.addEventListener('resize',place);document.addEventListener('wheel',place,{passive:true});document.addEventListener('click',place)
 return {show,close:dismiss,refresh}
}
