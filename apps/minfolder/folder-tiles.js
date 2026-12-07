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
export function createFolderTiles({viewport,getData,query,selectFolder,selectFile,openFile}){
 viewport.className='folder-tile-view';viewport.setAttribute('aria-label','파일 수 기준 폴더 타일');let scope=null,rootId=null
 const toolbar=el('div',undefined,'folder-tile-tools'),up=button('상위 폴더',()=>{const data=getData(),node=data.nodes.get(scope);if(node?.parent!=null)navigate(node.parent)}),path=el('nav');path.setAttribute('aria-label','폴더 타일 경로');const criteria=el('span','크기 = 읽은 파일 수');toolbar.append(up,path,criteria)
 const board=el('div',undefined,'folder-tile-board'),unknown=el('div',undefined,'folder-tile-unread'),info=el('p',undefined,'folder-tile-info');info.setAttribute('role','status');viewport.append(toolbar,board,unknown,info)
 function navigate(id){if(getData().busy)return;scope=id;selectFolder(id);render()}
 function render(){
  const data=getData();if(rootId!==data.root?.id){rootId=data.root?.id;scope=rootId}
  const current=data.nodes.get(scope)??data.root,counts=folderTileCounts(data),q=query().trim();board.replaceChildren();unknown.replaceChildren();path.replaceChildren();up.disabled=data.busy||current?.parent==null
  if(!current){board.append(el('p','폴더를 연결하면 읽은 파일 수로 타일을 표시해요.','empty'));info.textContent='폴더 크기를 확인하기 위한 추가 스캔은 하지 않아요.';return}
  const chain=[];for(let n=current;n;n=data.nodes.get(n.parent))chain.unshift(n)
  for(const n of chain){const crumb=button(n.name,()=>navigate(n.id));crumb.disabled=data.busy;if(n.id===current.id)crumb.setAttribute('aria-current','location');path.append(crumb)}
  let drawn=0
  const matched=new Map();function matchesBranch(node){if(!q)return true;if(matched.has(node.id))return matched.get(node.id);matched.set(node.id,false);const value=matchesName(node.name+' '+node.path,q)||node.files.some(f=>matchesName(f.name+' '+node.path,q))||node.children.some(id=>data.nodes.has(id)&&matchesBranch(data.nodes.get(id)));matched.set(node.id,value);return value}
  function draw(node,container,depth){
   const children=node.children.map(id=>data.nodes.get(id)).filter(Boolean),items=[]
   for(const child of children){const value=counts.get(child.id);if(value.files>0&&matchesBranch(child))items.push({node:child,weight:value.files})}
   const files=node.files.filter(f=>!q||matchesName(f.name+' '+node.path,q));if(files.length)items.push({files,node,weight:files.length})
   const rectangles=tileRectangles(items.sort((a,b)=>b.weight-a.weight),0,0,1000,400)
   for(const rect of rectangles){if(drawn++>=180)break;const tile=el('section',undefined,'folder-tile'+(rect.files?' folder-tile-files':''));Object.assign(tile.style,{left:rect.x/10+'%',top:rect.y/4+'%',width:rect.width/10+'%',height:rect.height/4+'%'});container.append(tile)
    if(rect.files){const title=el('strong',`파일 ${rect.files.length}개`);tile.append(title);const list=el('div',undefined,'folder-tile-file-list');tile.append(list);for(const file of rect.files.slice(0,100)){const b=button(file.name,()=>{});b.title=file.name;b.dataset.fileType=fileType(file.name);b.disabled=data.busy;bindFileActivation(b,{select:()=>selectFile({entry:file,parent:node,kind:'file'}),open:()=>openFile({entry:file,parent:node,kind:'file'}),available:()=>!getData().busy});list.append(b)}if(rect.files.length>100)list.append(el('small','앞의 100개 표시 · 탐색기에서 더 볼 수 있어요.'))}
    else{const value=counts.get(rect.node.id),heading=button(rect.node.name+' · '+value.files+'개'+(value.incomplete?' +':''),()=>navigate(rect.node.id));heading.title=rect.node.path+' · '+value.files+'개'+(value.incomplete?' · 아직 읽지 않은 하위 항목이 있어요.':'');heading.disabled=data.busy;tile.append(heading);if(depth<1&&rect.width>180&&rect.height>100){const nested=el('div',undefined,'folder-tile-nested');tile.append(nested);draw(rect.node,nested,depth+1)}else{heading.classList.add('folder-tile-large')}}
   }
  }
  draw(current,board,0)
  const zero=current.children.map(id=>data.nodes.get(id)).filter(Boolean).filter(n=>counts.get(n.id)?.files===0&&matchesBranch(n))
  for(const node of zero){const value=counts.get(node.id),b=button(node.name+' · '+(node.error?'읽기 실패':value.incomplete?'아직 읽지 않음':'빈 폴더'),()=>navigate(node.id));b.title=node.path;b.disabled=data.busy;unknown.append(b)}
  if(!board.childElementCount)board.append(el('p',current.error?'폴더를 읽지 못했어요. 선택 폴더 새로고침으로 다시 시도해 주세요.':q?'검색에 맞는 타일이 없어요.':zero.length?'아래 폴더를 열면 읽은 파일 수에 따라 타일이 나타나요.':current.loading||!current.loaded?'폴더 내용을 읽는 중…':'빈 폴더예요.','empty'))
  const count=counts.get(current.id);info.textContent=`읽은 파일 ${count.files}개${count.incomplete?' · 일부만 읽음, +는 미열람 항목 있음':''} · 상자는 파일 수 비율 · 폴더 클릭은 확대, 파일 클릭은 선택${drawn>=180?' · 최대 180개 타일 표시':''}`;info.title=info.textContent
 }
 return {render,reset(){scope=null;rootId=null}}
}
