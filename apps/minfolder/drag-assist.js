// Navigation assistance only: never queues, approves, or moves files.
export function createDragAssist({viewport,folderAt,describe,expand,isBusy,delay=650}){
 const feedback=document.createElement('div');feedback.id='drag-feedback';feedback.hidden=true;feedback.setAttribute('aria-hidden','true');const title=document.createElement('strong'),hint=document.createElement('span');const path=document.createElement('small');path.className='drag-target-path';feedback.append(title,path,hint);document.body.append(feedback)
 let point=null,hover=null,frame=0,last=0,scrolled=false
 function clear(){for(const node of viewport.querySelectorAll('.drag-hover,.drag-blocked'))node.classList.remove('drag-hover','drag-blocked')}
 function stop({resetNativeScroll=false}={}){
  point=null;hover=null;last=0;if(frame)cancelAnimationFrame(frame);frame=0
  // Chromium can keep its native HTML5 edge-scroll alive after Escape.
  // Reattach the same viewport only once the browser drag has ended.
  if(scrolled&&resetNativeScroll){const left=viewport.scrollLeft,top=viewport.scrollTop,marker=document.createComment('drag-scroll-reset');viewport.replaceWith(marker);marker.replaceWith(viewport);viewport.scrollTo({left,top,behavior:'instant'})}
  scrolled=false;clear();feedback.hidden=true
 }
 function tick(now){
  frame=0;if(!point||isBusy()){stop();return}
  const rect=viewport.getBoundingClientRect(),hit=document.elementFromPoint(point.x,point.y),inside=!viewport.hidden&&viewport.contains(hit)&&point.x>=rect.left&&point.x<=rect.right&&point.y>=rect.top&&point.y<=rect.bottom,elapsed=Math.min(40,last?now-last:16);last=now
  if(inside){
   const speed=(value,start,size)=>value<start+44?-Math.max(0,1-(value-start)/44):value>start+size-44?Math.max(0,1-(start+size-value)/44):0
   const left=viewport.scrollLeft,top=viewport.scrollTop
   viewport.scrollLeft+=speed(point.x,rect.left,viewport.clientWidth)*650*elapsed/1000
   viewport.scrollTop+=speed(point.y,rect.top,viewport.clientHeight)*650*elapsed/1000
   scrolled||=left!==viewport.scrollLeft||top!==viewport.scrollTop
  }
  const card=folderAt(point.x,point.y),info=card&&describe(card.dataset.folder??card.dataset.tabFolder)
  clear();if(card&&viewport.contains(card)){card.classList.add(info?.canDrop===false?'drag-blocked':'drag-hover')}
  if(inside&&card&&viewport.contains(card)&&info){
   if(hover?.id!==info.id)hover={id:info.id,at:now,attempted:false}
   if(!info.opened&&!hover.attempted&&now-hover.at>=delay){hover.attempted=true;Promise.resolve(expand(info.id)).catch(()=>{})}
  }else hover=null
  title.textContent=(point.operation==='메일 연결'?'메일 바로가기 연결':(point.count?'파일 '+point.count+'개 ':'파일 ')+point.operation)+(info?' → '+info.name:'')
  path.textContent=info?.path??'';path.hidden=!info?.path
  hint.textContent=info?.canDrop===false?'현재 위치 · 다른 폴더를 고르세요.':info&&!info.opened&&inside&&viewport.contains(card)?'잠시 멈추면 하위 폴더가 펼쳐져요.':info?(point.operation==='메일 연결'?'놓으면 이 폴더에 바로가기를 만들어요.':'놓은 뒤 승인하면 처리해요.'):'목적지 폴더 위에 놓으세요.'
  feedback.hidden=false;feedback.style.left=Math.max(8,Math.min(innerWidth-360,point.x+14))+'px';feedback.style.top=Math.max(8,Math.min(innerHeight-68,point.y+14))+'px'
  if(point&&inside)frame=requestAnimationFrame(tick)
 }
 function move(x,y,{count=0,operation='이동'}={}){if(!Number.isFinite(x)||!Number.isFinite(y)||isBusy()){stop();return}point={x,y,count,operation};if(!frame)frame=requestAnimationFrame(tick)}
 window.addEventListener('blur',stop);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')stop()})
 return {move,stop,active:()=>point!==null}
}
