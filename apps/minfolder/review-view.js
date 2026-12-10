const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
const button=(text,run)=>{const n=el('button',text);n.type='button';n.onclick=run;return n}
export function createReviewView({container,filters,records,isBusy,onCheck,onTarget,onRemove,onFilter=()=>{},readyLabel='위치 지정됨',onPick,onRetry=()=>{}}){
  let filter='all',lastRows=[];const expanded=new Set()
  const category=r=>r.failed?'failed':r.valid?'ready':'need'
  function render(){
    const rows=records(),busy=isBusy(),active=document.activeElement?.dataset.focusKey,ownedFocus=container.contains(document.activeElement)||filters.contains(document.activeElement),scroll=container.scrollTop
    lastRows=rows
    container.classList.add('balanced-review');filters.replaceChildren();container.replaceChildren()
    container.classList.toggle('queue-empty',!rows.length)
    const counts={all:rows.length,ready:0,need:0,failed:0}
    for(const row of rows)counts[category(row)]++
    if(!counts[filter])filter='all'
    filters.hidden=!counts.failed&&!(counts.ready&&counts.need)
    for(const [value,text] of [['all','전체'],['ready',readyLabel],['need','위치 확인 필요'],['failed','처리 실패']]){
      if(!counts[value])continue
      const label=text+' '+counts[value]
      const b=button(label,()=>{filter=value;render();onFilter()});b.setAttribute('aria-pressed',String(value===filter));b.dataset.reviewFilter=value;b.dataset.focusKey='review-filter:'+value;b.disabled=busy;filters.append(b)
    }
    const head=el('div',undefined,'balance-labels');head.setAttribute('aria-hidden','true');head.append(el('span',''),el('span','파일 이름'),el('span','이동할 폴더'),el('span','상태'));if(rows.length)container.append(head)
    const visible=rows.filter(r=>filter==='all'||category(r)===filter)
    if(!rows.length){
      const empty=el('div',undefined,'review-empty-state')
      empty.append(el('strong','검토할 파일이 없어요'),el('p',document.getElementById('add-files')?'파일 추가를 누르거나 파일을 이 창으로 끌어오세요.':'원본 파일 목록에서 파일을 선택해 대기에 추가하세요.'))
      container.append(empty)
    }else if(!visible.length)container.append(el('p','이 상태에 해당하는 파일이 없어요.','empty'))
    for(const r of visible){
      const row=el('article',undefined,'queue-item qrow balance-row'+(r.failed?' failed':'')),check=el('input');check.type='checkbox';check.checked=r.checked&&r.valid;check.disabled=busy||!r.valid||r.failed
      check.dataset.unavailable=String(!r.valid||r.failed)
      check.setAttribute('aria-label',r.name+' 승인 대상');check.dataset.focusKey='queue-check:'+r.id;check.onchange=()=>{r.checked=check.checked;onCheck(r.id,check.checked)}
      const file=el('div',undefined,'balance-file'),name=el('strong',r.name);name.title=r.name;
      const info=button('',()=>{if(expanded.has(r.id))expanded.delete(r.id);else expanded.add(r.id);render()});info.append(name);info.setAttribute('aria-label',r.name+' 상세 '+(expanded.has(r.id)?'접기':'보기'));info.className='balance-detail-button';info.setAttribute('aria-expanded',String(expanded.has(r.id)));info.dataset.focusKey='queue-info:'+r.id;info.disabled=busy;file.append(info);file.append(el('small',r.operation+(r.recommended?' · '+(r.reason.includes('승인한')?'승인 기록 추천':'파일명 추천'):''),'recommendation-label'))
      const select=el('select');select.setAttribute('aria-label',r.name+' 저장 위치');select.dataset.focusKey='queue-target:'+r.id;select.disabled=busy
      const placeholder=el('option','저장 위치 선택');placeholder.value='';select.append(placeholder)
      if(onPick)select.append(new Option('폴더 찾아보기…','@search'))
      const labels=new Set(),duplicates=new Set()
      for(const target of r.targets){
        if(labels.has(target.label))duplicates.add(target.label)
        labels.add(target.label)
      }
      for(const target of r.targets){const option=el('option',duplicates.has(target.label)?target.path:target.label);option.value=target.id;option.title=target.path;select.append(option)}
      select.value=r.target;select.title=r.targets.find(t=>t.id===r.target)?.path??'저장 위치를 선택하세요.';select.className=r.valid?'':'needs-target'
      select.onchange=()=>{
        if(select.value==='@search'){select.value=r.target;onPick(r.id,select)}
        else onTarget(r.id,select.value)
      }
      const destination=el('div',undefined,'destination-field');destination.append(select)
      if(onPick){
        const browse=button('',()=>onPick(r.id,browse))
        browse.className='browse-folder'
        browse.title='폴더 찾아보기';browse.setAttribute('aria-label',r.name+' 목적지 찾아보기')
        browse.dataset.focusKey='queue-browse:'+r.id;browse.value=r.target;browse.disabled=busy
        destination.append(browse)
      }
      const state=el('span',r.failed?'처리 실패':r.valid?'위치 지정됨':'위치 확인 필요','balance-state '+(category(r)==='ready'?'ready':'need'))
      row.append(check,file,destination,state)
      if(expanded.has(r.id)||r.failed){
        const details=el('div',undefined,'balance-details');details.append(el('p','원본 · '+r.source),el('p','저장 위치 · '+(select.title||'미지정')),el('p',r.reason))
        const remove=button('대기에서 제외',()=>{expanded.delete(r.id);onRemove(r.id)});remove.disabled=busy;details.append(remove);if(r.failed){const retry=button('다시 검토',()=>{filter='all';onRetry(r.id)});retry.disabled=busy;details.append(retry)}row.append(details)
      }else if(!r.valid)row.append(el('p',r.reason||'저장 위치를 확인해 주세요.','balance-warning'))
      container.append(row)
    }
    const ids=new Set(rows.map(r=>r.id));for(const id of expanded)if(!ids.has(id))expanded.delete(id)
    container.scrollTop=scroll
    if(active&&ownedFocus)([...container.querySelectorAll('[data-focus-key]'),...filters.querySelectorAll('[data-focus-key]')].find(n=>n.dataset.focusKey===active)||filters.querySelector('[aria-pressed=true]'))?.focus({preventScroll:true})
  }
  return {render,hiddenSelected:()=>lastRows.filter(r=>r.valid&&!r.failed&&r.checked&&filter!=='all'&&category(r)!==filter).length}
}
