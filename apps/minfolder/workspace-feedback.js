// History occupies the review side panel; it never overlays the file list.
export function setupFeedback({onHistory=()=>{}}={}){
  const $=id=>document.getElementById(id),queue=$('queue-view'),history=$('history-view'),result=$('tab-queue'),recent=$('tab-history')
  const filters=document.querySelector('.review-filters'),heading=filters.closest('.heading').querySelector('h2'),originalTitle=heading.textContent;filters.closest('.heading').after(filters)
  function showHistory(value){queue.hidden=value;history.hidden=!value;result.setAttribute('aria-pressed',String(!value));recent.setAttribute('aria-pressed',String(value));filters.hidden=false;filters.classList.toggle('history-filters-hidden',value);heading.textContent=value?'이동 내역':originalTitle;if(value)onHistory()}
  result.onclick=()=>showHistory(false);recent.onclick=()=>showHistory(true)
  $('completion-history').onclick=()=>{showHistory(true);history.focus()}
  $('completion-close').onclick=()=>{$('completion').hidden=true}
  return {showHistory,
    progress(current,total,name){$('progress-text').textContent=`전체 ${total}개 중 ${current}개 처리 중 · ${name}`;$('processing').hidden=false;$('operation-progress').hidden=false;$('operation-progress').value=current-1;$('operation-progress').max=total},
    complete(ok,failed,operation='이동'){$('processing').hidden=true;$('operation-progress').hidden=true;$('progress-text').textContent='';$('completion').hidden=false;$('completion-message').textContent=`${operation} 완료 ${ok}건`+(failed?` · 처리 실패 ${failed}건`:'');$('completion-history').disabled=!ok;$('completion-history').dataset.unavailable=String(!ok)},
    stop(){$('processing').hidden=true;$('operation-progress').hidden=true},
    reset(){$('completion').hidden=true;showHistory(false)}
  }
}
