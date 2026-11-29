import {matchesName} from './name-search.js'
// Suggestions use already-read names only. Picking a result never moves files.
export function setupMapSearch({input,getTargets,choose,isBusy,openFile}){
 const box=document.createElement('div');box.className='map-search';input.replaceWith(box);box.append(input)
 const list=document.createElement('div');list.id='map-search-results';list.className='map-search-results';list.hidden=true;list.setAttribute('role','listbox');list.setAttribute('aria-label','불러온 폴더·파일 검색 결과');box.append(list)
 input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false')
 let rows=[],active=-1
 function close(){list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1}
 function pick(target){if(isBusy())return;input.value='';close();void choose(target)}
 function render(){
  const q=input.value.trim();list.replaceChildren();if(!q||isBusy()){close();return}
  const found=getTargets().filter(t=>matchesName(t.name,q)||matchesName(t.path,q));rows=found.slice(0,50);active=-1
  const note=document.createElement('p');note.textContent=`불러온 이름 ${found.length}건${found.length>50?' · 앞의 50건':''} · 미탐색 폴더 제외`;note.className='hint';list.append(note)
  for(const [i,target]of rows.entries()){
   const b=document.createElement('button');b.type='button';b.id='map-result-'+i;b.setAttribute('role','option');b.setAttribute('aria-selected','false');b.className='map-search-result';b.title=target.path
   const name=document.createElement('strong'),path=document.createElement('small');name.textContent=(target.kind==='file'?'파일 · ':'폴더 · ')+target.name;path.textContent=target.path;b.append(name,path);b.onclick=()=>pick(target);const row=document.createElement('div');row.className='map-search-row';row.append(b);if(target.kind==='file'&&openFile){const launch=document.createElement('button');launch.type='button';launch.className='map-search-open';launch.textContent='열기';launch.setAttribute('aria-label',target.name+' 열기');launch.onclick=()=>{if(isBusy())return;close();void openFile(target)};row.append(launch)}list.append(row)
  }
  if(!rows.length){const p=document.createElement('p');p.className='empty';p.textContent='일치하는 이름이 없어요. 필요한 가지를 펼치거나 검색어를 바꿔 주세요.';list.append(p)}
  list.hidden=false;input.setAttribute('aria-expanded','true')
 }
 input.addEventListener('input',render);input.addEventListener('focus',()=>{if(input.value)render()})
 input.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();close();return}
  if(e.key==='Enter'&&!list.hidden&&rows.length){e.preventDefault();const target=rows[Math.max(0,active)];if((e.ctrlKey||e.metaKey)&&target.kind==='file'&&openFile){close();void openFile(target)}else pick(target);return}
  if(!['ArrowDown','ArrowUp'].includes(e.key)||list.hidden||!rows.length)return
  e.preventDefault();active=Math.max(0,Math.min(rows.length-1,active+(e.key==='ArrowDown'?1:-1)))
  for(const [i,b]of [...list.querySelectorAll('[role=option]')].entries())b.setAttribute('aria-selected',String(i===active))
  const current=list.querySelector('#map-result-'+active);input.setAttribute('aria-activedescendant',current.id);current.scrollIntoView({block:'nearest'})
 })
 document.addEventListener('pointerdown',e=>{if(!box.contains(e.target))close()})
 return {close,render}
}
