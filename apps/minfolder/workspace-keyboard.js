// Folder navigation never changes the source selection, queues files or approves a move.
export function setupWorkspaceKeyboard({map,files,search,sourceSearch,model,current,scope,choose,toggle,isBusy,selectAll}){
 let version=null,trail=[],cursor=-1,replaying=false
 function sync(){if(version!==scope()){version=scope();trail=[];cursor=-1}}
 function visit(id){sync();if(replaying)return;const old=current()??[...model().values()].find(n=>n.parent==null)?.id;if(cursor<0&&old!=null){trail=[old];cursor=0}if(trail[cursor]!==id){trail=trail.slice(0,cursor+1);trail.push(id);if(trail.length>50)trail.shift();cursor=trail.length-1}}
 function focus(id){requestAnimationFrame(()=>{if(document.activeElement!==document.body&&!map.contains(document.activeElement))return;const card=[...map.querySelectorAll('[data-folder]')].find(n=>n.dataset.folder===id);const button=card?.querySelector('.folder-name,.map-name');button?.focus({preventScroll:true});card?.scrollIntoView({block:'nearest',inline:'nearest'})})}
 function navigate(id){if(id==null||!model().has(id))return;search.value='';choose(id);focus(id)}
 function back(step){sync();for(let i=cursor+step;i>=0&&i<trail.length;i+=step)if(model().has(trail[i])){cursor=i;replaying=true;try{navigate(trail[i])}finally{replaying=false}return true}return false}
 const editing=target=>target?.matches('input,textarea,select,[contenteditable=true]')
 const blocked=()=>isBusy()||!!document.querySelector('dialog[open]')
 document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||blocked())return
  if((event.ctrlKey||event.metaKey)&&!event.altKey&&event.key.toLowerCase()==='f'){
   event.preventDefault();const input=files.closest('.files-panel,.selected-files')?.contains(event.target)?sourceSearch:search;input.focus();input.select();return
  }
  if(event.altKey&&!event.ctrlKey&&!event.metaKey&&['ArrowLeft','ArrowRight'].includes(event.key)&&model().size>0){event.preventDefault();back(event.key==='ArrowLeft'?-1:1)}
 })
 map.addEventListener('keydown',async event=>{
  if(event.defaultPrevented||blocked()||event.altKey||event.ctrlKey||event.metaKey||editing(event.target))return
  if(event.key==='Enter'&&!event.target.closest('.folder-name,.map-name'))return
  const card=event.target.closest('[data-folder]');if(!card||!event.target.closest('button'))return
  const nodes=model(),node=nodes.get(card.dataset.folder);if(!node||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter'].includes(event.key))return
  event.preventDefault()
  if(event.key==='ArrowUp'||event.key==='ArrowDown'){
   const siblings=[...map.querySelectorAll('[data-folder]')].map(n=>nodes.get(n.dataset.folder)).filter(n=>n?.parent===node.parent),index=siblings.findIndex(n=>n.id===node.id)
   navigate(siblings[Math.max(0,Math.min(siblings.length-1,index+(event.key==='ArrowDown'?1:-1)))]?.id)
  }else if(event.key==='ArrowLeft'){
   if(node.opened){await toggle(node.id,false);focus(node.id)}else navigate(node.parent)
  }else if(event.key==='ArrowRight'){
   if(!node.opened){await toggle(node.id,true);focus(node.id)}else navigate([...map.querySelectorAll('[data-folder]')].map(n=>nodes.get(n.dataset.folder)).find(n=>n?.parent===node.id)?.id)
  }else {navigate(node.id);await toggle(node.id,true);focus(node.id)}
 })
 files.addEventListener('keydown',event=>{
  if(event.defaultPrevented||blocked()||editing(event.target)&&!event.target.matches('input[type=checkbox]'))return
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='a'){event.preventDefault();selectAll();return}
  if(event.altKey||event.ctrlKey||event.metaKey)return
  const row=event.target.closest('.file-row,.entry'),check=row?.querySelector('[data-file-id]');if(!check)return
  if(event.key===' '&&!event.target.matches('input')){event.preventDefault();check.dispatchEvent(new MouseEvent('click',{bubbles:true,shiftKey:event.shiftKey}));return}
  if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return
  const rows=[...files.querySelectorAll('.file-row,.entry')].filter(n=>n.querySelector('[data-file-id]')),index=rows.indexOf(row)
  const next=event.key==='Home'?0:event.key==='End'?rows.length-1:Math.max(0,Math.min(rows.length-1,index+(event.key==='ArrowDown'?1:-1)))
  event.preventDefault();const target=rows[next]?.querySelector(event.target.matches('input')?'[data-file-id]':'.file-label,.source-file-name');target?.focus();target?.scrollIntoView({block:'nearest'})
 })
 const hint=document.createElement('p');hint.className='keyboard-help';hint.textContent='폴더: ↑↓ 같은 단계 · → 펼침/하위 · ← 접기/상위 · Enter 열기 · Alt+←/→ 이전/다음 · Ctrl+F 검색';document.querySelector('.map-display-options>div')?.append(hint)
 search.setAttribute('aria-keyshortcuts','Control+F');sourceSearch.setAttribute('aria-keyshortcuts','Control+F');map.title=hint.textContent
 return {visit,focus}
}
