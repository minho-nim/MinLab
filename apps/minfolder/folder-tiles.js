import {bindFileActivation} from './file-activation.js'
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
export function createFolderTiles({viewport,getData,query,selectFolder,selectFile,openFile,decorateFile}){
 viewport.className='folder-tile-view';viewport.setAttribute('aria-label','파일 수 기준 폴더 타일');let scope=null,rootId=null
 const toolbar=el('div',undefined,'folder-tile-tools'),up=button('상위 폴더',()=>{const data=getData(),node=data.nodes.get(scope);if(node?.parent!=null)navigate(node.parent)}),path=el('nav');path.setAttribute('aria-label','폴더 타일 경로');const criteria=el('span','크기 = 읽은 파일 수');toolbar.append(up,path,criteria)
 const board=el('div',undefined,'folder-tile-board'),unknown=el('div',undefined,'folder-tile-unread'),info=el('p',undefined,'folder-tile-info');info.setAttribute('role','status');const filesPanel=el('details',undefined,'folder-tile-files-panel'),filesTitle=el('summary')
 const fileList=el('div',undefined,'folder-tile-file-list');filesPanel.append(filesTitle,fileList)
 const content=el('div',undefined,'folder-tile-content');content.append(board,filesPanel)
 viewport.append(toolbar,content,unknown,info)
 let renderedScope=null
 filesPanel.addEventListener('toggle',()=>{if(!viewport.hidden)render()})
 function navigate(id){if(getData().busy)return;scope=id;selectFolder(id);render()}
 function render(){
  const data=getData();if(rootId!==data.root?.id){rootId=data.root?.id;scope=rootId}
  const current=data.nodes.get(scope)??data.root,counts=folderTileCounts(data),q=query().trim();board.replaceChildren();unknown.replaceChildren();path.replaceChildren();up.disabled=data.busy||current?.parent==null
  if(!current){board.append(el('p','폴더를 연결하면 읽은 파일 수로 타일을 표시해요.','empty'));info.textContent='폴더 크기를 확인하기 위한 추가 스캔은 하지 않아요.';return}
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
  const children=current.children.map(id=>data.nodes.get(id)).filter(n=>n&&matchesBranch(n))
  const positive=children.filter(n=>counts.get(n.id).files>0)
  const files=current.files.filter(f=>matchesName(f.name+' '+current.path,q))
  const scopeChanged=renderedScope!==current.id
  renderedScope=current.id
  filesPanel.hidden=!files.length
  content.classList.toggle('files-only',files.length>0&&positive.length===0&&children.length===0)
  if(scopeChanged)filesPanel.open=positive.length===0&&files.length>0
  fileList.replaceChildren()
  filesTitle.textContent='현재 폴더의 파일 '+files.length+'개'
  for(const file of files.slice(0,100)){
   const b=button(file.name,()=>{});b.title=file.name;b.dataset.fileType=fileType(file.name);b.disabled=data.busy
   bindFileActivation(b,{select:()=>selectFile({entry:file,parent:current,kind:'file'}),open:()=>openFile({entry:file,parent:current,kind:'file'}),available:()=>!getData().busy})
   decorateFile?.(b,file,current)
   fileList.append(b)
  }
  if(files.length>100)fileList.append(el('small','앞의 100개 표시 · 탐색기에서 더 볼 수 있어요.'))
  const width=board.clientWidth||800,height=board.clientHeight||240
  const items=positive.map(node=>({node,weight:counts.get(node.id).files})).sort((a,b)=>b.weight-a.weight)
  let rectangles=tileRectangles(items.slice(0,24),0,0,width,height)
  const readable=rectangles.filter(rect=>rect.width>=110&&rect.height>=46)
  const main=readable.length?readable:rectangles.slice(0,1)
  if(main.length!==rectangles.length)rectangles=tileRectangles(main,0,0,width,height)
  const drawn=new Set(rectangles.map(rect=>rect.node.id))
  function countLabel(node){
   const value=counts.get(node.id)
   if(node.error)return '읽기 실패'
   if(!value.files)return value.incomplete?'아직 읽지 않음':'빈 폴더'
   return value.files+'개'+(value.incomplete?' +':'')
  }
  for(const rect of rectangles){
   const tile=button('',()=>navigate(rect.node.id));tile.className='folder-tile folder-tile-card';tile.title=rect.node.path;tile.disabled=data.busy
   Object.assign(tile.style,{left:rect.x/width*100+'%',top:rect.y/height*100+'%',width:rect.width/width*100+'%',height:rect.height/height*100+'%'})
   tile.append(el('strong',rect.node.name),el('span',countLabel(rect.node)))
   board.append(tile)
  }
  for(const node of children.filter(n=>!drawn.has(n.id))){
   const b=button(node.name+' · '+countLabel(node),()=>navigate(node.id));b.title=node.path;b.disabled=data.busy;unknown.append(b)
  }
  if(!board.childElementCount)board.append(el('p',current.error?'폴더를 읽지 못했어요. 선택 폴더 새로고침으로 다시 시도해 주세요.':q&&!files.length&&!children.length?'검색에 맞는 타일이 없어요.':children.length?'아래 폴더를 열면 읽은 파일 수에 따라 타일이 나타나요.':files.length?'하위 폴더가 없어요.':'빈 폴더예요.','empty'))
  const count=counts.get(current.id);info.textContent=`읽은 파일 ${count.files}개${count.incomplete?' · 일부만 읽음, +는 미열람 항목 있음':''} · 상자는 파일 수 비율 · 폴더 클릭은 확대, 파일 클릭은 선택${positive.length>drawn.size?' · 작은 폴더는 아래 목록':''}`;info.title=info.textContent
 }
 const observer=new ResizeObserver(()=>{if(!viewport.hidden)render()});observer.observe(viewport)
 return {render,reset(){scope=null;rootId=null;renderedScope=null;filesPanel.open=false}}
}
