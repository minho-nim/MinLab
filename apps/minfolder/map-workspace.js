const element=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
export function createMapWorkspace({native=false,isBusy,onMove,onHistory,onRecommend}){
 const $=id=>document.getElementById(id),main=document.querySelector('main'),panes=document.querySelector('.work-panels,.right'),review=document.querySelector('.review-panel,.results')
 main.classList.add('map-workspace');document.body.classList.add('map-first')
 const tools=element('dialog',undefined,'workspace-tools'),close=element('button','닫기','tools-close');tools.id='workspace-tools';tools.setAttribute('aria-label','추천과 이동 내역');close.type='button';close.onclick=()=>tools.close();tools.append(close,review);document.body.append(tools)
 let opener=null
 tools.addEventListener('close',()=>{if(opener?.isConnected)opener.focus()})
 tools.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();tools.close()}})
 function open(history=false){opener=document.activeElement;if(!tools.open)native?tools.show():tools.showModal();history?onHistory():$('tab-queue').click();close.focus()}
 const panel=element('section',undefined,'transfer-panel');panel.id='transfer-panel';panel.setAttribute('aria-labelledby','transfer-title');const title=element('h2','옮길 위치');title.id='transfer-title'
 const path=element('p','지도에서 목적지 폴더를 선택하세요.','transfer-path');path.id='transfer-path';const count=element('p','원본 파일을 선택한 뒤 목적지 폴더를 누르세요.','transfer-count');count.id='transfer-count'
 const progress=element('progress');progress.id='transfer-progress';progress.hidden=true;const message=element('p','','transfer-message');message.id='transfer-message';message.setAttribute('role','status')
 const move=element('button','선택한 파일 이동','primary');move.id='move-selected';move.type='button';move.onclick=onMove;move.disabled=true;move.dataset.unavailable='true'
 panel.append(title,path,count,progress,message,move);panes.append(panel)
 const footer=document.querySelector('footer'),actions=element('span',undefined,'workspace-utilities'),recommend=element('button','추천 위치'),history=element('button','이동 내역 · 되돌리기')
 recommend.id='open-review';history.id='open-history';recommend.type=history.type='button';recommend.onclick=()=>{onRecommend?.();open(false)};history.onclick=()=>open(true);actions.append(recommend,history);footer.append(actions)
 return {openReview:()=>open(false),openHistory:()=>open(true),
  render({count:selected=0,path:target='',label='',valid=false,operation='이동',queued=0}){path.textContent=label||target||'지도에서 목적지 폴더를 선택하세요.';path.title=target;count.textContent=selected?`선택한 파일 ${selected}개를 이 위치로 ${operation}`:'원본 파일을 선택한 뒤 목적지 폴더를 누르세요.';move.textContent=selected?`선택한 ${selected}개 ${operation} →`:'선택한 파일 이동';move.dataset.unavailable=String(!selected||!valid);move.disabled=isBusy()||!selected||!valid;recommend.textContent='추천 위치'+(queued?` · ${queued}`:'')},
  progress(n,total,name){progress.hidden=false;progress.max=total;progress.value=n-1;message.textContent=`${n}/${total} · ${name}`},
  complete(ok,failed){progress.hidden=true;message.textContent=`완료 ${ok}건`+(failed?` · 확인 필요 ${failed}건`:'');if(failed)open(false)},
  stop(){progress.hidden=true},reset(){tools.close();message.textContent='';progress.hidden=true}
 }
}
