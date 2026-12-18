import {createRelationshipMotion} from './relationship-motion.js'
import {buildRelationships,graphPageSize,layoutRelationships} from './relationship-model.js'
import {matchesName} from './name-search.js'
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n}
const svg=(tag,attrs={})=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,value]of Object.entries(attrs))n.setAttribute(key,String(value));return n}
const colors={dark:['#e7aeab','#e7c77e','#a2cebd','#b8a9de','#cbcb90','#93b8ce'],light:['#aa565a','#946823','#417c6a','#796495','#738143','#507896']}
export function createRelationshipView({viewport,getData,getRevision,isBusy=()=>getData().busy,query,selectFile,openFile,selectFolder,dropFile,dropOnFolder,readMore}){
 viewport.className='relationship-view';viewport.setAttribute('aria-label','파일·폴더 관계 그래프')
 const tools=el('div');tools.className='relationship-tools'
 const label=el('label','연결 기준 '),strength=el('select')
 label.className='relationship-criteria';strength.setAttribute('aria-label','관계 연결 기준')
 for(const [value,name]of [[2,'업무 폴더·비슷한 파일명'],[3,'업무 폴더·프로젝트명'],[1,'같은 폴더의 문서 종류 포함'],['compare','다른 공사의 같은 문서 종류']]){const o=el('option',name);o.value=value;strength.append(o)}label.append(strength)
 const checkbox=(text,accessibleName=text)=>{
  const label=el('label'),input=el('input');input.type='checkbox'
  input.setAttribute('aria-label',accessibleName);label.append(input,document.createTextNode(text))
  return {label,input}
 }
 const {label:nearLabel,input:near}=checkbox('선택 주변만','선택 주변만 보기')
 const {label:namesLabel,input:names}=checkbox('주요 이름표','주요 이름표 보기')
 const {label:singlesLabel,input:singles}=checkbox('연결 없는 항목')
 singles.checked=true
 const {label:pagedLabel,input:paged}=checkbox('220개씩 나눠 보기')
 const appearance=el('select');appearance.setAttribute('aria-label','그래프 배경')
 for(const [value,text]of [['light','밝게'],['dark','어둡게']]){const o=el('option',text);o.value=value;appearance.append(o)}
 appearance.value='light'
 try{if(localStorage.getItem('minfolder.graph-appearance')==='dark')appearance.value='dark'}catch{}
 const backgroundLabel=el('label','배경');backgroundLabel.append(appearance)
 const settings=el('details'),settingsToggle=el('summary','표시 설정'),settingsBody=el('div')
 settings.className='relationship-settings';settingsBody.className='relationship-settings-body'
 settingsBody.append(namesLabel,singlesLabel,pagedLabel,backgroundLabel);settings.append(settingsToggle,settingsBody)
 const graphButton=label=>{const button=el('button',label);button.type='button';return button}
 const zoomOut=graphButton('−'),zoomIn=graphButton('+'),fit=graphButton('화면 맞춤'),zoomPercent=el('span','100%')
 zoomOut.setAttribute('aria-label','관계 그래프 축소');zoomIn.setAttribute('aria-label','관계 그래프 확대')
 const cameraControls=el('div');cameraControls.className='relationship-camera'
 cameraControls.setAttribute('role','group');cameraControls.setAttribute('aria-label','그래프 확대·축소')
 zoomPercent.className='relationship-zoom-value';cameraControls.append(zoomOut,zoomPercent,zoomIn,fit)
 const more=graphButton('하위 폴더 더 읽기'),previous=graphButton('이전 항목'),next=graphButton('다음 항목')
 previous.hidden=next.hidden=true
 const paging=el('div');paging.className='relationship-paging';paging.append(previous,next)
 const expand=graphButton('그래프 크게 보기')
 expand.className='graph-space-toggle'
 function setExpanded(value){
  viewport.dataset.expanded=String(value)
  expand.setAttribute('aria-pressed',String(value))
  expand.textContent=value?'작업 화면 복원':'그래프 크게 보기'
 }
 setExpanded(false)
 expand.onclick=()=>setExpanded(viewport.dataset.expanded!=='true')
 viewport.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&viewport.dataset.expanded==='true'){
   setExpanded(false);expand.focus();event.stopPropagation()
  }
 })
 tools.append(label,more,cameraControls,settings,paging,expand)
 document.addEventListener('pointerdown',event=>{
  if(settings.open&&!settings.contains(event.target))settings.open=false
 })
 const surface=el('div');surface.className='relationship-surface';const picture=svg('svg',{viewBox:'0 0 1000 460',role:'group','aria-label':'이름·경로가 관련된 자료'});const relations=el('aside');relations.className='relationship-neighbors';relations.hidden=true
 relations.setAttribute('aria-label','선택 항목과 직접 연결된 자료')
 const relationName=el('strong'),closeRelations=el('button','×');closeRelations.type='button';closeRelations.setAttribute('aria-label','그래프 선택 해제')
 const relationList=el('ul'),relationHeader=el('div'),relationMeta=el('div'),relationCount=el('span')
 relationHeader.className='relationship-detail-heading';relationMeta.className='relationship-detail-tools'
 relationHeader.append(relationName,closeRelations);relationMeta.append(relationCount,nearLabel)
 relations.append(relationHeader,relationMeta,relationList);surface.append(picture,relations)
 const info=el('p','읽은 항목만 표시 · 파일 본문은 읽지 않아요.');info.className='relationship-info';info.setAttribute('role','status');viewport.append(tools,surface,info)
 let signature='',layoutOptions='',layout={nodes:[],edges:[],communities:[],width:1000,height:460},selected=null,zoom=1,panX=0,panY=0,pan=null,baseInfo='',rootId=null
 const colorIds=new Map()
 let autoRoot=null,batchRedraw=0
 let detailsKey='',drawnKey='',modelKey='',model=null,pendingRender=0,cameraKey=''
 let geometry=[],gesture=null,suppressClick=false,page=0,lastQuery='',reading=null,readStatus=''
 const motion=createRelationshipMotion({
  layout:()=>layout,
  paint:()=>{for(const update of geometry)update()},
  enabled:()=>!viewport.hidden&&!document.hidden&&!isBusy()
 })
 function graphPoint(event){
  const matrix=picture.getScreenCTM()
  return matrix?new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()):null
 }

 function nodeColor(node){if(!node.degree)return appearance.value==='dark'?'#676969':'#687486';if(!colorIds.has(node.groupKey))colorIds.set(node.groupKey,colorIds.size%colors.dark.length);return colors[appearance.value][colorIds.get(node.groupKey)]}
 function camera(){
  const w=layout.width/zoom,h=layout.height/zoom
  const limit=(offset,size,visible)=>visible>=size?(size-visible)/2:Math.max(0,Math.min(size-visible,offset))
  panX=limit(panX,layout.width,w);panY=limit(panY,layout.height,h)
  const box=[panX,panY,w,h].join(' ')
  if(cameraKey!==box){cameraKey=box;picture.setAttribute('viewBox',box);zoomPercent.textContent=Math.round(zoom*100)+'%'}
  const busy=isBusy();zoomIn.disabled=busy||zoom>=2.5;zoomOut.disabled=busy||zoom<=.6
 }
 function requestRender(){
  if(reading&&!viewport.hidden){
   if(!batchRedraw)batchRedraw=setTimeout(()=>{batchRedraw=0;if(!viewport.hidden)render()},800)
   return
  }
  if(!pendingRender&&!viewport.hidden)pendingRender=requestAnimationFrame(()=>{pendingRender=0;if(!viewport.hidden)render()})
 }
 function choose(node){
  if(isBusy())return
  selected=node.id
  if(node.kind==='file')selectFile({entry:node.entry,parent:node.parent,kind:'file'})
  else selectFolder(node.entry.id)
  render()
 }
 function clearSelection(){selected=null;render()}
 closeRelations.onclick=clearSelection
 function showRelations(chosen,incident,byId,busy){
  relations.hidden=!chosen;surface.classList.toggle('with-neighbors',!!chosen)
  if(!chosen){detailsKey='';relationList.replaceChildren();return}
  const key=JSON.stringify([chosen.id,busy,incident])
  if(detailsKey===key)return
  detailsKey=key
  relationName.textContent=chosen.name
  relationCount.textContent=incident.length+'개 연결'
  relationName.title=chosen.path
  closeRelations.disabled=busy
  relationList.replaceChildren(...[...incident].sort((a,b)=>b.strength-a.strength).map(edge=>{
   const node=byId.get(edge.source===chosen.id?edge.target:edge.source)
   const item=el('li'),button=el('button',node.name),reason=el('small',edge.reason)
   button.type='button';button.disabled=busy;button.title=node.path
   button.onclick=()=>{choose(node);picture.querySelector(`[data-relation-node="${CSS.escape(node.id)}"]`)?.focus({preventScroll:true})}
   item.append(button,reason);return item
  }))
  if(!incident.length)relationList.append(el('li','연결 기준에 해당하는 자료가 없어요.'))
 }
 let cachedData,cachedRevision,incomplete=0,paintSelection,lastPaintedSelection
 function render(){
  if(pendingRender){cancelAnimationFrame(pendingRender);pendingRender=0}
  const revision=getRevision()
  if(!cachedData||revision!==cachedRevision){
   cachedData=getData();cachedRevision=revision
   incomplete=[...cachedData.nodes.values()].filter(node=>!node.done).length
  }
  const data=cachedData,busy=isBusy(),q=query().trim(),width=Math.max(240,surface.clientWidth||1000),height=Math.max(100,surface.clientHeight||460)
  if(rootId!==data.root?.id){rootId=data.root?.id;colorIds.clear();page=0}
  if(q!==lastQuery){lastQuery=q;page=0}
  if(data.root&&autoRoot!==rootId&&!reading&&!viewport.hidden&&!isBusy()){
   autoRoot=rootId
   const startRoot=rootId
   queueMicrotask(()=>{if(!viewport.hidden&&rootId===startRoot&&!reading&&!isBusy())void discover(startRoot,true)})
  }
  more.disabled=!data.root||!!busy
  more.textContent=reading?'읽기 중지':'하위 폴더 더 읽기'
  const selectedFolder=layout.nodes.find(n=>n.id===selected&&n.kind==='directory')
  more.title=(selectedFolder?.name??data.root?.name??'기준 폴더')+'의 하위 폴더 읽기'
  viewport.dataset.appearance=appearance.value;picture.classList.toggle('show-names',names.checked)
  const options=JSON.stringify([data.root?.id,strength.value,q,page,paged.checked])
  const dataKey=revision+'|'+options
  const key=width+'x'+height+'|'+dataKey
  let changed=false
  if(signature!==key){
   motion.stop();gesture=null;changed=true
   const keepPositions=options===layoutOptions&&Math.abs(width-layout.width)<90&&Math.abs(height-layout.height)<90
   const prior=keepPositions?new Map(layout.nodes.map(n=>[n.id,n])):new Map();signature=key;layoutOptions=options
   if(modelKey!==dataKey){
    model=buildRelationships(data,{minStrength:Number(strength.value),compareTypes:strength.value==='compare',query:q,limit:paged.checked?graphPageSize:Infinity,offset:page*graphPageSize})
    modelKey=dataKey
   }
   if(page&&page*graphPageSize>=model.matched){page=0;render();return}
   layout=layoutRelationships(model,{width,height})
   for(const node of layout.nodes){const old=prior.get(node.id);if(old){node.x=old.x;node.y=old.y;node.anchorX=old.anchorX;node.anchorY=old.anchorY}}
   if(layout.nodes.length<=graphPageSize)for(const node of layout.nodes)if(!prior.has(node.id))for(let attempt=0;attempt<4;attempt++)for(const old of prior.values()){const dx=node.x-old.x||.5,dy=node.y-old.y||.5,d=Math.hypot(dx,dy),minimum=(node.radius??4)+(old.radius??4)+12;if(d<minimum){node.x=Math.max(20,Math.min(width-20,node.x+dx/d*(minimum-d)));node.y=Math.max(20,Math.min(height-20,node.y+dy/d*(minimum-d)))}}
   for(const node of layout.nodes){node.anchorX??=node.x;node.anchorY??=node.y}
   if(!layout.nodes.some(n=>n.id===selected))selected=null
  }
  const canPage=!!model?.limited&&(singles.checked||!!q)
  paging.hidden=previous.hidden=next.hidden=!canPage;previous.disabled=!!busy||page===0
  next.disabled=!!busy||(page+1)*graphPageSize>=(model?.matched??0)
  const paintKey=JSON.stringify([near.checked?selected:null,near.checked,singles.checked,appearance.value,!!busy,data.root?.error,incomplete,readStatus])
  if(!changed&&paintKey===drawnKey){
   if(lastPaintedSelection!==selected)paintSelection()
   camera();return
  }
  drawnKey=paintKey
  picture.classList.remove('has-hover')
  picture.classList.toggle('has-selection',selected!==null)
  const focused=document.activeElement?.getAttribute('data-relation-node');picture.replaceChildren();geometry=[];picture.setAttribute('aria-busy',String(!!busy));strength.disabled=near.disabled=names.disabled=singles.disabled=appearance.disabled=fit.disabled=!!busy
  const incident=layout.edges.filter(e=>e.source===selected||e.target===selected),neighbors=new Set(incident.flatMap(e=>[e.source,e.target])),byId=new Map(layout.nodes.map(n=>[n.id,n]))
  const visible=new Set(layout.nodes.filter(n=>(q?matchesName(n.name+' '+n.path,q):singles.checked||n.degree>0||n.id===selected)&&(!near.checked||!selected||neighbors.has(n.id)||n.id===selected)).map(n=>n.id))
  if(!data.root||!visible.size){const message=svg('text',{x:24,y:42,class:'relationship-empty'});message.textContent=!data.root?'폴더를 연결하면 읽은 자료의 관계가 나타나요.':data.root.error?'폴더를 읽지 못했어요. 선택 폴더 새로고침으로 다시 시도해 주세요.':q?'검색에 맞는 자료가 없어요.':'연결된 자료가 없어요. 폴더를 더 열거나 연결 없는 항목을 표시하세요.';picture.append(message)}
  const linesByNode=new Map(),edgesByNode=new Map(),elements=new Map()
  for(const edge of layout.edges){
   if(!visible.has(edge.source)||!visible.has(edge.target))continue
   const a=byId.get(edge.source),b=byId.get(edge.target),line=svg('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:'relation-edge relation-edge-'+edge.kind+(edge.source===selected||edge.target===selected?' related':''),'vector-effect':'non-scaling-stroke'})
   line.style.setProperty('--edge-color',nodeColor(a));line.dataset.kind=edge.kind;line.dataset.reason=edge.reason;line.dataset.source=edge.source;line.dataset.target=edge.target;const title=svg('title');title.textContent=edge.reason;line.append(title)
   line.addEventListener('click',()=>{info.textContent='연결 이유: '+edge.reason});line.addEventListener('pointerenter',()=>{info.textContent='연결 이유: '+edge.reason});line.addEventListener('pointerleave',()=>{info.textContent=baseInfo});picture.append(line)
   for(const id of [edge.source,edge.target]){
    if(!linesByNode.has(id))linesByNode.set(id,[])
    linesByNode.get(id).push(line)
    if(!edgesByNode.has(id))edgesByNode.set(id,[])
    edgesByNode.get(id).push(edge)
   }
   const points=[a.x,a.y,b.x,b.y]
   geometry.push(()=>{
    const next=[a.x,a.y,b.x,b.y]
    for(const [i,attr] of ['x1','y1','x2','y2'].entries())if(Math.abs(next[i]-points[i])>=.3){
     points[i]=next[i];line.setAttribute(attr,next[i])
    }
   })
  }
  for(const group of layout.communities.filter(g=>g.count>=3).slice(0,6)){
   const hub=byId.get(group.hub);if(!hub||!visible.has(hub.id))continue
   const y=group.y+group.radius+18<height-10?group.y+group.radius+18:Math.max(18,group.y-group.radius-12)
   const title=svg('text',{x:group.x,y,'text-anchor':'middle',class:'relation-group'});title.textContent=group.name.length>18?group.name.slice(0,17)+'…':group.name;picture.append(title)
   const offset=y-group.y
   geometry.push(()=>{title.setAttribute('x',hub.x);title.setAttribute('y',Math.max(15,Math.min(height-10,hub.y+offset)))})
  }
  let labels=0
  for(const node of [...layout.nodes].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected))){
   if(!visible.has(node.id))continue
   const g=svg('g',{transform:`translate(${node.x},${node.y})`,class:'relation-node '+node.kind+(node.hub?' hub':'')+(node.id===selected?' selected':'')+(neighbors.has(node.id)?' neighbor':''),tabindex:busy?-1:0,role:'button','aria-label':node.name,'aria-pressed':String(node.id===selected),'data-relation-node':node.id})
   if(dropOnFolder&&node.kind==='directory')g.dataset.folder=node.entry.id
   g.style.setProperty('--node-color',nodeColor(node));const title=svg('title');title.textContent=node.name+'\n'+node.path
   g.append(title,svg('circle',{r:Math.max(6,node.radius+2),class:'relation-hit'}),svg('circle',{r:node.radius,class:'relation-dot','vector-effect':'non-scaling-stroke'}),svg('circle',{r:node.radius+4,class:'relation-selection','vector-effect':'non-scaling-stroke'}))
   let textName=node.name;if(node.kind==='file'&&textName.startsWith(node.group))textName=textName.slice(node.group.length).replace(/^[_ .-]+/,'')||node.name;if(textName.length>28)textName=textName.slice(0,27)+'…'
   const labelWidth=[...textName].reduce((sum,c)=>sum+(/[가-힣]/.test(c)?12:6),0),left=node.x+node.radius+labelWidth+10>width?-labelWidth-node.radius-7:node.radius+7
   const text=svg('text',{x:left,y:4,class:node.hub&&labels++<8?'name-candidate':''});text.textContent=textName;g.append(text)
   let lastX=node.x,lastY=node.y,lastLabel=left
   geometry.push(()=>{
    if(Math.abs(node.x-lastX)<.3&&Math.abs(node.y-lastY)<.3)return
    lastX=node.x;lastY=node.y;g.setAttribute('transform',`translate(${lastX},${lastY})`)
    const label=node.x+node.radius+labelWidth+10>width?-labelWidth-node.radius-7:node.radius+7
    if(label!==lastLabel){lastLabel=label;text.setAttribute('x',label)}
   })
   g.addEventListener('pointerdown',event=>{
    if(event.button!==0||isBusy())return
    motion.stop()
    const inverse=picture.getScreenCTM()?.inverse()
    if(!inverse)return
    const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(inverse)
    gesture={node,inverse,pointer:event.pointerId,startX:event.clientX,startY:event.clientY,offsetX:node.x-point.x,offsetY:node.y-point.y,moved:false}
   })
   g.addEventListener('click',event=>{if(event.detail<2)choose(node)});g.addEventListener('dblclick',()=>{if(!isBusy()&&node.kind==='file')openFile({entry:node.entry,parent:node.parent,kind:'file'})})
   g.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();if(event.repeat)return;if(event.key==='Enter'&&node.kind==='file'){if(!isBusy())openFile({entry:node.entry,parent:node.parent,kind:'file'})}else choose(node)}})
   g.addEventListener('pointerenter',()=>{g.classList.add('is-hovered');picture.classList.add('has-hover');for(const line of linesByNode.get(node.id)??[])line.classList.add('hover-related');if(!selected)info.textContent=node.name+' · '+node.path})
   g.addEventListener('pointerleave',()=>{g.classList.remove('is-hovered');picture.classList.remove('has-hover');for(const line of linesByNode.get(node.id)??[])line.classList.remove('hover-related');info.textContent=baseInfo})
   elements.set(node.id,g);picture.append(g)
  }
  lastPaintedSelection=selected
  paintSelection=()=>{
   const oldId=lastPaintedSelection
   const incident=edgesByNode.get(selected)??[]
   const neighbors=new Set(incident.flatMap(edge=>[edge.source,edge.target]))
   const affected=new Set([selected,oldId,...neighbors])
   for(const edge of edgesByNode.get(oldId)??[]){affected.add(edge.source);affected.add(edge.target)}
   for(const id of affected){
    const element=elements.get(id)
    if(!element)continue
    element.classList.toggle('selected',id===selected)
    element.classList.toggle('neighbor',neighbors.has(id))
    element.setAttribute('aria-pressed',String(id===selected))
   }
   for(const line of linesByNode.get(oldId)??[])line.classList.remove('related')
   for(const line of linesByNode.get(selected)??[])line.classList.add('related')
   picture.classList.toggle('has-selection',selected!==null)
   lastPaintedSelection=selected
   const chosen=byId.get(selected),reasons=[...new Set(incident.map(e=>e.reason))].slice(0,2)
   baseInfo=`읽은 항목 ${layout.total}개 중 ${visible.size}개 표시${canPage?' · '+(page+1)+'/'+Math.ceil(model.matched/graphPageSize)+'쪽':model?.limited?' · 연결 없는 항목을 켜면 다음 쪽을 볼 수 있어요':''}${incomplete?' · 미완료 폴더 '+incomplete+'곳':''}${readStatus?' · '+readStatus:''}`+(chosen?' · '+chosen.name+(reasons.length?' · 연결 이유: '+reasons.join(' / '):' · 일치하는 이름·경로 단서 없음'):strength.value==='compare'?' · 문서 종류별 비교 · Ctrl+휠로 확대·축소':' · 연결이 많을수록 큰 점 · Ctrl+휠로 확대·축소')
   showRelations(chosen,incident,byId,!!busy)
   info.textContent=baseInfo;info.title=baseInfo
  }
  paintSelection();camera();if(changed&&!reading&&layout.nodes.length<=graphPageSize)motion.wake(.72);if(focused)picture.querySelector(`[data-relation-node="${CSS.escape(focused)}"]`)?.focus({preventScroll:true})
 }
 function changePage(delta){page+=delta;zoom=1;panX=panY=0;clearSelection()}
 previous.onclick=()=>changePage(-1);next.onclick=()=>changePage(1)
 more.onclick=async()=>{
  if(reading){reading.abort();readStatus='읽기 중지 중';render();return}
  if(isBusy()||!rootId)return
  const folder=layout.nodes.find(n=>n.id===selected&&n.kind==='directory')
  await discover(folder?.entry.id??rootId,true)
 }
 async function discover(start,all){
  const session=new AbortController();reading=session;readStatus='하위 폴더 읽는 중';render()
  try{
   const pages=await readMore(start,()=>reading===session&&!session.signal.aborted&&!viewport.hidden&&!isBusy(),all)
   if(reading===session&&!session.signal.aborted&&(viewport.hidden||isBusy()))autoRoot=null
   if(reading===session)readStatus=session.signal.aborted?'읽기 중지':pages?'읽은 항목을 갱신했어요.':'추가로 읽을 수 있는 폴더가 없어요.'
  }catch{if(reading===session)readStatus='폴더 읽기 실패'}
  finally{if(reading===session){reading=null;clearTimeout(batchRedraw);batchRedraw=0;requestRender()}}
 }
 strength.onchange=near.onchange=names.onchange=render
 paged.onchange=()=>{page=0;render()}
 singles.onchange=()=>{if(!singles.checked)page=0;render()}
 appearance.onchange=()=>{try{localStorage.setItem('minfolder.graph-appearance',appearance.value)}catch{}render()}
 zoomIn.onclick=()=>{zoom=Math.min(2.5,zoom+.2);camera()};zoomOut.onclick=()=>{zoom=Math.max(.6,zoom-.2);camera()};fit.onclick=()=>{zoom=1;panX=panY=0;camera()}
 picture.addEventListener('wheel',event=>{
  if(isBusy()||!rootId)return
  event.preventDefault()
  if(event.ctrlKey){
   const point=graphPoint(event),next=Math.min(2.5,Math.max(.6,zoom*Math.exp(-event.deltaY*.002)))
   if(!point)return
   panX=point.x-(point.x-panX)*zoom/next;panY=point.y-(point.y-panY)*zoom/next;zoom=next
  }else if(zoom>1){const unit=event.deltaMode===1?16:event.deltaMode===2?layout.height:1;panY+=event.deltaY*unit/zoom;panX+=event.deltaX*unit/zoom}
  camera()
 },{passive:false})
 viewport.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return
  if(settings.open){
   event.preventDefault();settings.open=false;settingsToggle.focus();return
  }
  if(selected&&!isBusy()){event.preventDefault();clearSelection();fit.focus()}
 })
 picture.addEventListener('pointerdown',event=>{if(event.button!==0||event.target.closest('.relation-node')||isBusy())return;pan={x:event.clientX,y:event.clientY,left:panX,top:panY};picture.setPointerCapture(event.pointerId)})
 picture.addEventListener('click',event=>{
  if(!suppressClick)return
  suppressClick=false;event.stopPropagation()
 },true)
 picture.addEventListener('pointermove',event=>{
  if(gesture?.pointer===event.pointerId){
   if(!gesture.moved&&Math.hypot(event.clientX-gesture.startX,event.clientY-gesture.startY)<5)return
   if(!gesture.moved){gesture.moved=true;picture.setPointerCapture(event.pointerId)}
   const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(gesture.inverse)
   motion.drag(gesture.node,Math.max(15,Math.min(layout.width-15,point.x+gesture.offsetX)),Math.max(15,Math.min(layout.height-15,point.y+gesture.offsetY)))
   return
  }
  if(!pan)return;panX=pan.left-(event.clientX-pan.x)/zoom;panY=pan.top-(event.clientY-pan.y)/zoom;camera()})
 for(const event of ['pointerup','pointercancel','lostpointercapture'])picture.addEventListener(event,e=>{
  pan=null
  if(gesture?.pointer!==e.pointerId)return
  const {node,moved}=gesture;gesture=null
  if(moved){
   suppressClick=true
   setTimeout(()=>{suppressClick=false},0)
   if(e.type==='pointerup'&&dropOnFolder){
    const target=document.elementsFromPoint(e.clientX,e.clientY)
     .map(element=>element.closest('[data-folder]')).find(element=>element&&element.dataset.folder!==node.entry.id)
    if(target){motion.stop();void dropOnFolder(node,target.dataset.folder);return}
   }
   if(e.type==='pointerup'&&node.kind==='file'&&document.elementFromPoint(e.clientX,e.clientY)?.closest('#transfer-panel')){
    motion.stop();dropFile?.(node);return
   }
   motion.release(node)
  }else if(layout.nodes.length<=graphPageSize)motion.wake(.25)
 })
 window.addEventListener('pointerup',event=>{if(gesture?.pointer===event.pointerId&&!gesture.moved){gesture=null;if(layout.nodes.length<=graphPageSize)motion.wake(.25)}})
 const observer=new ResizeObserver(requestRender);observer.observe(surface)
 return {render,requestRender,restoreWorkspace:()=>setExpanded(false),reset(){cachedData=null;paintSelection=null;setExpanded(false);clearTimeout(batchRedraw);batchRedraw=0;autoRoot=null;settings.open=false;reading?.abort();reading=null;readStatus='';page=0;motion.stop();cancelAnimationFrame(pendingRender);pendingRender=0;gesture=null;signature='';modelKey='';drawnKey='';selected=null;zoom=1;panX=panY=0;colorIds.clear()}}
}
