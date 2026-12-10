import {browseDestination} from './destination-browser.js'
import {matchesName} from './name-search.js'
export function createDestinationPicker({isBusy,native=false}){
  const dialog=document.createElement('dialog');dialog.className='destination-dialog';dialog.setAttribute('aria-labelledby','destination-title')
  const heading=document.createElement('div');heading.className='dialog-heading';const title=document.createElement('h2');title.id='destination-title';title.textContent='목적지 선택';const close=document.createElement('button');close.type='button';close.textContent='닫기';heading.append(title,close)
  const label=document.createElement('label');label.htmlFor='destination-search';label.textContent='불러온 폴더 이름·경로 검색'
  const search=document.createElement('input');search.id='destination-search';search.type='search';search.placeholder='폴더명 · 초성으로 찾기'
  const note=document.createElement('p');note.className='hint';note.textContent='불러온 폴더만 표시해요. 목록에 없으면 탐색 영역에서 먼저 펼쳐 주세요.'
  const list=document.createElement('div');list.className='destination-results';list.setAttribute('role','group');list.setAttribute('aria-label','목적지 검색 결과')
  const count=document.createElement('p');count.className='hint';count.setAttribute('role','status');dialog.append(heading,label,search,note,count,list);document.body.append(dialog)
  let explorer=null,current=null,opener=null,openerKey=null
  const shut=()=>dialog.close();close.onclick=shut
  dialog.addEventListener('close',()=>{if(dialog.open)return;explorer?.dispose();explorer=null;current=null;const target=opener?.isConnected?opener:[...document.querySelectorAll('[data-focus-key]')].find(n=>n.dataset.focusKey===openerKey);target?.focus()})
  dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();shut()}})
  document.addEventListener('pointerdown',e=>{if(native&&dialog.open&&!dialog.contains(e.target)&&e.target!==opener)shut()})
  function render(){
    if(!current)return
    if(explorer){explorer.render();return}
    const targets=current.getTargets(),q=search.value.trim(),shown=new Set();list.replaceChildren()
    const filtered=targets.filter(t=>!q||matchesName(t.path,q));count.textContent=`검색 결과 ${filtered.length}개`+(filtered.length>200?' · 앞의 200개 표시':'')
    let n=0
    for(const [kind,title] of [['selected','선택한 저장 위치'],['current','현재 탐색 폴더'],['pinned','고정 폴더'],['recent','최근 사용'],['all','전체 폴더']]){
      const group=filtered.filter(t=>!shown.has(t.id)&&(kind==='all'||(kind==='selected'?t.id===current.selected:t[kind])));if(!group.length||n>=200)continue
      const h=document.createElement('h3');h.textContent=title;list.append(h)
      for(const target of group){if(n>=200)break;shown.add(target.id);n++;const b=document.createElement('button');b.type='button';b.className='destination-result';b.textContent=target.label;b.title=target.path;b.disabled=isBusy();b.setAttribute('aria-label',target.path);b.onclick=()=>{if(isBusy())return;const value=current;shut();value.choose(target.id)};const path=document.createElement('small');path.textContent=target.path;b.append(path);list.append(b)}
    }
    if(!filtered.length){const p=document.createElement('p');p.className='empty';p.textContent='일치하는 폴더가 없어요. 검색어를 바꾸거나 필요한 폴더를 먼저 펼쳐 주세요.';list.append(p)}
    if(current.allowEmpty){const b=document.createElement('button');b.type='button';b.textContent='목적지 지정 해제';b.disabled=isBusy();b.onclick=()=>{if(isBusy())return;const value=current;shut();value.choose('')};list.append(b)}
  }
  search.onkeydown=e=>{
    if(e.isComposing||!['Enter','ArrowDown'].includes(e.key))return
    const matches=list.querySelectorAll('.destination-result:not(:disabled)')
    if(!matches.length)return
    e.preventDefault()
    if(e.key==='Enter'&&search.value.trim()&&matches.length===1){matches[0].click();if(explorer)dialog.querySelector('.confirm-folder').click()}
    else matches[0].focus()
  }
  search.oninput=()=>explorer?explorer.searchChanged():render()
  return {open({browser,getTargets,choose,allowEmpty=true,title:caption='목적지 선택'},from){if(isBusy())return;title.textContent=caption;current={getTargets,choose,allowEmpty,selected:from?.value};opener=from;openerKey=from?.dataset.focusKey;search.value='';if(!dialog.open)native?dialog.show():dialog.showModal();explorer?.dispose();explorer=null
    dialog.classList.toggle('explorer-picker',!!browser);note.hidden=!!browser;label.hidden=!!browser
    if(browser){
      explorer=browseDestination({dialog,list,search,count,model:browser,getTargets,initial:from?.value,choose:value=>{shut();choose(value)},busy:isBusy})
      if(allowEmpty){const clear=document.createElement('button');clear.textContent='지정 해제';clear.onclick=()=>{if(!isBusy()){shut();choose('')}};dialog.querySelector('.destination-footer').prepend(clear)}
    }else render()
    search.focus()},close:shut}
}
