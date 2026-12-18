import {createPaneDividers} from './pane-dividers.js'
import {createColumnView} from './column-view.js'
import {createExplorerTree} from './explorer-tree.js'

const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n}
const settingsKey='minfolder.explorer-layout.v1'

// Each pane owns navigation, search and paging; the tree and panes share the read cache.
export function createExplorerWorkspace(options){
 const {viewport,getData,select,query}=options
 let panes=[],active=0,serial=0,rootId=null,maximized=null,lastQuery='',snapshot=null,lastGlobal=null
 let gridLayout='grid',draggedPane=null
 let treeWidth=null
 let multi=null,split='side',expanded=null,lastActiveFolder=null
 const wide=matchMedia('(min-width:900px)')
 try{
  const saved=JSON.parse(localStorage.getItem(settingsKey))
  if(Number.isFinite(saved?.treeWidth))treeWidth=Math.max(12,Math.min(48,saved.treeWidth))
  if(typeof saved?.multi==='boolean')multi=saved.multi
  if(['side','stack'].includes(saved?.gridLayout))gridLayout=saved.gridLayout
  if(saved?.split==='stack')split='stack'
 }catch{}
 function save(){
  try{localStorage.setItem(settingsKey,JSON.stringify({multi,split,gridLayout,treeWidth}))}catch{}
 }
 function setActive(pane){
  const index=panes.indexOf(pane)
  if(index===active)return
  active=index
  paintActive()
 }
 function paintActive(){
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
 function movePane(source,target,edge){
  if(!source||source===target||!multi||getData().busy)return
  const a=panes.indexOf(source),b=panes.indexOf(target)
  if(edge){
   const direction=edge==='corner'?'grid':edge==='top'||edge==='bottom'?'stack':'side'
   if(panes.length===2)split=direction
   else gridLayout=direction
   panes.splice(a,1)
   panes.splice(panes.indexOf(target)+Number(edge==='right'||edge==='bottom'),0,source)
   save()
  }else{
   panes[a]=target;panes[b]=source
  }
  active=panes.indexOf(source)
  for(const [index,pane] of panes.entries())if(grid.children[index]!==pane.section)grid.insertBefore(pane.section,grid.children[index])
  render()
 }
 function dropEdge(event,section){
  const r=section.getBoundingClientRect()
  const x=(event.clientX-r.left)/r.width,y=(event.clientY-r.top)/r.height
  const distances=[['left',x],['right',1-x],['top',y],['bottom',1-y]].sort((a,b)=>a[1]-b[1])
  if(panes.length>2&&distances[1][1]<.18)return 'corner'
  return distances[0][1]<.18?distances[0][0]:''
 }
 const space=el('button','탐색 영역 확대');space.type='button';space.className='explorer-space-toggle'
 toolbar.append(mode,label,space)
 const body=el('div');body.className='explorer-workspace-body'
 const treePanel=el('nav');treePanel.className='explorer-tree';treePanel.setAttribute('aria-label','폴더 트리')
 const treeTitle=el('strong','폴더');treePanel.append(treeTitle)
 const tree=createExplorerTree({viewport:treePanel,select:id=>navigate(panes[active],id),load:options.load,decorateFolder:options.decorateFolder})
 const grid=el('div');grid.className='explorer-pane-grid'
 const syncDividers=createPaneDividers(grid)
 const transferSlot=el('div');transferSlot.className='explorer-move-slot'
 const treeGrip=el('div')
 treeGrip.className='explorer-tree-grip';treeGrip.tabIndex=0
 treeGrip.title='폴더 트리 너비 조절'
 treeGrip.setAttribute('aria-label',treeGrip.title)
 treeGrip.setAttribute('role','separator');treeGrip.setAttribute('aria-orientation','vertical')
 treeGrip.setAttribute('aria-valuemin','12');treeGrip.setAttribute('aria-valuemax','48')
 function applyTreeWidth(percent){
  treeWidth=Math.max(12,Math.min(48,percent))
  body.style.setProperty('--tree-width',treeWidth+'%')
  treeGrip.setAttribute('aria-valuenow',String(Math.round(treeWidth)))
 }
 if(treeWidth!==null)applyTreeWidth(treeWidth)
 const visibleTreeWidth=()=>100*treePanel.getBoundingClientRect().width/body.clientWidth
 treeGrip.onfocus=()=>treeGrip.setAttribute('aria-valuenow',String(Math.round(visibleTreeWidth())))
 treeGrip.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return
  e.preventDefault();applyTreeWidth(visibleTreeWidth()+(e.key==='ArrowLeft'?-2:2));save()
 }
 treeGrip.onpointerdown=e=>{
  if(e.button!==0)return
  e.preventDefault();treeGrip.focus();treeGrip.setPointerCapture(e.pointerId)
  const start=e.clientX,width=visibleTreeWidth()
  treeGrip.onpointermove=move=>{if(move.pointerId===e.pointerId)applyTreeWidth(width+100*(move.clientX-start)/body.clientWidth)}
  treeGrip.onlostpointercapture=()=>{treeGrip.onpointermove=null;save()}
 }
 body.append(treePanel,grid,transferSlot,treeGrip);viewport.append(toolbar,body)
 const shortWindow=matchMedia('(max-height:800px)')
 const isExpanded=()=>!!(multi&&wide.matches&&!viewport.hidden&&(expanded??(shortWindow.matches&&panes.length>=3)))
 shortWindow.addEventListener('change',()=>{if(!viewport.hidden)render()})
 wide.addEventListener('change',()=>{if(!viewport.hidden)render()})

 function add(selected,initialTabs,focusedIndex=0){
  const pane={id:++serial,selected,search:''},section=el('section')
  pane.section=section;section.className='explorer-pane';section.dataset.pane=String(pane.id)
  const head=el('div');head.className='explorer-pane-heading'
  const title=el('strong'),search=el('input');pane.title=title
  head.draggable=true
  title.onkeydown=e=>{
   if(!e.altKey||!['ArrowLeft','ArrowRight'].includes(e.key))return
   const index=panes.indexOf(pane)+(e.key==='ArrowRight'?1:-1)
   if(!panes[index])return
   e.preventDefault();movePane(pane,panes[index],'');title.focus()
  }
  title.title='상단을 다른 창에 끌어 위치 교환 · 가장자리에 놓아 분할 방향 변경 · Alt+좌우로 위치 교환'
  head.onpointerdown=e=>{head.draggable=!e.target.closest('input,button')&&panes.length>1}
  head.ondragstart=e=>{
   if(!multi||panes.length<2||getData().busy){e.preventDefault();return}
   draggedPane=pane;e.dataTransfer.setData('application/x-minfolder-pane',String(pane.id));e.dataTransfer.effectAllowed='move'
  }
  head.ondragend=()=>{draggedPane=null;for(const item of panes)delete item.section.dataset.dock}
  section.ondragover=e=>{if(draggedPane&&draggedPane!==pane){e.preventDefault();section.dataset.dock=dropEdge(e,section)||'center'}}
  section.ondragleave=e=>{if(!section.contains(e.relatedTarget))delete section.dataset.dock}
  section.ondrop=e=>{
   if(!draggedPane)return
   e.preventDefault();e.stopPropagation();delete section.dataset.dock
   movePane(draggedPane,pane,dropEdge(e,section));draggedPane=null
  }
  search.type='search';search.placeholder='이 창에서 검색';pane.input=search
  const maximize=el('button','크게');maximize.type='button'
  maximize.onclick=()=>{active=panes.indexOf(pane);maximized=maximized===pane.id?null:pane.id;render()}
  pane.maximize=maximize
  head.append(title,search,maximize)
  const content=el('div');pane.content=content;content.className='explorer-pane-content'
  const body=el('div');body.className='explorer-tab-body'
  const strip=el('nav');strip.className='explorer-folder-tabs';strip.setAttribute('aria-label','폴더 탭')
  const list=el('div');list.className='explorer-tab-list'
  const plus=el('button','+');plus.type='button';plus.title='현재 폴더를 새 탭에서 열기';plus.setAttribute('aria-label',plus.title)
  const toggle=el('button');toggle.type='button';toggle.title='폴더 탭 목록'
  toggle.setAttribute('aria-expanded','false')
  function showTabs(open){
   toggle.setAttribute('aria-expanded',String(open))
   list.hidden=plus.hidden=!open
  }
  toggle.onclick=()=>showTabs(list.hidden)
  toggle.ondragenter=()=>showTabs(true)
  strip.onkeydown=e=>{if(e.key==='Escape'&&!list.hidden){showTabs(false);toggle.focus()}}
  showTabs(false)
  const tabs=[]
  let currentTab
  function openTab(id,saved){
   const tab=saved??{id,history:id?[id]:[],cursor:id?0:-1},item=el('span'),link=el('button'),close=el('button','×')
   link.type=close.type='button'
   link.onclick=()=>{currentTab=tab;navigate(pane,tab.id);render()}
   close.onclick=()=>{
    const i=tabs.indexOf(tab)
    tabs.splice(i,1);item.remove()
    if(currentTab===tab){currentTab=tabs[Math.min(i,tabs.length-1)];navigate(pane,currentTab.id)}
    render();currentTab.link.focus()
   }
   Object.assign(tab,{link,close,item});tabs.push(tab);currentTab=tab
   item.append(link,close);list.append(item)
  }
  plus.onclick=()=>{openTab(pane.selected);render();currentTab.link.focus()}
  if(initialTabs){
   for(const saved of initialTabs)openTab(saved.id,saved)
   currentTab=tabs[focusedIndex]
  }else openTab(selected)
  pane.tabStates=()=>tabs.map(({id,history,cursor})=>({id,history,cursor}))
  pane.appendTabs=saved=>{
   const keep=currentTab
   for(const tab of saved)openTab(tab.id,tab)
   currentTab=keep
  }
  pane.takeBackgroundTab=()=>{
   const index=tabs.findIndex(tab=>tab!==currentTab)
   if(index<0)return null
   const [tab]=tabs.splice(index,1)
   tab.item.remove()
   return {id:tab.id,history:tab.history,cursor:tab.cursor}
  }
  pane.activeTab=()=>tabs.indexOf(currentTab)
  pane.paintTabs=data=>{
   if(pane.selected&&currentTab.history[currentTab.cursor]!==pane.selected){
    currentTab.history.splice(currentTab.cursor+1,Infinity,pane.selected)
    currentTab.cursor=currentTab.history.length-1
   }
   currentTab.id=pane.selected
   strip.hidden=!data.root
   toggle.textContent='탭 '+tabs.length+'개'
   plus.disabled=!!data.busy
   for(const tab of tabs){
    const node=data.nodes.get(tab.id),names=[]
    for(let n=node;n;n=data.nodes.get(n.parent))names.unshift(n.name)
    tab.link.textContent=node?.name??'폴더'
    tab.link.title=names.join(' › ')
    if(node)tab.link.dataset.tabFolder=node.id
    else delete tab.link.dataset.tabFolder
    tab.link.disabled=!!data.busy||!node
    tab.link.setAttribute('aria-pressed',String(tab===currentTab))
    tab.close.hidden=tabs.length===1;tab.close.disabled=!!data.busy
    tab.close.setAttribute('aria-label',tab.link.textContent+' 탭 닫기')
   }
  }
  strip.append(toggle,list,plus);body.append(strip,content)
  section.append(head,body);grid.insertBefore(section,grid.querySelector('.pane-divider'));panes.push(pane)
  section.addEventListener('pointerdown',()=>setActive(pane))
  section.addEventListener('focusin',()=>setActive(pane))
  pane.view=createColumnView({...options,
   viewport:content,getData:()=>({... (snapshot??getData()),selected:pane.selected}),
   query:()=>multi?pane.search:query(),compact:()=>!!multi,details:()=>!!multi,
   historyOffset:step=>{
    let index=currentTab.cursor+step
    while(index>=0&&index<currentTab.history.length){
     const id=currentTab.history[index]
     if(snapshot.nodes.has(id))return ()=>{currentTab.cursor=index;navigate(pane,id)}
     index+=step
    }
   },
   select:id=>navigate(pane,id),
   pickResult:result=>{
    pane.search='';pane.input.value='';pane.selected=result.kind==='directory'?result.entry.id:result.parent.id
    active=panes.indexOf(pane);options.pickResult(result)
   }
  })
  search.oninput=()=>{pane.search=search.value;if(!pane.section.hidden&&!pane.content.contains(options.retainElement?.()))pane.view.render()}
 }

 mode.onclick=()=>{
  const open=panes.flatMap(p=>p.tabStates())
  const focused=panes.slice(0,active).reduce((sum,p)=>sum+p.tabStates().length,0)+panes[active].activeTab()
  clear()
  multi=!multi
  if(multi){
   const groups=open.slice(0,4).map(tab=>[tab])
   groups[groups.length-1].push(...open.slice(4))
   active=Math.min(focused,3)
   groups.forEach((group,index)=>{
    const selected=index===active?focused-index:0
    add(group[selected].id,group,selected)
   })
  }else add(open[focused].id,open,focused)
  lastGlobal=getData().selected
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
  while(panes.length<desired){
   const donor=panes.findLast(pane=>pane.tabStates().length>1)
   const tab=donor?.takeBackgroundTab()
   if(tab)add(tab.id,[tab])
   else add(current?.selected??getData().selected)
  }
  for(const removed of panes.splice(desired)){
   panes[desired-1].appendTabs(removed.tabStates())
   removed.section.remove()
  }
  maximized=null
  save();render()
 }
 space.onclick=()=>{expanded=!isExpanded();render()}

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
  mode.disabled=count.disabled=space.disabled=!!data.busy
  label.hidden=!multi
  count.disabled=!multi||!!data.busy
  count.value=String(visibleCount)
  space.hidden=!multi
  const full=isExpanded()
  space.textContent=full?'작업 화면 복원':'탐색 영역 확대'
  space.setAttribute('aria-pressed',String(full))
  viewport.dataset.expanded=String(full)
  options.placeTransfer?.(full?transferSlot:null)
  treeGrip.hidden=treePanel.hidden=!multi
  grid.dataset.count=String(visibleCount);grid.dataset.split=visibleCount===2?split:gridLayout
  grid.classList.toggle('is-maximized',maximized!==null)
  syncDividers(visibleCount,grid.dataset.split,maximized!==null)
  for(const [index,pane] of panes.entries()){
   pane.title.tabIndex=visibleCount>1?0:-1
   const number=index+1
   pane.section.setAttribute('aria-label','탐색 패널 '+number)
   pane.input.setAttribute('aria-label','패널 '+number+' 검색')
   if(!data.nodes.has(pane.selected))pane.selected=data.root?.id
   pane.paintTabs(data)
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
