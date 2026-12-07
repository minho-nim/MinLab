import {buildRelationships,layoutRelationships} from './relationship-model.js'
import {matchesName} from './name-search.js'
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n}
const svg=(tag,attrs={})=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,value]of Object.entries(attrs))n.setAttribute(key,String(value));return n}
const colors={dark:['#8d80ea','#61bdce','#7188ef','#dc7e91','#d8a45f','#66bda1'],light:['#7358ad','#287e91','#5069be','#b35b73','#a87431','#35866f']}
export function createRelationshipView({viewport,getData,query,selectFile,openFile,selectFolder}){
 viewport.className='relationship-view';viewport.setAttribute('aria-label','파일·폴더 관계 그래프')
 const tools=el('div');tools.className='relationship-tools';const criteria=el('span','파일명 + 폴더 경로'),label=el('label','연결 기준 '),strength=el('select');strength.setAttribute('aria-label','관계 연결 기준')
 for(const [value,name]of [[2,'이름·경로 일치'],[3,'프로젝트 일치만'],[1,'문서 종류도 포함']]){const o=el('option',name);o.value=value;strength.append(o)}label.append(strength)
 const nearLabel=el('label'),near=el('input');near.type='checkbox';near.setAttribute('aria-label','선택 주변만 보기');nearLabel.append(near,document.createTextNode(' 선택 주변만'))
 const namesLabel=el('label'),names=el('input');names.type='checkbox';names.setAttribute('aria-label','주요 이름표 보기');namesLabel.append(names,document.createTextNode(' 이름표'))
 const appearance=el('select');appearance.setAttribute('aria-label','그래프 배경');for(const [value,text]of [['dark','어둡게'],['light','밝게']]){const o=el('option',text);o.value=value;appearance.append(o)}
 try{appearance.value=localStorage.getItem('minfolder.graph-appearance')==='light'?'light':'dark'}catch{}
 const zoomOut=el('button','−'),zoomIn=el('button','+'),fit=el('button','전체 보기');zoomOut.type=zoomIn.type=fit.type='button';zoomOut.setAttribute('aria-label','관계 그래프 축소');zoomIn.setAttribute('aria-label','관계 그래프 확대');tools.append(criteria,label,nearLabel,namesLabel,appearance,zoomOut,zoomIn,fit)
 const surface=el('div');surface.className='relationship-surface';const picture=svg('svg',{viewBox:'0 0 1000 460',role:'group','aria-label':'이름·경로가 관련된 자료'});surface.append(picture)
 const info=el('p','읽은 항목만 표시 · 파일 본문은 읽지 않아요.');info.className='relationship-info';info.setAttribute('role','status');viewport.append(tools,surface,info)
 let signature='',layoutOptions='',layout={nodes:[],edges:[],communities:[],width:1000,height:460},selected=null,zoom=1,panX=0,panY=0,pan=null,baseInfo='',rootId=null
 const colorIds=new Map()
 function nodeColor(node){if(!node.degree)return appearance.value==='dark'?'#8993a4':'#687486';if(!colorIds.has(node.group))colorIds.set(node.group,colorIds.size%colors.dark.length);return colors[appearance.value][colorIds.get(node.group)]}
 function camera(){picture.setAttribute('viewBox',`${panX} ${panY} ${layout.width/zoom} ${layout.height/zoom}`);zoomIn.disabled=getData().busy||zoom>=2.5;zoomOut.disabled=getData().busy||zoom<=.6}
 function render(){
  const data=getData(),q=query().trim(),width=Math.max(240,picture.clientWidth||surface.clientWidth||1000),height=Math.max(100,surface.clientHeight||460)
  if(rootId!==data.root?.id){rootId=data.root?.id;colorIds.clear()}
  viewport.dataset.appearance=appearance.value;picture.classList.toggle('show-names',names.checked);picture.classList.remove('has-hover')
  const options=JSON.stringify([data.root?.id,strength.value,q,width,height]),key=JSON.stringify([options,[...data.nodes.values()].map(n=>[n.id,n.name,n.parent,n.files.map(f=>[f.id,f.name])])])
  if(signature!==key){
   const prior=selected&&options===layoutOptions?new Map(layout.nodes.map(n=>[n.id,n])):new Map();signature=key;layoutOptions=options
   layout=layoutRelationships(buildRelationships(data,{minStrength:Number(strength.value),query:q}),{width,height})
   for(const node of layout.nodes){const old=prior.get(node.id);if(old){node.x=old.x;node.y=old.y}}
   for(const node of layout.nodes)if(!prior.has(node.id))for(let attempt=0;attempt<4;attempt++)for(const old of prior.values()){const dx=node.x-old.x||.5,dy=node.y-old.y||.5,d=Math.hypot(dx,dy),minimum=(node.radius??4)+(old.radius??4)+12;if(d<minimum){node.x=Math.max(20,Math.min(width-20,node.x+dx/d*(minimum-d)));node.y=Math.max(20,Math.min(height-20,node.y+dy/d*(minimum-d)))}}
   if(!layout.nodes.some(n=>n.id===selected))selected=null
  }
  picture.classList.toggle('has-selection',selected!==null)
  const focused=document.activeElement?.getAttribute('data-relation-node');picture.replaceChildren();picture.setAttribute('aria-busy',String(!!data.busy));strength.disabled=near.disabled=names.disabled=appearance.disabled=fit.disabled=!!data.busy
  const incident=layout.edges.filter(e=>e.source===selected||e.target===selected),neighbors=new Set(incident.flatMap(e=>[e.source,e.target])),byId=new Map(layout.nodes.map(n=>[n.id,n]))
  const visible=new Set(layout.nodes.filter(n=>(!q||matchesName(n.name+' '+n.path,q))&&(!near.checked||!selected||neighbors.has(n.id)||n.id===selected)).map(n=>n.id))
  if(!data.root||!visible.size){const message=svg('text',{x:24,y:42,class:'relationship-empty'});message.textContent=!data.root?'폴더를 연결하면 읽은 자료의 관계가 나타나요.':data.root.error?'폴더를 읽지 못했어요. 선택 폴더 새로고침으로 다시 시도해 주세요.':'표시할 자료가 없어요. 검색어나 연결 기준을 확인하세요.';picture.append(message)}
  const lines=[]
  for(const edge of layout.edges){
   if(!visible.has(edge.source)||!visible.has(edge.target))continue
   const a=byId.get(edge.source),b=byId.get(edge.target),line=svg('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:'relation-edge'+(edge.source===selected||edge.target===selected?' related':''),'vector-effect':'non-scaling-stroke'})
   line.style.setProperty('--edge-color',nodeColor(a));line.dataset.reason=edge.reason;line.dataset.source=edge.source;line.dataset.target=edge.target;const title=svg('title');title.textContent=edge.reason;line.append(title)
   line.addEventListener('click',()=>{info.textContent='연결 이유: '+edge.reason});line.addEventListener('pointerenter',()=>{info.textContent='연결 이유: '+edge.reason});line.addEventListener('pointerleave',()=>{info.textContent=baseInfo});picture.append(line);lines.push(line)
  }
  for(const group of layout.communities.filter(g=>g.count>=3).slice(0,6)){
   const hub=byId.get(group.hub);if(!hub||!visible.has(hub.id))continue
   const y=group.y+group.radius+18<height-10?group.y+group.radius+18:Math.max(18,group.y-group.radius-12)
   const title=svg('text',{x:group.x,y,'text-anchor':'middle',class:'relation-group'});title.textContent=group.name.length>18?group.name.slice(0,17)+'…':group.name;picture.append(title)
  }
  let labels=0
  for(const node of [...layout.nodes].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected))){
   if(!visible.has(node.id))continue
   const g=svg('g',{transform:`translate(${node.x},${node.y})`,class:'relation-node '+node.kind+(node.hub?' hub':'')+(node.id===selected?' selected':'')+(neighbors.has(node.id)?' neighbor':''),tabindex:data.busy?-1:0,role:'button','aria-label':node.name,'aria-pressed':String(node.id===selected),'data-relation-node':node.id})
   g.style.setProperty('--node-color',nodeColor(node));const title=svg('title');title.textContent=node.name+'\n'+node.path
   g.append(title,svg('circle',{r:Math.max(6,node.radius+2),class:'relation-hit'}),svg('circle',{r:node.radius,class:'relation-dot','vector-effect':'non-scaling-stroke'}),svg('circle',{r:node.radius+4,class:'relation-selection','vector-effect':'non-scaling-stroke'}))
   let textName=node.name;if(node.kind==='file'&&textName.startsWith(node.group))textName=textName.slice(node.group.length).replace(/^[_ .-]+/,'')||node.name;if(textName.length>28)textName=textName.slice(0,27)+'…'
   const labelWidth=[...textName].reduce((sum,c)=>sum+(/[가-힣]/.test(c)?12:6),0),left=node.x+node.radius+labelWidth+10>width?-labelWidth-node.radius-7:node.radius+7
   const text=svg('text',{x:left,y:4,class:labels++<16?'name-candidate':''});text.textContent=textName;g.append(text)
   const choose=()=>{if(getData().busy)return;selected=node.id;if(node.kind==='file')selectFile({entry:node.entry,parent:node.parent,kind:'file'});else selectFolder(node.entry.id);render()}
   g.addEventListener('click',event=>{if(event.detail<2)choose()});g.addEventListener('dblclick',()=>{if(!getData().busy&&node.kind==='file')openFile({entry:node.entry,parent:node.parent,kind:'file'})})
   g.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();if(event.repeat)return;if(event.key==='Enter'&&node.kind==='file'){if(!getData().busy)openFile({entry:node.entry,parent:node.parent,kind:'file'})}else choose()}})
   g.addEventListener('pointerenter',()=>{g.classList.add('is-hovered');picture.classList.add('has-hover');for(const line of lines)line.classList.toggle('hover-related',line.dataset.source===node.id||line.dataset.target===node.id);if(!selected)info.textContent=node.name+' · '+node.path})
   g.addEventListener('pointerleave',()=>{g.classList.remove('is-hovered');picture.classList.remove('has-hover');for(const line of lines)line.classList.remove('hover-related');info.textContent=baseInfo})
   picture.append(g)
  }
  const chosen=byId.get(selected),reasons=[...new Set(incident.map(e=>e.reason))].slice(0,2)
  baseInfo=`읽은 항목 ${layout.total}개 중 ${visible.size}개 표시${layout.limited?' · 최대 220개':''}`+(chosen?' · '+chosen.name+(reasons.length?' · 연결 이유: '+reasons.join(' / '):' · 일치하는 이름·경로 단서 없음'):' · 큰 점은 연결이 많은 허브 · 색은 관련 자료 묶음 · 이름은 올리면 표시')
  info.textContent=baseInfo;info.title=baseInfo;camera();if(focused)picture.querySelector(`[data-relation-node="${CSS.escape(focused)}"]`)?.focus({preventScroll:true})
 }
 strength.onchange=near.onchange=names.onchange=render
 appearance.onchange=()=>{try{localStorage.setItem('minfolder.graph-appearance',appearance.value)}catch{}render()}
 zoomIn.onclick=()=>{zoom=Math.min(2.5,zoom+.2);camera()};zoomOut.onclick=()=>{zoom=Math.max(.6,zoom-.2);camera()};fit.onclick=()=>{zoom=1;panX=panY=0;signature='';layoutOptions='';render()}
 picture.addEventListener('wheel',event=>{if(event.ctrlKey||getData().busy||!getData().root)return;event.preventDefault();panY+=event.deltaY/zoom;panX+=event.deltaX/zoom;camera()},{passive:false})
 picture.addEventListener('pointerdown',event=>{if(event.button!==0||event.target.closest('.relation-node')||getData().busy)return;pan={x:event.clientX,y:event.clientY,left:panX,top:panY};picture.setPointerCapture(event.pointerId)})
 picture.addEventListener('pointermove',event=>{if(!pan)return;panX=pan.left-(event.clientX-pan.x)/zoom;panY=pan.top-(event.clientY-pan.y)/zoom;camera()})
 for(const event of ['pointerup','pointercancel','lostpointercapture'])picture.addEventListener(event,()=>pan=null)
 const observer=new ResizeObserver(()=>{if(!viewport.hidden)render()});observer.observe(surface)
 return {render,reset(){signature='';selected=null;zoom=1;panX=panY=0;colorIds.clear()}}
}
