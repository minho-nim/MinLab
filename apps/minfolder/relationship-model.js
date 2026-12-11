import {norm} from './core.js'
import {matchesName} from './name-search.js'
const stop=new Set(['자료','업무자료','계약별공사자료','문서','공사','프로젝트','파일','최종','수정','완료','검토','사본','복사본','final','copy','data','files','documents','docs','최종본','수정본','검토본','완료본','확정본','원본','복사','일반문서','문서자료','공통자료','미분류','기타','업무','보고서','회의자료','참고자료','양식','사진','스캔','메모','report','template','temp','tmp','backup'])
const types=[['위험성평가',/위험성평가/],['작업절차서',/작업절차서/],['견적서',/견적/],['계약서',/계약서/],['회의록',/회의록/],['세금계산서',/세금계산서/],['대금지급',/대금지급/],['정산',/정산/],['안전서류',/안전서류/],['작업자료',/작업자료/]]
const stem=name=>name.replace(/\.[a-z0-9]{1,8}$/i,'')
const fileNameKey=name=>name.normalize('NFKC').toLowerCase().trim()
 .replace(/[\s_.-]+/gu,' ').replace(/(?<=[가-힣]) (?=[가-힣])/gu,'')
// Keep dates and unmarked numbers: they can identify a contract or reporting period.
const revisionSuffix=/(?:[\s_.-]+(?:v(?:er)?[\s_.-]*\d+(?:\.\d+)*|rev[\s_.-]*\d+(?:\.\d+)*|최종본?|수정본|검토본|확정본|복사본|사본|final|copy))+$/iu
const naturalTitles=new Intl.Collator('ko',{numeric:true})
function documentTitle(name){
 const original=stem(name).normalize('NFKC').trim()
 const base=original.replace(revisionSuffix,'')
 return {original,base,key:fileNameKey(base)}
}
const tokens=name=>name.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u).map(norm).filter(t=>t.length>=2&&!/^\d+(?:년|월|일|차)?$|^v\d+$/u.test(t)&&!stop.has(t)&&! /^(?:최종|수정|검토|완료|확정|사본|복사)(?:본|파일)?\d*$/u.test(t))
// Recognize specific forms before broad categories such as 내역서 and 평가서.
const comparisonTypes=[
 ['정산내역서',/정산내역서?/],['기성내역서',/기성내역서?/],['산출내역서',/산출내역서?/],
 ['물량내역서',/물량내역서?/],['공사내역서',/공사내역서?/],['변경내역서',/변경내역서?/],
 ['위험성평가서',/위험성평가서?/],['안전평가서',/안전평가서?/],['기술평가서',/기술평가서?/],
 ['신용평가서',/신용평가서?/],['성과평가서',/성과평가서?/],['품질평가서',/품질평가서?/],
 ['평가서',/평가서/],['내역서',/내역서/],['견적서',/견적서/],['작업절차서',/작업절차서/],
]
const broadTypes=new Set(['평가서','내역서','견적서','작업절차서'])
const edgeWeight={folder:1,name:.9,project:.7,type:.16,compare:.16,bridge:.12}
const typeFor=name=>types.find(([,pattern])=>pattern.test(name))?.[0]
const projectSuffix=/(?:케이블공사|설비공사|공사|프로젝트|현장)$/u
const projectContainer=/^(?:계약별공사(?:자료)?|공사별(?:자료)?|프로젝트(?:별|자료)?|현장별(?:자료)?)$/u
function addTo(index,key,item){
 if(!index.has(key))index.set(key,[])
 index.get(key).push(item)
}

// Match names and known project folders in the cache. File contents are never read.
export const graphPageSize=220
export function buildRelationships(data,{limit=graphPageSize,offset=0,minStrength=2,query='',compareTypes=false}={}){
 const {nodes:folders,root}=data
 if(!root)return {nodes:[],edges:[],total:0,matched:0,limited:false}
 const projects=new Map(),terms=new Map()
 for(const folder of folders.values()){
  const full=norm(folder.name),short=full.replace(projectSuffix,'')
  if(folder.id===root.id||short.length<2||!tokens(short).length||typeFor(full)===full)continue
  if(!projectSuffix.test(full)&&!projectContainer.test(norm(folders.get(folder.parent)?.name??'')))continue
  projects.set(folder.id,folder)
  addTo(terms,full,folder)
  if(short!==full&&(/^[가-힣]{2,}$/u.test(short)||short.length>=4))addTo(terms,short,folder)
 }
 const folderProjects=new Map()
 function projectOf(folder){
  if(folderProjects.has(folder.id))return folderProjects.get(folder.id)
  const ancestors=[]
  let current=folder
  while(current&&current.id!==root.id&&!projects.has(current.id)&&!folderProjects.has(current.id)){
   ancestors.push(current.id)
   current=folders.get(current.parent)
  }
  const project=current&&(projects.get(current.id)??folderProjects.get(current.id))
  for(const id of ancestors)folderProjects.set(id,project)
  return project
 }
 function byFileName(name){
  const found=new Set()
  for(const token of new Set([...tokens(stem(name)),norm(stem(name))])){
   const matches=terms.get(token)
   if(matches)for(const folder of matches)found.add(folder)
  }
  return found.size===1?[...found][0]:undefined
 }
 const directories=[],files=[];let total=0,fileCount=0
 for(const folder of folders.values()){
  if(folder.id===root.id)continue
  total++
  if(!query||matchesName(folder.name+' '+folder.path,query)){
   directories.push({id:'d:'+folder.id,kind:'directory',entry:folder,parent:folders.get(folder.parent)??root,name:folder.name,path:folder.path,project:projectOf(folder)})
  }
 }
 directories.sort((a,b)=>Number(projects.has(b.entry.id))-Number(projects.has(a.entry.id)))
 const headCount=Math.min(directories.length,Math.ceil(limit*.3))
 const startFile=Math.max(0,offset-headCount),endFile=Math.max(0,offset+limit-headCount)
 for(const folder of folders.values()){
  const project=projectOf(folder)
  for(const entry of folder.files??[]){
   total++
   if(query&&!matchesName(entry.name+' '+folder.path,query))continue
   const index=fileCount++
   if(index>=startFile&&index<endFile)files.push({id:'f:'+entry.id,kind:'file',entry,parent:folder,name:entry.name,path:entry.path??folder.path+' / '+entry.name,project:project??byFileName(entry.name)})
  }
 }
 const tailOffset=headCount+fileCount
 const candidates=[
  ...directories.slice(offset,Math.min(headCount,offset+limit)),
  ...files,
  ...directories.slice(headCount+Math.max(0,offset-tailOffset),headCount+Math.max(0,offset+limit-tailOffset))
 ]
 const matched=directories.length+fileCount
 const projectGroups=new Map(),titleGroups=new Map(),typeGroups=new Map(),comparisons=new Map()
 for(const node of candidates){
  node.group='단서 없음'
  if((compareTypes||minStrength===2)&&node.kind==='file'&&node.project){
   const name=norm(stem(node.name))
   const projectName=norm(node.project.name)
   const title=name.startsWith(projectName)?name.slice(projectName.length):name
   const type=comparisonTypes.find(([,match])=>match.test(title))?.[0]
   if(type&&(compareTypes||!broadTypes.has(type))){
    if(!comparisons.has(type))comparisons.set(type,new Map())
    addTo(comparisons.get(type),node.project.id,node)
   }
  }
  if(compareTypes)continue
  node.group=node.project?.name??node.group
  if(node.project)addTo(projectGroups,node.project.id,node)
  if(node.kind!=='file')continue
  const type=typeFor(norm(stem(node.name)))
  if(minStrength<=2){
   const title=documentTitle(node.name)
   if(tokens(title.base).length){
    const compact=title.key.replaceAll(' ','')
    const generic=typeFor(compact)===compact||compact==='견적'
    const scope=generic?['folder',node.parent.id]:['project',node.project?.id??null]
    // Bare document types can match explicit variants in the same folder.
    // Exact bare names are handled by the opt-in document-type rule below.
    addTo(titleGroups,JSON.stringify([...scope,title.key]),{node,title,generic})
   }
  }
  if(minStrength<=1&&type)addTo(typeGroups,JSON.stringify([node.parent.id,type]),node)
 }
 const edges=[],degree=new Map(),weights=new Map(),pairs=new Set(),hubs=new Set()
 function link(a,b,strength,reason,kind){
  const key=[a.id,b.id].sort().join('\n')
  if(a===b||pairs.has(key))return
  pairs.add(key);edges.push({source:a.id,target:b.id,strength,reason,kind})
  for(const node of [a,b]){
   degree.set(node.id,(degree.get(node.id)??0)+1)
   weights.set(node.id,(weights.get(node.id)??0)+edgeWeight[kind])
  }
 }
 const depths=new Map([[root.id,0]])
 function folderDepth(folder){
  if(!folder)return 0
  if(!depths.has(folder.id))depths.set(folder.id,folderDepth(folders.get(folder.parent))+1)
  return depths.get(folder.id)
 }
 for(const group of projectGroups.values()){
  const project=group[0].project
  const directories=new Map(group.filter(node=>node.kind==='directory').map(node=>[node.entry.id,node]))
  const hub=directories.get(project.id)
    ?? [...directories.values()].sort((a,b)=>folderDepth(a.entry)-folderDepth(b.entry))[0]
    ?? group[0]
  for(const node of group){
   if(node===hub)continue
   let ancestor=node.parent
   let visibleParent
   while(ancestor&&projectOf(ancestor)?.id===project.id){
    visibleParent=directories.get(ancestor.id)
    if(visibleParent)break
    ancestor=folders.get(ancestor.parent)
   }
   if(visibleParent){
    const location=visibleParent.entry.id===node.parent.id?'상위 폴더':'표시된 상위 폴더'
    link(visibleParent,node,3,`‘${project.name}’ · ${location} ‘${visibleParent.name}’`,'folder')
   }else{
    const reason=projectOf(node.parent)?.id===project.id
      ? `같은 업무 폴더 ‘${project.name}’`
      : `파일명의 공사·프로젝트명 ‘${project.name}’ 일치`
    link(hub,node,3,reason,'project')
   }
  }
  hub.projectCenter=true
  if(group.length>=4&&hub.entry===project)hubs.add(hub.id)
 }
 // Supplemental matches form a single chain.
 for(const group of titleGroups.values()){
  if(group.length<2)continue
  if(group[0].generic&&!group.some(({title})=>title.base!==title.original))continue
  group.sort((a,b)=>naturalTitles.compare(a.title.original,b.title.original))
  const label=group[0].title.base
  for(const [i,{node,title}] of group.entries()){
   if(!node.project)node.group=label
   if(!i)continue
   const prior=group[i-1]
   const sameName=fileNameKey(prior.title.original)===fileNameKey(title.original)
   const reason=sameName?`같은 파일명 ‘${label}’`:`같은 문서명 ‘${label}’ · 버전·상태 표기만 다름`
   link(prior.node,node,2,reason,'name')
  }
 }
 for(const group of typeGroups.values()){
  if(group.length<2)continue
  const label=typeFor(norm(stem(group[0].name)))
  for(const [i,node] of group.entries()){
   if(!node.project&&node.group==='단서 없음')node.group=label
   if(i)link(group[i-1],node,1,'같은 폴더의 문서 종류 ‘'+label+'’','type')
  }
 }
 // The overview keeps at most two cross-project links per project, and
 // only one between any pair. The comparison view exposes the rest.
 const bridgeCounts=new Map(),bridgedProjects=new Set()
 for(const [type,projects] of comparisons){
  if(compareTypes)break
  const files=[...projects.values()].map(bucket=>bucket[0])
  for(const [i,a] of files.entries()){
   if((bridgeCounts.get(a.project.id)??0)>=2)continue
   const b=files.slice(i+1).find(node=>(bridgeCounts.get(node.project.id)??0)<2
      &&!bridgedProjects.has(JSON.stringify([a.project.id,node.project.id].sort())))
   if(!b)continue
   bridgedProjects.add(JSON.stringify([a.project.id,b.project.id].sort()))
   for(const node of [a,b])bridgeCounts.set(node.project.id,(bridgeCounts.get(node.project.id)??0)+1)
   link(a,b,1,`다른 공사의 같은 문서 종류 ‘${type}’ · ${a.project.name} ↔ ${b.project.name}`,'bridge')
  }
 }
 // Compare one item per project at a time. If one project has more
 // documents, connect the remaining files to one reference in another project.
 for(const [type,projects] of comparisons){
  if(!compareTypes)break
  if(projects.size<2)continue
  const buckets=[...projects.values()]
  const rounds=Math.max(...buckets.map(files=>files.length))
  for(let index=0;index<rounds;index++){
   const peers=buckets.map(files=>files[index]).filter(Boolean)
   if(peers.length===1){
    const other=buckets.find(files=>files[0].project.id!==peers[0].project.id)
    peers.unshift(other[0])
   }
   for(const [i,node] of peers.entries()){
    node.group=type
    if(i){
     const prior=peers[i-1]
     link(prior,node,1,`다른 공사의 같은 문서 종류 ‘${type}’ · ${prior.project.name} ↔ ${node.project.name}`,'compare')
    }
   }
  }
 }
 for(const node of candidates){
  node.groupKey=compareTypes?node.group:node.project?.id??node.group
  node.degree=degree.get(node.id)??0
  node.connectionWeight=weights.get(node.id)??0
  node.hub=hubs.has(node.id)
 }
 return {nodes:candidates,edges,total,matched,limited:matched>limit}
}
// Static circle packing in viewport pixels keeps communities round at every aspect ratio.
// No perpetual physics/render loop runs while the application is idle.
export function layoutRelationships(model,{width=1000,height=460}={}){
 width=Math.max(240,width);height=Math.max(100,height)
 const nodes=model.nodes.map(n=>({...n})),groups=new Map(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
 for(const node of nodes){
  const base=node.kind==='directory'?2.5:1.55
  node.radius=Math.min(11,base+1.65*(Math.sqrt(1+node.connectionWeight)-1))
  if(!node.degree)continue
  if(!groups.has(node.groupKey))groups.set(node.groupKey,{name:node.group,members:[]})
  groups.get(node.groupKey).members.push(node)
 }
 const children=new Map()
 for(const edge of model.edges)if(edge.kind==='folder'||edge.kind==='project')addTo(children,edge.source,edge.target)
 const communities=[...groups.values()].sort((a,b)=>b.members.length-a.members.length)
 for(const [i,g]of communities.entries()){
  g.radius=Math.min(height*.4,width*.2,Math.max(28,14+Math.sqrt(g.members.length)*10))
  g.x=width/2+(i?Math.cos(i*2.39996)*width*.29:0);g.y=height/2+(i?Math.sin(i*2.39996)*height*.23:0)
  g.hub=[...g.members].sort((a,b)=>Number(!!b.projectCenter)-Number(!!a.projectCenter)||b.degree-a.degree)[0]
 }
 for(let iteration=0;iteration<(communities.length>100?0:36);iteration++){
  for(let i=0;i<communities.length;i++)for(let j=i+1;j<communities.length;j++){
   const a=communities[i],b=communities[j],dx=b.x-a.x||.1,dy=b.y-a.y||.1,d=Math.hypot(dx,dy),gap=a.radius+b.radius+24
   if(d<gap){const f=(gap-d)/d*.3;a.x-=dx*f;a.y-=dy*f;b.x+=dx*f;b.y+=dy*f}
  }
  for(const g of communities){g.x=clamp(g.x,g.radius+20,width-g.radius-20);g.y=clamp(g.y,g.radius+20,height-g.radius-20)}
 }
 for(const g of communities){
  g.hub.x=g.x;g.hub.y=g.y
  const leaves=g.members.filter(n=>n!==g.hub)
  const branches=(children.get(g.hub.id)??[]).map(id=>{
   const queue=[id],members=[]
   for(const item of queue){members.push(item);queue.push(...(children.get(item)??[]))}
   return members
  })
  if(branches.some(branch=>branch.length>1)){
   const byId=new Map(leaves.map(node=>[node.id,node]))
   let offset=.4
   for(const [branchIndex,branch] of branches.entries()){
    const span=2*Math.PI*branch.length/leaves.length
    for(const [i,id] of branch.entries()){
     const node=byId.get(id)
     const angle=offset+span*(branch.length===1||i===0?.5:(i-1+.5)/(branch.length-1))
     const ring=g.radius*(branch.length===1?.30+.65*Math.sqrt(((branchIndex+1)*.618034)%1):i===0?.38:.7+((i*.618)%1)*.26)
     node.x=g.x+Math.cos(angle)*ring;node.y=g.y+Math.sin(angle)*ring
    }
    offset+=span
   }
  }else{
   for(const [i,n]of leaves.entries()){const angle=i*2.39996+.4,ring=g.radius*(.35+.65*Math.sqrt((i+.5)/leaves.length));n.x=g.x+Math.cos(angle)*ring;n.y=g.y+Math.sin(angle)*ring}
  }
 }
 // Relax the seeded branches along actual links, with a small local collision grid.
 // This is a bounded layout pass; it schedules no background animation.
 const connected=nodes.filter(n=>n.degree)
 const byId=new Map(connected.map(n=>[n.id,n]))
 const springs=model.edges.map(edge=>[byId.get(edge.source),byId.get(edge.target)])
 for(const n of connected){n.x??=width/2;n.y??=height/2}
 for(let iteration=0;iteration<8;iteration++){
  for(const [a,b] of springs){
   const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1
   const rest=14+4*Math.sqrt(Math.max(a.degree,b.degree))
   const f=(d-rest)/d*.07
   a.x+=dx*f/(1+a.degree*.15);a.y+=dy*f/(1+a.degree*.15)
   b.x-=dx*f/(1+b.degree*.15);b.y-=dy*f/(1+b.degree*.15)
  }
  const cells=new Map()
  for(const n of connected){
   const cx=Math.floor(n.x/12),cy=Math.floor(n.y/12)
   for(let i=cx-1;i<=cx+1;i++)for(let j=cy-1;j<=cy+1;j++){
    for(const other of cells.get(i+','+j)??[]){
     const dx=n.x-other.x||.1,dy=n.y-other.y||.1,d=Math.hypot(dx,dy)
     const gap=n.radius+other.radius+4
     if(d<gap){const f=.25*(gap-d)/d;n.x+=dx*f;n.y+=dy*f;other.x-=dx*f;other.y-=dy*f}
    }
   }
   addTo(cells,cx+','+cy,n)
  }
 }
 const orphans=nodes.filter(n=>!n.degree)
 for(const [i,n] of orphans.entries()){
  const angle=i*2.399963,inner=connected.length ? .68 : 0
  const r=Math.sqrt(inner*inner+(1-inner*inner)*(i+.5)/orphans.length)
  n.x=width/2+Math.cos(angle)*r*(width/2-20)
  n.y=height/2+Math.sin(angle)*r*(height/2-20)
 }
 for(const n of nodes){n.x=clamp(n.x,20,width-20);n.y=clamp(n.y,20,height-20)}
 return {nodes,edges:model.edges,total:model.total,limited:model.limited,width,height,communities:communities.map(g=>({name:g.name,x:g.x,y:g.y,radius:g.radius,count:g.members.length,hub:g.hub.id}))}
}
