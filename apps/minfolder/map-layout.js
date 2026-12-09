// Keep sibling rows compact per level instead of reserving an entire subtree's
// height in every ancestor column. The DOM tree and keyboard controls stay intact.
export function layoutFolderMap(graph){
 const ns='http://www.w3.org/2000/svg',root=graph.querySelector(':scope > .map-node');if(!root)return
 // Several expanded parents in one level can produce overlapping connector
 // buses in a compact layout. Keep the original non-crossing subtree layout then.
 const expanded=new Map()
 function inspect(branch,depth){const children=branch.querySelector(':scope > .map-children');if(!children?.children.length)return;expanded.set(depth,(expanded.get(depth)??0)+1);for(const child of children.children)if(child.classList.contains('map-node'))inspect(child,depth+1)}
 inspect(root,0);if([...expanded.values()].some(n=>n>1))return
 graph.classList.add('compact-map')
 // Measure every card before writing positions; interleaving reads and writes forces layout per folder.
 const heights=new Map([...graph.querySelectorAll('.map-node')].map(branch=>{const card=branch.querySelector(':scope > .map-folder,:scope > .map-file,:scope > button,:scope > p');return [branch,card?Math.max(28,card.offsetHeight):0]}))
 const next=[],edges=[],items=[],gap=16,pad=8,width=root.querySelector(':scope > .map-folder')?.offsetWidth||180
 function walk(branch,depth,parent){
  const card=branch.querySelector(':scope > .map-folder,:scope > .map-file,:scope > button,:scope > p');if(!card)return
  const y=Math.max(next[depth]??pad,parent?.y??pad),height=heights.get(branch),item={card,branch,x:pad+depth*(width+gap),y,height}
  card.style.left=item.x+'px';card.style.top=y+'px';next[depth]=y+height+3;items.push(item);if(parent)edges.push({parent,item})
  const children=branch.querySelector(':scope > .map-children');if(children)for(const child of children.children)if(child.classList.contains('map-node'))walk(child,depth+1,item)
 }
 walk(root,0,null)
 const w=Math.max(...items.map(n=>n.x+width))+pad,h=Math.max(...items.map(n=>n.y+n.height))+pad
 graph.style.width=w+'px';graph.style.height=h+'px'
 const svg=document.createElementNS(ns,'svg');svg.classList.add('map-connectors');svg.setAttribute('width',String(w));svg.setAttribute('height',String(h));svg.setAttribute('aria-hidden','true')
 for(const {parent,item}of edges){const path=document.createElementNS(ns,'path'),x1=parent.x+width,y1=parent.y+Math.min(21,parent.height/2),x2=item.x,y2=item.y+Math.min(21,item.height/2),mid=x1+gap/2;path.setAttribute('d',`M ${x1} ${y1} H ${mid} V ${y2} H ${x2}`);path.setAttribute('fill','none');path.setAttribute('stroke',item.branch.classList.contains('on-route')?'var(--green)':'var(--connector)');path.setAttribute('stroke-width',item.branch.classList.contains('on-route')?'2':'1');svg.append(path)}
 graph.prepend(svg)
}
export function fitFolderMap(viewport,zoom,change){const graph=viewport.querySelector('.map-graph');if(!graph)return;const rect=graph.getBoundingClientRect(),scale=zoom/10,next=Math.max(8,Math.min(12,Math.floor(Math.min(viewport.clientWidth/(rect.width/scale),viewport.clientHeight/(rect.height/scale))*10)));change(next-zoom);viewport.scrollLeft=0;viewport.scrollTop=0}

// Rebuilding a graph must not send the user back to its top-left corner.
export function rememberMapViewport(viewport){
 const left=viewport.scrollLeft,top=viewport.scrollTop,active=document.activeElement,card=active?.closest('.map-folder'),id=card?.dataset.folder,cls=active?.className
 return ()=>{viewport.scrollLeft=left;viewport.scrollTop=top;if(id&&cls){const next=[...viewport.querySelectorAll('.map-folder')].find(n=>n.dataset.folder===id);[...next?.querySelectorAll('button')??[]].find(n=>n.className===cls)?.focus({preventScroll:true})}}
}

export function revealMapFolder(viewport,id){
 const card=[...viewport.querySelectorAll('.map-folder')].find(n=>n.dataset.folder===id);if(!card)return
 const box=card.getBoundingClientRect(),area=viewport.getBoundingClientRect()
 if(box.left<area.left+12)viewport.scrollLeft+=box.left-area.left-12
 else if(box.right>area.left+viewport.clientWidth-12)viewport.scrollLeft+=box.right-area.left-viewport.clientWidth+12
 if(box.top<area.top+12)viewport.scrollTop+=box.top-area.top-12
 else if(box.bottom>area.top+viewport.clientHeight-12)viewport.scrollTop+=box.bottom-area.top-viewport.clientHeight+12
}

// An explicit camera action; routine tree updates continue to preserve the user's zoom.
export function fitSelectedRoute(viewport,zoom,change){
 const cards=[...viewport.querySelectorAll('.map-node.on-route > .map-folder')]
 if(!cards.length)return fitFolderMap(viewport,zoom,change)
 const bounds=()=>{const rects=cards.map(n=>n.getBoundingClientRect());return {left:Math.min(...rects.map(r=>r.left)),right:Math.max(...rects.map(r=>r.right)),top:Math.min(...rects.map(r=>r.top)),bottom:Math.max(...rects.map(r=>r.bottom))}}
 const b=bounds(),scale=zoom/10,next=Math.max(8,Math.min(12,Math.floor(Math.min((viewport.clientWidth-32)/((b.right-b.left)/scale),(viewport.clientHeight-32)/((b.bottom-b.top)/scale))*10)))
 change(next-zoom);const target=bounds(),area=viewport.getBoundingClientRect();viewport.scrollLeft+=(target.left+target.right)/2-area.left-viewport.clientWidth/2;viewport.scrollTop+=(target.top+target.bottom)/2-area.top-viewport.clientHeight/2
}
