import {createColumnView} from './column-view.js'
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n}
// Each pane owns navigation, search and paging; all panes share the read cache.
export function createExplorerWorkspace(options){
 const {viewport,getData,select,query}=options;let panes=[],active=0,serial=0,rootId=null,maximized=null,lastQuery='',snapshot=null,lastGlobal=null
 viewport.classList.add('explorer-workspace')
 const toolbar=el('div');toolbar.className='explorer-workspace-tools';const label=el('label','화면 '),count=el('select');count.setAttribute('aria-label','탐색 패널 수');for(let i=1;i<=4;i++){const o=el('option',i+'개');o.value=i;count.append(o)}label.append(count);const hint=el('small','폴더는 패널별 탐색 · 파일 선택은 아래에 표시');toolbar.append(label,hint)
 const grid=el('div');grid.className='explorer-pane-grid';viewport.append(toolbar,grid)
 function activate(pane){active=panes.indexOf(pane);for(const p of panes)p.section.classList.toggle('active',p===pane)}
 function add(selected){
  const pane={id:++serial,selected,search:''},section=el('section');pane.section=section;section.className='explorer-pane';section.dataset.pane=String(pane.id);section.setAttribute('aria-label','탐색 패널 '+pane.id)
  const head=el('div');head.className='explorer-pane-heading';const title=el('strong','패널 '+pane.id),search=el('input');search.type='search';search.placeholder='이 패널에서 검색';search.setAttribute('aria-label','패널 '+pane.id+' 검색');pane.input=search
  const maximize=el('button','크게');maximize.type='button';maximize.setAttribute('aria-label','패널 '+pane.id+' 크게 보기');maximize.onclick=()=>{maximized=maximized===pane.id?null:pane.id;render()};pane.maximize=maximize
  head.append(title,search,maximize);const content=el('div');pane.content=content;content.className='explorer-pane-content';section.append(head,content);grid.append(section);panes.push(pane)
  const navigate=id=>{activate(pane);pane.selected=id;select(id)}
  section.addEventListener('pointerdown',()=>activate(pane));section.addEventListener('focusin',()=>activate(pane))
  pane.view=createColumnView({...options,viewport:content,getData:()=>({... (snapshot??getData()),selected:pane.selected}),query:()=>panes.length===1?query():pane.search,compact:()=>panes.length>1,select:navigate,pickResult:result=>{pane.search='';pane.input.value='';pane.selected=result.kind==='directory'?result.entry.id:result.parent.id;activate(pane);options.pickResult(result)}})
  search.oninput=()=>{pane.search=search.value;if(!pane.section.hidden&&(!options.retainElement?.()||!pane.content.contains(options.retainElement())))pane.view.render()}
 }
 count.onchange=()=>{const desired=Math.max(1,Math.min(4,Number(count.value)||1));const start=panes[active]?.selected??getData().selected;while(panes.length<desired)add(start);if(desired===1&&panes.length>1)panes[0].selected=start;while(panes.length>desired)panes.pop().section.remove();active=Math.min(active,panes.length-1);maximized=null;render()}
 function clear(){
  for(const pane of panes)pane.section.remove()
  panes=[];active=0;serial=0;maximized=null
 }
 function restore({folders,active:index}){
  const data=getData()
  clear();rootId=data.root?.id??null;lastGlobal=data.selected
  for(const id of folders)add(id??rootId)
  active=index
  render()
 }
 function render(){
  const data=getData();snapshot=data;const id=data.root?.id??null
  if(id!==rootId){clear();rootId=id}
  if(!panes.length)add(data.selected)
  if(panes.length===1&&data.selected!==lastGlobal)panes[0].selected=data.selected
  lastGlobal=data.selected
  if(query()!==lastQuery){lastQuery=query();const p=panes[active];p.search=lastQuery;p.input.value=lastQuery}
  count.value=String(panes.length);count.disabled=!!data.busy;grid.dataset.count=String(panes.length);grid.classList.toggle('is-maximized',maximized!==null)
  for(const pane of panes){if(!data.nodes.has(pane.selected))pane.selected=data.root?.id;pane.section.hidden=maximized!==null&&maximized!==pane.id;pane.section.classList.toggle('active',pane===panes[active]);pane.maximize.textContent=maximized===pane.id?'복원':'크게';pane.maximize.setAttribute('aria-label','패널 '+pane.id+(maximized===pane.id?' 분할 복원':' 크게 보기'));pane.maximize.disabled=!!data.busy;pane.input.disabled=!!data.busy;if(!pane.section.hidden&&(!options.retainElement?.()||!pane.content.contains(options.retainElement())))pane.view.render()}
 }
 return {
  render,restore,data:getData,currentFolder:()=>panes[active]?.selected,
  positions:pathFor=>({folders:panes.length?panes.map(p=>pathFor(p.selected)??[]):[pathFor(getData().selected)??[]],active}),
  reset(){clear();rootId=null;lastQuery='';lastGlobal=null;snapshot=null},
  restoreFolder(index,id){const pane=panes[index];if(pane&&id){pane.selected=id;render()}},
  navigate(id){const p=panes[active];if(p)p.selected=id;select(id)}
 }
}
