import {matchesName} from './name-search.js'
const groups={pdf:['pdf'],hwp:['hwp','hwpx'],word:['doc','docx','odt','rtf'],excel:['xls','xlsx','xlsm','xlsb','csv','ods'],slides:['ppt','pptx','odp'],text:['txt','md','log'],image:['jpg','jpeg','png','gif','bmp','webp','tif','tiff','svg','heic'],archive:['zip','7z','rar','alz','egg','tar','gz']}
export function fileGroup(name){const ext=String(name).normalize('NFKC').toLowerCase().split('.').slice(1).at(-1);return Object.keys(groups).find(group=>groups[group].includes(ext))??'other'}
export function nativeModified(file){try{const n=Number(BigInt(file.modified)/1000000n);return Number.isFinite(n)&&Math.abs(n)<=8640000000000000?n:null}catch{return null}}
export function filterSourceFiles(files,{query='',type='all',sort='name'}={},modified=()=>null){
 const result=files.filter(f=>matchesName(f.name,query)&&(type==='all'||type==='documents'&&['pdf','hwp','word','excel','slides','text'].includes(fileGroup(f.name))||fileGroup(f.name)===type))
 return result.sort((a,b)=>{if(sort==='modified'){const x=modified(a),y=modified(b);if(x!==null||y!==null){if(x===null)return 1;if(y===null)return -1;if(x!==y)return y-x}}return a.name.localeCompare(b.name,'ko',{numeric:true,sensitivity:'base'})})
}
const dateFormat=new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
export function formatModified(value){return value===null?'수정일 확인 불가':'수정 '+dateFormat.format(new Date(value))}
export function createSourceView({native=false,onChange,isBusy}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n},bar=el('div');bar.className='source-toolbar';bar.setAttribute('role','group');bar.setAttribute('aria-label','원본 파일 검색과 정렬')
 const search=el('input');search.id='source-search';search.type='search';search.placeholder='원본 파일명·초성 검색';search.setAttribute('aria-label','원본 파일명 검색')
 const type=el('select');type.id='source-type';type.setAttribute('aria-label','원본 파일 종류')
 for(const [value,label]of [['all','전체 종류'],['documents','문서 전체'],['pdf','PDF'],['hwp','한글'],['word','Word'],['excel','Excel·CSV'],['slides','발표 자료'],['text','텍스트'],['image','이미지'],['archive','압축'],['other','기타']]){const o=el('option',label);o.value=value;type.append(o)}
 const order=el('select');order.id='source-sort';order.setAttribute('aria-label','원본 파일 정렬');for(const [value,label]of [['name','이름순'],['modified','최근 수정순']]){const o=el('option',label);o.value=value;order.append(o)}
 const density=el('select');density.id='source-density';density.setAttribute('aria-label','파일 목록 보기');for(const [value,label]of [['standard','기본 보기'],['compact','간결 보기']]){const o=el('option',label);o.value=value;density.append(o)}
 try{density.value=localStorage.getItem('minfolder.source-density')==='compact'?'compact':'standard'}catch{}
 const reflectDensity=()=>document.body.classList.toggle('source-compact',density.value==='compact');reflectDensity()
 density.onchange=()=>{reflectDensity();try{localStorage.setItem('minfolder.source-density',density.value)}catch{}onChange(true)}
 bar.append(search,type,order,density);const selection=document.querySelector('.selection-tools,.inbox-nav');selection.before(bar)
 const summary=native?document.querySelector('.files-help'):el('p');summary.id='source-summary';summary.classList.add('source-summary');summary.setAttribute('role','status');if(!native)document.querySelector('.selected-files').append(summary)
 let source=null,revision=0,running=false,failed=0,metadata=new WeakMap(),wanted=[],last=null
 const options=()=>({query:search.value,type:type.value,sort:order.value}),modified=file=>native?nativeModified(file):metadata.get(file)?.modified??null
 function change(){if(order.value!=='modified'){revision++;running=false;failed=0}onChange(false)}
 search.oninput=change;type.onchange=change;order.onchange=change
 async function dates(files){
  wanted=files;if(native||order.value!=='modified'||running)return
  const missing=files.filter(f=>!metadata.has(f));if(!missing.length)return
  const ticket=revision;running=true
  for(let i=0;i<missing.length;i+=4){
   if(ticket!==revision||order.value!=='modified')return
   await Promise.all(missing.slice(i,i+4).map(async handle=>{try{const file=await handle.getFile();metadata.set(handle,{modified:Number.isFinite(file.lastModified)&&Math.abs(file.lastModified)<=8640000000000000?file.lastModified:null,size:Number.isFinite(file.size)&&file.size>=0?file.size:null})}catch{metadata.set(handle,{modified:null})}}))
   if(ticket!==revision)return
   failed=wanted.filter(f=>metadata.has(f)&&metadata.get(f).modified===null).length;if(last)api.render(last)
  }
  if(ticket===revision){running=false;onChange(true);if(wanted.some(f=>!metadata.has(f)))void dates(wanted)}
 }
 const api={
  source(id){if(id===source)return;source=id;revision++;running=false;search.value='';type.value='all';failed=0},
  reset(){source=null;revision++;running=false;metadata=new WeakMap();search.value='';type.value='all';order.value='name'},
  compact:()=>density.value==='compact',
  sizeLabel(file){const size=native?file.size:metadata.get(file)?.size;return size==null?'—':size<1024?size+' B':size<1024**2?(size/1024).toFixed(1)+' KB':(size/1024**2).toFixed(1)+' MB'},
  heading(){const row=el('div');row.className='source-file-head';row.append(el('span','파일명'),el('span','수정일'),el('span','크기'),el('span',''));return row},
  files:files=>filterSourceFiles(files,options(),native||files.every(f=>metadata.has(f))?modified:()=>null),modified,dateLabel:file=>!native&&!metadata.has(file)?'수정일 확인 중…':formatModified(modified(file)),options,
  resetFilter(){search.value='';type.value='all';change();search.focus()},
  render(args){
   last=args;const {files,shown,selected,visibleIds,done=true,loading=false,selectedNames=[]}=args;
   for(const control of [search,type,order,density]){control.disabled=isBusy()||source===null;control.dataset.unavailable=String(source===null)}
   const hidden=selected.size-[...visibleIds].filter(id=>selected.has(id)).length
   const count=document.getElementById('selection-count');count.textContent=selected.size+'개 선택'+(hidden?` · 목록 밖 ${hidden}개 포함`:'');count.classList.toggle('has-hidden',hidden>0)
   const known=native?files.length:files.filter(f=>metadata.has(f)).length
   summary.textContent=(selectedNames.length?`선택: ${selectedNames[0]}${selectedNames.length>1?' 외 '+(selectedNames.length-1)+'개':''} · `:'')+`읽은 파일 ${files.length}개 중 ${shown}개 표시`+(!done?' · 다음 항목은 추가로 읽어 주세요.':'')+(loading?' · 목록 읽는 중…':order.value==='modified'&&!native&&known<files.length?` · 수정일 확인 ${known}/${files.length}`:failed?` · 수정일 확인 불가 ${failed}개`:hidden?` · 이동 시 목록 밖 선택 ${hidden}개도 포함`:' · Shift 범위 선택 · ↑↓ 이동 · Space 선택 · 더블클릭/Enter 열기')
   summary.title=summary.textContent;void dates(files)
  },empty(container){const p=el('p','검색·종류에 맞는 파일이 없어요.');p.className='empty';const b=el('button','검색·필터 초기화');b.type='button';b.onclick=()=>api.resetFilter();container.append(p,b)}
 };return api
}
