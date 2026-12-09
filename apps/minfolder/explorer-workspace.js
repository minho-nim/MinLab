import {createColumnView} from './column-view.js'
import {createExplorerTree} from './explorer-tree.js'

const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n}
const settingsKey='minfolder.explorer-layout.v1'

// Each pane owns navigation, search and paging; the tree and panes share the read cache.
export function createExplorerWorkspace(options){
 const {viewport,getData,select,query}=options
 let panes=[],active=0,serial=0,rootId=null,maximized=null,lastQuery='',snapshot=null,lastGlobal=null
 let gridLayout='grid',draggedPane=null
 let multi=null,split='side',expanded=false,lastActiveFolder=null
 const wide=matchMedia('(min-width:900px)')
 try{
  const saved=JSON.parse(localStorage.getItem(settingsKey))
  if(typeof saved?.multi==='boolean')multi=saved.multi
  if(['side','stack'].includes(saved?.gridLayout))gridLayout=saved.gridLayout
  if(saved?.split==='stack')split='stack'
 }catch{}
 function save(){
  try{localStorage.setItem(settingsKey,JSON.stringify({multi,split,gridLayout}))}catch{}
 }
 function setActive(pane){
  const index=panes.indexOf(pane)
  if(index===active)return
  active=index
  paintActive()
 }
 function syncSwap(visibleCount){
  const swapKey=visibleCount+'-'+active
  if(swap.dataset.key!==swapKey){
   swap.replaceChildren(new Option('위치 교환',''))
   for(let i=0;i<visibleCount;i++)if(i!==active)swap.add(new Option('창 '+(i+1)+'과 교환',String(i)))
   swap.options[0].disabled=true;swap.dataset.key=swapKey
  }
  swap.value=''
 }
 function paintActive(){
  syncSwap(multi?panes.length:1)
  for(const [index,pane] of panes.entries()){
   const current=index===active
   pane.section.classList.toggle('active',current)
   pane.title.textContent='창 '+(index+1)+(current?' · 활성':'')
  }
  treeTitle.textContent=snapshot?.root?'폴더 · 창 '+(active+1):'기준 폴더를 연결하세요'
  const folder=panes[active]?.selected
  if(multi&&!treePanel.hidden)tree.render(snapshot,folder)
  if(folder!==lastActiveFolder){lastActiveFolder=folder;options.onActiveChange?.()}
 }
 function navigate(pane,id){
  if(!pane)return
  active=panes.indexOf(pane)
  pane.selected=id
  if(pane.search){pane.search='';pane.input.value=''}
  select(id)
 }

 viewport.classList.add('explorer-workspace')
 const toolbar=el('div');toolbar.className='explorer-workspace-tools'
 const mode=el('button','다중 모드');mode.type='button'
 const label=el('label','창 수 '),count=el('select');count.setAttribute('aria-label','탐색 패널 수')
 for(let i=1;i<=4;i++){const option=el('option',i+'개');option.value=i;count.append(option)}
 label.append(count)
 const layoutLabel=el('label','배치 '),layout=el('select');layout.setAttribute('aria-label','두 창 배치')
 for(const [value,text] of [['side','좌우'],['stack','상하']]){
  const option=el('option',text);option.value=value;layout.append(option)
 }
 const gridOption=el('option','격자');gridOption.value='grid';layout.prepend(gridOption)
 layoutLabel.append(layout)
 const swapLabel=el('label','창 위치 '),swap=el('select');swap.setAttribute('aria-label','활성 창과 위치 교환')
 swapLabel.append(swap)
 function swapPanes(first,second){
  const a=panes.indexOf(first),b=panes.indexOf(second)
  if(!multi||getData().busy||a<0||b<0||a===b)return
  panes[a]=second;panes[b]=first;active=b
  for(const [index,pane] of panes.entries())if(grid.children[index]!==pane.section)grid.insertBefore(pane.section,grid.children[index])
  render()
 }
 swap.onchange=()=>swapPanes(panes[active],panes[Number(swap.value)])

 const space=el('button','탐색 영역 확대');space.type='button';space.className='explorer-space-toggle'
 toolbar.append(mode,label,layoutLabel,swapLabel,space)
 const body=el('div');body.className='explorer-workspace-body'
 const treePanel=el('nav');treePanel.className='explorer-tree';treePanel.setAttribute('aria-label','폴더 트리')
 const treeTitle=el('strong','폴더');treePanel.append(treeTitle)
 const tree=createExplorerTree({viewport:treePanel,select:id=>navigate(panes[active],id),load:options.load,decorateFolder:options.decorateFolder})
 const grid=el('div');grid.className='explorer-pane-grid'
 const transferSlot=el('div');transferSlot.className='explorer-move-slot'
 body.append(treePanel,grid,transferSlot);viewport.append(toolbar,body)
 const isExpanded=()=>!!(multi&&expanded&&wide.matches&&!viewport.hidden)
 wide.addEventListener('change',()=>{if(!viewport.hidden)render()})

 function add(selected){
  const pane={id:++serial,selected,search:''},section=el('section')
  pane.section=section;section.className='explorer-pane';section.dataset.pane=String(pane.id)
  const head=el('div');head.className='explorer-pane-heading'
  const title=el('strong'),search=el('input');pane.title=title
  title.draggable=true;title.title='다른 창 제목으로 끌어 위치 교환'
  title.ondragstart=event=>{draggedPane=pane;event.dataTransfer.setData('application/x-minfolder-pane',String(pane.id));event.dataTransfer.effectAllowed='move'}
  title.ondragend=()=>{draggedPane=null}
  head.ondragover=event=>{if(draggedPane&&draggedPane!==pane)event.preventDefault()}
  head.ondrop=event=>{if(draggedPane){event.preventDefault();event.stopPropagation();swapPanes(draggedPane,pane);draggedPane=null}}
  search.type='search';search.placeholder='이 창에서 검색';pane.input=search
  const maximize=el('button','크게');maximize.type='button'
  maximize.onclick=()=>{active=panes.indexOf(pane);maximized=maximized===pane.id?null:pane.id;render()}
  pane.maximize=maximize
  head.append(title,search,maximize)
  const content=el('div');pane.content=content;content.className='explorer-pane-content'
  section.append(head,content);grid.append(section);panes.push(pane)
  section.addEventListener('pointerdown',()=>setActive(pane))
  section.addEventListener('focusin',()=>setActive(pane))
  pane.view=createColumnView({...options,
   viewport:content,getData:()=>({... (snapshot??getData()),selected:pane.selected}),
   query:()=>multi?pane.search:query(),compact:()=>!!multi,details:()=>!!multi,
   select:id=>navigate(pane,id),
   pickResult:result=>{
    pane.search='';pane.input.value='';pane.selected=result.kind==='directory'?result.entry.id:result.parent.id
    active=panes.indexOf(pane);options.pickResult(result)
   }
  })
  search.oninput=()=>{pane.search=search.value;if(!pane.section.hidden&&!pane.content.contains(options.retainElement?.()))pane.view.render()}
 }

 mode.onclick=()=>{
  multi=!multi
  maximized=null
  save();render()
 }
 count.onchange=()=>{
  const desired=Number(count.value)
  if(!multi)return
  const current=panes[active]
  if(desired<panes.length&&active>=desired){
   panes.splice(active,1)
   panes.splice(desired-1,0,current)
   grid.insertBefore(current.section,grid.children[desired-1])
   active=desired-1
  }
  while(panes.length<desired)add(current?.selected??getData().selected)
  while(panes.length>desired)panes.pop().section.remove()
  maximized=null
  save();render()
 }
 layout.onchange=()=>{if(panes.length===2)split=layout.value;else gridLayout=layout.value;save();render()}
 space.onclick=()=>{expanded=!expanded;render()}

 function clear(){
  for(const pane of panes)pane.section.remove()
  panes=[];active=0;serial=0;maximized=null
 }
 function restore({folders,active:index}){
  const data=getData()
  clear();rootId=data.root?.id??null;lastGlobal=data.selected;tree.reset(rootId)
  if(multi===null&&folders.length>1)multi=true
  for(const id of folders)add(id??rootId)
  active=index
  render()
 }
 function render(){
  const data=getData();snapshot=data;const id=data.root?.id??null
  if(id!==rootId){clear();rootId=id;tree.reset(id)}
  if(!panes.length)add(data.selected)
  if((!multi||panes.length===1)&&data.selected!==lastGlobal)panes[active].selected=data.selected
  lastGlobal=data.selected
  if(query()!==lastQuery){lastQuery=query();const pane=panes[active];pane.search=lastQuery;pane.input.value=lastQuery}
  const visibleCount=multi?panes.length:1
  mode.setAttribute('aria-pressed',String(!!multi))
  mode.disabled=count.disabled=layout.disabled=space.disabled=!!data.busy
  label.hidden=!multi
  count.disabled=!multi||!!data.busy
  count.value=String(visibleCount)
  layoutLabel.hidden=visibleCount<2
  gridOption.hidden=gridOption.disabled=visibleCount<3
  layout.setAttribute('aria-label',visibleCount===2?'두 창 배치':'창 배치')
  layout.value=visibleCount===2?split:gridLayout
  swapLabel.hidden=visibleCount<2
  swap.disabled=!!data.busy
  space.hidden=!multi
  space.textContent=expanded?'작업 화면 복원':'탐색 영역 확대'
  const full=isExpanded()
  space.setAttribute('aria-pressed',String(full))
  viewport.dataset.expanded=String(full)
  options.placeTransfer?.(full?transferSlot:null)
  treePanel.hidden=!multi
  grid.dataset.count=String(visibleCount);grid.dataset.split=layout.value
  grid.classList.toggle('is-maximized',maximized!==null)
  for(const [index,pane] of panes.entries()){
   const number=index+1
   pane.section.setAttribute('aria-label','탐색 패널 '+number)
   pane.input.setAttribute('aria-label','패널 '+number+' 검색')
   if(!data.nodes.has(pane.selected))pane.selected=data.root?.id
   pane.section.hidden=multi?maximized!==null&&maximized!==pane.id:pane!==panes[active]
   pane.maximize.hidden=visibleCount===1
   pane.maximize.textContent=maximized===pane.id?'복원':'크게'
   pane.maximize.setAttribute('aria-label','패널 '+number+(maximized===pane.id?' 분할 복원':' 크게 보기'))
   pane.maximize.disabled=pane.input.disabled=!!data.busy
  }
  paintActive()
  const retained=options.retainElement?.()
  for(const pane of panes)if(!pane.section.hidden&&!pane.content.contains(retained))pane.view.render()
 }
 return {
  render,restore,isExpanded,data:getData,currentFolder:()=>panes[active]?.selected,
  positions:pathFor=>({folders:panes.length?panes.map(p=>pathFor(p.selected)??[]):[pathFor(getData().selected)??[]],active}),
  reset(){clear();rootId=null;lastQuery='';lastGlobal=null;snapshot=null;tree.reset()},
  restoreFolder(index,id){const pane=panes[index];if(pane&&id){pane.selected=id;render()}},
  navigate(id){navigate(panes[active],id)}
 }
}
