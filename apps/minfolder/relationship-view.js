import {buildRelationships,layoutRelationships} from './relationship-model.js'
import {matchesName} from './name-search.js'
const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n},svg=(tag,attrs={})=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [key,value]of Object.entries(attrs))n.setAttribute(key,String(value));return n}
export function createRelationshipView({viewport,getData,query,selectFile,openFile,selectFolder}){
 viewport.className='relationship-view';viewport.setAttribute('aria-label','파일·폴더 관계 그래프')
 const tools=el('div');tools.className='relationship-tools';const criteria=el('span','파일명 + 폴더 경로'),label=el('label','연결 기준 '),strength=el('select');strength.setAttribute('aria-label','관계 연결 기준');for(const [value,name]of [[2,'이름·경로 일치'],[3,'프로젝트 일치만'],[1,'문서 종류도 포함']]){const o=el('option',name);o.value=value;strength.append(o)}label.append(strength)
 const nearLabel=el('label'),near=el('input');near.type='checkbox';near.setAttribute('aria-label','선택 주변만 보기');nearLabel.append(near,document.createTextNode(' 선택 주변만'))
 const zoomOut=el('button','−'),zoomIn=el('button','+'),fit=el('button','전체 보기');zoomOut.type=zoomIn.type=fit.type='button';zoomOut.setAttribute('aria-label','관계 그래프 축소');zoomIn.setAttribute('aria-label','관계 그래프 확대');tools.append(criteria,label,nearLabel,zoomOut,zoomIn,fit)
 const surface=el('div');surface.className='relationship-surface';const picture=svg('svg',{viewBox:'0 0 1000 460',role:'group','aria-label':'이름·경로가 관련된 자료'});surface.append(picture)
 const info=el('p','읽은 항목만 표시 · 파일 본문은 읽지 않아요.');info.className='relationship-info';info.setAttribute('role','status');viewport.append(tools,surface,info)
 let graphHeight=460
 let layoutOptions=''
 let signature='',layout={nodes:[],edges:[]},selected=null,zoom=1,panX=0,panY=0,pan=null
 function camera(){const textScale=1000/Math.max(1,picture.clientWidth);picture.style.setProperty('--graph-label-size',12*textScale+'px');picture.style.setProperty('--graph-group-size',13*textScale+'px');picture.style.setProperty('--graph-text-outline',2*textScale+'px');picture.style.setProperty('--graph-group-outline',2.5*textScale+'px');graphHeight=picture.clientWidth?Math.max(100,1000*surface.clientHeight/picture.clientWidth):460;picture.setAttribute('viewBox',`${panX} ${panY} ${1000/zoom} ${graphHeight/zoom}`);zoomIn.disabled=getData().busy||zoom>=2.5;zoomOut.disabled=getData().busy||zoom<=.6}
 function render(){
  const data=getData(),q=query().trim(),key=JSON.stringify([data.root?.id,[...data.nodes.values()].map(n=>[n.id,n.name,n.parent,n.files.map(f=>[f.id,f.name])]),strength.value,q])
  if(signature!==key){const options=JSON.stringify([data.root?.id,strength.value,q]),prior=selected&&options===layoutOptions?new Map(layout.nodes.map(n=>[n.id,n])):new Map();signature=key;layoutOptions=options;layout=layoutRelationships(buildRelationships(data,{minStrength:Number(strength.value),query:q}));for(const node of layout.nodes){const old=prior.get(node.id);if(old){node.x=old.x;node.y=old.y}}if(!layout.nodes.some(n=>n.id===selected))selected=null}
  camera();const y=value=>value*graphHeight/460
  const focused=document.activeElement?.getAttribute('data-relation-node');picture.replaceChildren();picture.setAttribute('aria-busy',String(!!data.busy));strength.disabled=near.disabled=fit.disabled=!!data.busy
  const incident=layout.edges.filter(e=>e.source===selected||e.target===selected),neighbors=new Set(incident.flatMap(e=>[e.source,e.target])),byId=new Map(layout.nodes.map(n=>[n.id,n]))
  const visible=new Set(layout.nodes.filter(n=>(!q||matchesName(n.name+' '+n.path,q))&&(!near.checked||!selected||neighbors.has(n.id)||n.id===selected)).map(n=>n.id))
  if(!data.root||!visible.size){const message=svg('text',{x:30,y:50,class:'relationship-empty'});message.textContent=!data.root?'폴더를 연결하면 읽은 자료의 관계가 나타나요.':data.root.error?'폴더를 읽지 못했어요. 선택 폴더 새로고침으로 다시 시도해 주세요.':'표시할 자료가 없어요. 검색어나 연결 기준을 확인하세요.';picture.append(message)}
  for(const edge of layout.edges){if(!visible.has(edge.source)||!visible.has(edge.target))continue;const a=byId.get(edge.source),b=byId.get(edge.target),line=svg('line',{x1:a.x,y1:y(a.y),x2:b.x,y2:y(b.y),class:'relation-edge'+(edge.source===selected||edge.target===selected?' related':'')});line.dataset.reason=edge.reason;const title=svg('title');title.textContent=edge.reason;line.append(title);line.addEventListener('click',()=>{info.textContent='연결 이유: '+edge.reason});picture.append(line)}
  const groups=new Map();for(const node of layout.nodes)if(visible.has(node.id)){if(!groups.has(node.group))groups.set(node.group,[]);groups.get(node.group).push(node)}
  for(const [name,members]of [...groups].sort((a,b)=>b[1].length-a[1].length).slice(0,4)){if(members.length<2||name==='단서 없음')continue;const title=svg('text',{x:Math.max(70,Math.min(930,members.reduce((s,n)=>s+n.x,0)/members.length)),'text-anchor':'middle',y:Math.max(17,y(Math.min(...members.map(n=>n.y)))-16),class:'relation-group'});title.textContent=name.length>18?name.slice(0,18)+'…':name;picture.append(title)}
  const labelBoxes=[],labelCounts=new Map()
  for(const node of [...layout.nodes].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected))){if(!visible.has(node.id))continue;const g=svg('g',{transform:`translate(${node.x},${y(node.y)})`,class:'relation-node '+node.kind+(node.id===selected?' selected':''),tabindex:data.busy?-1:0,role:'button','aria-label':node.name,'aria-pressed':String(node.id===selected),'data-relation-node':node.id});const title=svg('title');title.textContent=node.name+'\n'+node.path;g.append(title,svg('circle',{r:11,class:'relation-hit'}),svg('circle',{r:node.id===selected?7:node.kind==='directory'?5:3.5}));
   let label=node.name
   if(node.kind==='file'&&label.startsWith(node.group))label=label.slice(node.group.length).replace(/^[_ .-]+/,'')||node.name
   if(label.length>20)label=label.slice(0,19)+'…'
   const font=12*1000/Math.max(1,picture.clientWidth),width=[...label].reduce((sum,c)=>sum+(/[가-힣]/.test(c)?font:font*.55),0),left=node.x+width+12>990?-width-8:10,box={x:node.x+left,y:y(node.y)-font,width,height:font*1.5}
   const overlaps=labelBoxes.some(b=>box.x<b.x+b.width+5&&box.x+box.width+5>b.x&&box.y<b.y+b.height+4&&box.y+box.height+4>b.y)
   if((node.id===selected||neighbors.has(node.id)||(labelCounts.get(node.group)??0)<3)&&(!overlaps||node.id===selected)&&!(node.kind==='directory'&&node.name===node.group&&node.id!==selected)){const text=svg('text',{x:left,y:font*.35});text.textContent=label;g.append(text);labelBoxes.push(box);labelCounts.set(node.group,(labelCounts.get(node.group)??0)+1)}
   const choose=()=>{if(data.busy)return;selected=node.id;if(node.kind==='file')selectFile({entry:node.entry,parent:node.parent,kind:'file'});else selectFolder(node.entry.id);render()}
   g.addEventListener('click',event=>{if(event.detail<2)choose()});g.addEventListener('dblclick',()=>{if(!getData().busy&&node.kind==='file')openFile({entry:node.entry,parent:node.parent,kind:'file'})});g.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();if(event.repeat)return;if(event.key==='Enter'&&node.kind==='file'){if(!getData().busy)openFile({entry:node.entry,parent:node.parent,kind:'file'})}else choose()}});picture.append(g)
  }
  const chosen=byId.get(selected),reasons=[...new Set(incident.map(e=>e.reason))].slice(0,2)
  info.textContent=`읽은 항목 ${layout.total}개 중 ${visible.size}개 표시${layout.limited?' · 최대 220개, 탐색기로 범위를 확인하세요.':''}`+(chosen?' · '+chosen.name+(reasons.length?' · 연결 이유: '+reasons.join(' / '):' · 일치하는 이름·경로 단서 없음'):' · ● 파일 / ○ 폴더 · 실제 저장 위치는 그대로')
  info.title=info.textContent;camera();if(focused)picture.querySelector(`[data-relation-node="${CSS.escape(focused)}"]`)?.focus({preventScroll:true})
 }
 strength.onchange=render;near.onchange=render
 zoomIn.onclick=()=>{zoom=Math.min(2.5,zoom+.2);camera()};zoomOut.onclick=()=>{zoom=Math.max(.6,zoom-.2);camera()};fit.onclick=()=>{zoom=1;panX=panY=0;signature='';layoutOptions='';render()}
 picture.addEventListener('wheel',event=>{if(event.ctrlKey||getData().busy||!getData().root)return;event.preventDefault();const unit=1000/Math.max(1,surface.clientWidth)/zoom;panY+=event.deltaY*unit;panX+=event.deltaX*unit;camera()},{passive:false})
 picture.addEventListener('pointerdown',event=>{if(event.button!==0||event.target.closest('.relation-node')||getData().busy)return;pan={x:event.clientX,y:event.clientY,left:panX,top:panY};picture.setPointerCapture(event.pointerId)})
 picture.addEventListener('pointermove',event=>{if(!pan)return;const rect=picture.getBoundingClientRect();panX=pan.left-(event.clientX-pan.x)*1000/zoom/rect.width;panY=pan.top-(event.clientY-pan.y)*graphHeight/zoom/rect.height;camera()})
 for(const event of ['pointerup','pointercancel','lostpointercapture'])picture.addEventListener(event,()=>pan=null)
 const observer=new ResizeObserver(()=>{if(!viewport.hidden)render()});observer.observe(surface)
 return {render,reset(){signature='';selected=null;zoom=1;panX=panY=0}}
}
