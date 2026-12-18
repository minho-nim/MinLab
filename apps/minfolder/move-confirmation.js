const element=(tag,text)=>{const node=document.createElement(tag);if(text)node.textContent=text;return node}

export function createMoveConfirmation(){
 const dialog=element('dialog')
 dialog.id='move-confirmation'
 dialog.setAttribute('aria-labelledby','move-confirmation-title')
 dialog.setAttribute('aria-describedby','move-confirmation-summary')
 const title=element('h2','파일 이동 승인');title.id='move-confirmation-title'
 const summary=element('p');summary.id='move-confirmation-summary'
 const rows=element('ol');rows.className='move-confirmation-rows'
 rows.tabIndex=0;rows.setAttribute('aria-label','파일별 원본 및 목적지')
 const form=element('form');form.method='dialog'
 const cancel=element('button','취소');cancel.value='cancel';cancel.autofocus=true
 const approve=element('button','승인');approve.value='approve';approve.className='primary'
 form.append(cancel,approve);dialog.append(title,summary,rows,form);document.body.append(dialog)
 return function confirmMoves(entries,hidden){
  const copies=entries.filter(entry=>entry.copy).length
  const conflicts=entries.filter(entry=>entry.conflict).length
  const noun=entries.every(entry=>entry.directory)?'폴더':'파일'
  const copyOnly=copies===entries.length
  title.textContent=copyOnly?'파일 복사 승인':copies?'파일 이동·복사 승인':noun+' 이동 승인'
  rows.setAttribute('aria-label',noun+'별 원본 및 목적지')
  summary.textContent=(hidden?'현재 목록 밖 선택 '+hidden+'개도 포함됩니다. ':'')+
    (copyOnly?`파일 ${copies}개 복사 · 원본은 현재 위치에 유지됩니다.`:copies?`이동 ${entries.length-copies}건 · 복사 ${copies}건` :`${entries.length}개 ${noun} 이동`)+(conflicts?` · 같은 이름 ${conflicts}개는 이동되지 않습니다.`:'')
  const duplicated=entries.some(entry=>entry.duplicate)
  approve.disabled=duplicated
  if(duplicated)summary.textContent+=' · 목적지가 같은 항목이 있어요. 취소 후 파일을 따로 선택하거나 목적지를 변경하세요.'
  rows.replaceChildren(...entries.map(({name,from,to,copy,conflict,duplicate})=>{
   const row=element('li'),paths=element('dl')
   paths.append(element('dt','원본'),element('dd',from),element('dt','목적지'),element('dd',to))
   row.append(element('strong',name+(copy?' · 복사':'')),paths)
   if(duplicate)row.append(element('p','이번 선택에 같은 이름과 목적지가 있어요.'))
   if(conflict)row.append(element('p','목적지에 같은 이름이 있어요. 이 항목은 이동되지 않습니다.'))
   return row
  }))
  approve.textContent=copyOnly?'복사 승인':copies?'이동·복사 승인':'이동 승인'
  dialog.returnValue='';dialog.showModal();rows.scrollTop=0
  return new Promise(resolve=>dialog.addEventListener('close',()=>{
   rows.replaceChildren()
   resolve(!duplicated&&dialog.returnValue==='approve')
  },{once:true}))
 }
}
