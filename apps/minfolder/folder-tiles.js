import {bindFileActivation} from './file-activation.js'
import {isProjectRoot} from './core.js'
import {fileType} from './file-display.js'
import {matchesName} from './name-search.js'
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
const button=(text,action)=>{const n=el('button',text);n.type='button';n.onclick=action;return n}
// Counts are derived solely from the shared cache; an unread directory is not empty.
export function folderTileCounts({nodes}){
 const result=new Map(),visiting=new Set()
 function count(id){if(result.has(id))return result.get(id);if(visiting.has(id))return {files:0,incomplete:true};visiting.add(id);const node=nodes.get(id);if(!node)return {files:0,incomplete:true};let files=node.files.length,incomplete=!node.loaded||!node.done||!!node.error
  for(const child of node.children){const value=count(child);files+=value.files;incomplete||=value.incomplete}
  visiting.delete(id);const value={files,incomplete};result.set(id,value);return value
 }
 for(const id of nodes.keys())count(id);return result
}
export function tileRectangles(items,x=0,y=0,width=100,height=100){
 if(!items.length)return [];if(items.length===1)return [{...items[0],x,y,width,height}]
 const sum=items.reduce((n,i)=>n+i.weight,0);let total=0,split=1,best=Infinity
 for(let i=0;i<items.length-1;i++){total+=items[i].weight;const distance=Math.abs(sum/2-total);if(distance<best){best=distance;split=i+1}}
 const ratio=items.slice(0,split).reduce((n,i)=>n+i.weight,0)/sum,a=items.slice(0,split),b=items.slice(split)
 return width>=height?[...tileRectangles(a,x,y,width*ratio,height),...tileRectangles(b,x+width*ratio,y,width*(1-ratio),height)]:[...tileRectangles(a,x,y,width,height*ratio),...tileRectangles(b,x,y+height*ratio,width,height*(1-ratio))]
}
const byName=new Intl.Collator('ko',{numeric:true,sensitivity:'base'})
export function createFolderTiles({viewport,getData,query,selectFolder,selectFile,openFile,openMail,decorateFile,decorateFolder}){
 viewport.className='folder-tile-view';viewport.setAttribute('aria-label','이름순 폴더 타일');let scope=null,rootId=null
 const toolbar=el('div',undefined,'folder-tile-tools'),up=button('상위 폴더',()=>{const data=getData(),node=data.nodes.get(scope);if(node?.parent!=null)navigate(node.parent)}),path=el('nav');path.setAttribute('aria-label','폴더 타일 경로');const criteria=el('span','이름순');const style=el('select');style.setAttribute('aria-label','폴더 타일 배치')
 style.add(new Option('이름순 카드','cards'));style.add(new Option('파일 수 트리맵','treemap'))
 style.value='treemap'
 try{if(localStorage.getItem('minfolder.tiles.layout')==='cards')style.value='cards'}catch{}
 style.onchange=()=>{try{localStorage.setItem('minfolder.tiles.layout',style.value)}catch{}render()}
 let tagged=false,selectedFile=null
 const storageKey='minfolder.tiles.phrases.v1'
 const fold=text=>text.normalize('NFKC').toLowerCase().replace(/\s+/gu,'')
 let phrases=['정산내역서']
 try{
  const saved=JSON.parse(localStorage.getItem(storageKey))
  if(Array.isArray(saved)&&saved.every(word=>typeof word==='string'&&word.trim()))phrases=saved
 }catch{}
 let phrase=phrases[0]??''
 const chooser=el('select');chooser.setAttribute('aria-label','모아보기 문구')
 const tag=button('모아보기',()=>{tagged=!tagged;selectedFile=null;render()})
 chooser.onchange=()=>{phrase=chooser.value;selectedFile=null;render()}
 const editor=el('dialog',undefined,'tile-phrase-dialog')
 editor.setAttribute('aria-label','모아보기 문구 관리')
 const list=el('select');list.setAttribute('aria-label','관리할 문구')
 const input=el('input');input.setAttribute('aria-label','파일명에 포함할 문구');input.placeholder='예: 정산내역서'
 const message=el('p');message.setAttribute('role','status')
 const add=button('추가',()=>save('add')),edit=button('수정',()=>save('edit')),remove=button('삭제',()=>save('remove'))
 const close=button('닫기',()=>editor.close())
 function editSelection(){
  input.value=list.value;edit.disabled=remove.disabled=!list.value;message.textContent=''
 }
 function refreshOptions(){
  chooser.replaceChildren(...phrases.map(word=>new Option(word,word)))
  chooser.value=phrase
  list.replaceChildren(new Option('새 문구',''),...phrases.map(word=>new Option(word,word)))
  list.value=phrase;editSelection()
 }
 function save(action){
  const old=list.value,word=input.value.trim()
  if(action!=='remove'&&(!word||phrases.some(item=>(action==='add'||item!==old)&&fold(item)===fold(word)))){
   message.textContent=word?'이미 있는 문구예요.':'문구를 입력하세요.';input.focus();return
  }
  const next=action==='add'?[...phrases,word]:action==='edit'?phrases.map(item=>item===old?word:item):phrases.filter(item=>item!==old)
  try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{message.textContent='문구를 저장하지 못했어요.';return}
  phrases=next;phrase=action==='remove'?next[0]??'':word;selectedFile=null
  refreshOptions();render()
  message.textContent=action==='remove'?'문구를 삭제했어요.':'문구를 저장했어요.'
 }
 list.onchange=editSelection
 const manage=button('문구 관리',()=>{refreshOptions();editor.showModal();input.focus();input.select()})
 const actions=el('div');actions.append(add,edit,remove,close)
 editor.append(el('h2','모아보기 문구 관리'),list,input,actions,message);document.body.append(editor)
 toolbar.append(tag,chooser,manage,up,path,criteria,style)
 refreshOptions()
 const board=el('div',undefined,'folder-tile-board'),info=el('p',undefined,'folder-tile-info');info.setAttribute('role','status');const filesPanel=el('details',undefined,'folder-tile-files-panel'),filesTitle=el('summary')
 const fileList=el('div',undefined,'folder-tile-file-list');filesPanel.append(filesTitle,fileList)
 const content=el('div',undefined,'folder-tile-content');content.append(board,filesPanel)
 const results=el('div',undefined,'settlement-results'),details=el('aside',undefined,'settlement-detail')
 const collection=el('div',undefined,'settlement-collection');collection.append(results,details)
 viewport.append(toolbar,content,collection,info)
 function renderCollection(data,q){
  const matches=[],needle=fold(phrase)
  for(const parent of data.nodes.values()){
   const files=parent.files.filter(f=>needle&&fold(f.name).includes(needle)&&matchesName(f.name+' '+parent.path,q))
   if(!files.length)continue
   let project='공사 미확인'
   for(let node=parent;node;node=data.nodes.get(node.parent)){
    const ancestor=data.nodes.get(node.parent)
    if(ancestor&&isProjectRoot(ancestor.name)){project=node.name;break}
   }
   for(const entry of files)matches.push({entry,parent,project,kind:'file'})
  }
  matches.sort((a,b)=>byName.compare(a.project,b.project)||byName.compare(a.entry.name,b.entry.name)||byName.compare(a.parent.path,b.parent.path))
  const scroll=results.scrollTop
  results.replaceChildren();details.replaceChildren()
  const show=item=>{
   selectedFile=item.entry.id
   for(const row of results.querySelectorAll('button'))row.setAttribute('aria-pressed',String(row.dataset.file===selectedFile))
   details.replaceChildren(el('strong',item.entry.name),el('span',item.project),el('small',item.parent.path))
   const folder=button('원래 폴더 보기',()=>{tagged=false;navigate(item.parent.id)})
   folder.disabled=data.busy;details.append(folder)
   if(openMail){const mail=button('폴더 관련 메일',()=>openMail(item.parent.id));mail.disabled=data.busy;details.append(mail)}
  }
  for(const item of matches){
   const row=button('',()=>{});row.dataset.file=item.entry.id;row.disabled=data.busy
   row.append(el('strong',item.entry.name),el('span',item.project));row.title=item.parent.path
   bindFileActivation(row,{select:()=>show(item),open:()=>openFile(item)})
   results.append(row)
  }
  if(matches.length)show(matches.find(m=>m.entry.id===selectedFile)||matches[0])
  else results.append(el('p',phrase?'읽은 폴더에 ‘'+phrase+'’가 포함된 파일이 없어요.':'문구 관리에서 모아볼 문구를 추가하세요.','empty'))
  results.scrollTop=scroll
  info.textContent='읽은 폴더 전체 · '+matches.length+'개'
 }
 let tileResize=null
 let renderedScope=null
 function navigate(id){if(getData().busy)return;scope=id;selectFolder(id);render()}
 function render(){
  tileResize?.disconnect();tileResize=null
  const data=getData();if(rootId!==data.root?.id){rootId=data.root?.id;scope=rootId}
  const current=data.nodes.get(scope)??data.root,counts=folderTileCounts(data),q=query().trim(),scrollTop=board.scrollTop;board.replaceChildren();path.replaceChildren();up.disabled=data.busy||current?.parent==null
  tag.setAttribute('aria-pressed',String(tagged));tag.disabled=!current||data.busy
  chooser.hidden=!tagged||!phrases.length;manage.hidden=!tagged
  content.hidden=tagged;collection.hidden=!tagged
  for(const control of [up,path,criteria,style])control.hidden=tagged
  if(tagged){renderCollection(data,q);return}
  if(!current){board.append(el('p','폴더를 연결하면 하위 폴더가 이름순으로 표시돼요.','empty'));info.textContent='';return}
  const chain=[];for(let n=current;n;n=data.nodes.get(n.parent))chain.unshift(n)
  for(const n of chain){const crumb=button(n.name,()=>navigate(n.id));crumb.disabled=data.busy;if(n.id===current.id)crumb.setAttribute('aria-current','location');path.append(crumb)}
  const matched=new Map()
  function matchesBranch(node){
   if(!q)return true
   if(matched.has(node.id))return matched.get(node.id)
   matched.set(node.id,false)
   const value=matchesName(node.name+' '+node.path,q)||node.files.some(f=>matchesName(f.name+' '+node.path,q))||node.children.some(id=>data.nodes.has(id)&&matchesBranch(data.nodes.get(id)))
   matched.set(node.id,value);return value
  }
  const compare=(a,b)=>byName.compare(a.name,b.name)
  const children=current.children.map(id=>data.nodes.get(id)).filter(n=>n&&matchesBranch(n)).sort(compare)
  const files=current.files.filter(f=>matchesName(f.name+' '+current.path,q)).sort(compare)
  const scopeChanged=renderedScope!==current.id
  renderedScope=current.id
  filesPanel.hidden=!files.length
  content.classList.toggle('files-only',files.length>0&&children.length===0)
  if(scopeChanged)filesPanel.open=files.length>0&&children.every(node=>!counts.get(node.id).files)
  fileList.replaceChildren()
  filesTitle.textContent='현재 폴더의 파일 '+files.length+'개'
  for(const file of files.slice(0,100)){
   const b=button(file.name,()=>{});b.title=file.name;b.dataset.fileType=fileType(file.name);b.disabled=data.busy
   bindFileActivation(b,{select:()=>selectFile({entry:file,parent:current,kind:'file'}),open:()=>openFile({entry:file,parent:current,kind:'file'}),available:()=>!getData().busy})
   decorateFile?.(b,file,current)
   fileList.append(b)
  }
  if(files.length>100)fileList.append(el('small','앞의 100개 표시 · 탐색기에서 더 볼 수 있어요.'))
  function countLabel(node){
   const value=counts.get(node.id)
   if(node.error)return '읽기 실패'
   if(!value.files&&value.incomplete)return '아직 읽지 않음'
   return '읽은 파일 '+value.files+'개'+(value.incomplete?' +':'')
  }
  const weighted=style.value==='treemap'&&children.length>0
  let container=board
  if(weighted){
   container=el('div',undefined,'folder-treemap');board.append(container)
   const weights=children.map(node=>({weight:Math.max(1,counts.get(node.id).files)}))
   const cells=children.map(()=>{const cell=el('div');container.append(cell);return cell})
   container.style.minHeight=Math.max(160,children.length*22)+'px'
   function layout(){
    const width=container.clientWidth,height=container.clientHeight
    if(!width||!height)return
    const rectangles=tileRectangles(weights,0,0,width,height)
    rectangles.forEach((rect,i)=>{
     const cell=cells[i]
     cell.style.left=(100*rect.x/width)+'%';cell.style.top=(100*rect.y/height)+'%'
     cell.style.width=(100*rect.width/width)+'%';cell.style.height=(100*rect.height/height)+'%'
    })
   }
   layout()
   tileResize=new ResizeObserver(layout);tileResize.observe(container)
  }
  for(const [index,node] of children.entries()){
   const tile=button('',()=>navigate(node.id));tile.className='folder-tile-card';tile.title=node.path;tile.disabled=data.busy;tile.dataset.folder=node.id;decorateFolder?.(tile,node)
   const summary=node.loaded&&!node.error?'하위 폴더 '+node.children.length+'개 · '+countLabel(node):countLabel(node)
   const detail=el('span',summary)
   if(counts.get(node.id).incomplete)detail.className='folder-tile-unread'
   tile.append(el('strong',node.name),detail);(weighted?container.children[index]:board).append(tile)
  }
  if(!children.length)board.append(el('p',current.error?'폴더를 읽지 못했어요. 선택 폴더 새로고침으로 다시 시도해 주세요.':q&&!files.length?'검색에 맞는 폴더가 없어요.':files.length?'하위 폴더가 없어요.':!current.done?'폴더 내용을 확인하는 중이에요.':'빈 폴더예요.','empty'))
  if(!scopeChanged)board.scrollTop=scrollTop
  const count=counts.get(current.id);info.textContent=`읽은 파일 ${count.files}개${count.incomplete?' · 일부만 읽음, +는 미열람 항목 있음':''} · ${weighted?'면적은 읽은 파일 수 기준 · 0개와 미열람 폴더는 최소 면적':'폴더 이름순'}`;info.title=info.textContent
 }
 return {render,reset(){tileResize?.disconnect();tileResize=null;selectedFile=null;tagged=false;scope=null;rootId=null;renderedScope=null;filesPanel.open=false}}
}
