import {norm} from './core.js'
import {matchesName} from './name-search.js'
const stop=new Set(['자료','업무자료','계약별공사자료','문서','공사','프로젝트','파일','최종','수정','완료','검토','사본','복사본','final','copy','data','files','documents','docs','최종본','수정본','검토본','완료본','확정본','원본','복사','일반문서','문서자료','공통자료','미분류','기타','temp','tmp','backup'])
const types=[['위험성평가',/위험성평가/],['작업절차서',/작업절차서/],['견적서',/견적/],['계약서',/계약서/],['회의록',/회의록/],['세금계산서',/세금계산서/],['대금지급',/대금지급/],['정산',/정산/],['안전서류',/안전서류/],['작업자료',/작업자료/]]
const tokens=name=>name.replace(/\.[a-z0-9]{1,8}$/i,'').normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u).map(norm).filter(t=>t.length>=2&&!/^\d+(?:년|월|일|차)?$/.test(t)&&!/^v\d+$/.test(t)&&!stop.has(t)&&! /^(?:최종|수정|검토|완료|확정|사본|복사)(?:본|파일)?\d*$/.test(t))
// No filesystem access or file contents. The graph explains literal name/path matches.
export function buildRelationships(data,{limit=220,minStrength=2,query=''}={}){
 const {nodes:folders,root}=data;if(!root)return {nodes:[],edges:[],total:0,limited:false}
 const pathOf=node=>{const parts=[];const seen=new Set();for(let n=node;n&&n.id!==root.id&&!seen.has(n.id);n=folders.get(n.parent)){seen.add(n.id);parts.unshift(n.name)}return parts}
 const projects=[]
 for(const n of folders.values())if(n.id!==root.id&&!stop.has(norm(n.name))){const parent=folders.get(n.parent);if(/(?:공사|프로젝트|현장|팀)$/u.test(n.name)||parent&&/계약별|프로젝트|공사별|현장별/i.test(parent.name))projects.push(n.name)}
 const projectTerms=[...new Set(projects)].map(label=>{const full=norm(label);return {label,full,short:full.replace(/(?:케이블공사|설비공사|공사|프로젝트|팀)$/u,'')}})
 const directories=[],files=[];let total=0,matched=0
 for(const folder of folders.values()){
  const path=pathOf(folder)
  if(folder.id!==root.id){total++;if(matchesName(folder.name+' '+folder.path,query)){matched++;if(directories.length<limit)directories.push({id:'d:'+folder.id,kind:'directory',entry:folder,parent:folders.get(folder.parent)??root,name:folder.name,path:folder.path,parts:path})}}
  for(const entry of folder.files??[]){total++;if(matchesName(entry.name+' '+folder.path,query)){matched++;if(files.length<limit)files.push({id:'f:'+entry.id,kind:'file',entry,parent:folder,name:entry.name,path:entry.path??folder.path+' / '+entry.name,parts:path})}}
 }
 const projectNames=new Set(projectTerms.map(p=>p.full))
 directories.sort((a,b)=>Number(projectNames.has(norm(b.name)))-Number(projectNames.has(norm(a.name)))||a.parts.length-b.parts.length)
 const budget=files.length?Math.min(directories.length,Math.ceil(limit*.3)):limit
 const candidates=[...directories.slice(0,budget),...files.slice(0,limit-budget)];if(candidates.length<limit)candidates.push(...directories.slice(budget,budget+limit-candidates.length))
 const index=new Map()
 for(const node of candidates){
  const own=norm(node.name.replace(/\.[a-z0-9]+$/i,'')),context=node.parts.map(norm),topics=new Map()
  for(const {label:project,full,short} of projectTerms){if(full.length>=2&&(own.includes(full)||short.length>=2&&own.includes(short)||context.includes(full)))topics.set('project:'+full,{strength:3,reason:'공사·프로젝트명 ‘'+project+'’ 일치',label:project})}
  for(const word of tokens(node.name))if(!types.some(([label])=>norm(label)===word))topics.set('name:'+word,{strength:2,reason:'이름 키워드 ‘'+word+'’ 일치',label:word})
  for(const part of node.parts)for(const word of tokens(part)){if(word.length<3||types.some(([,re])=>re.test(word)))continue;topics.set('name:'+word,{strength:2,reason:'파일명·폴더 경로의 ‘'+word+'’ 일치',label:word})}
  for(const [label,re]of types)if(re.test(own))topics.set('type:'+label,{strength:1,reason:'문서 종류 ‘'+label+'’ 일치',label})
  node.group=[...topics].find(([k,v])=>k.startsWith('project:')&&v.strength>=minStrength)?.[1].label??[...topics.values()].find(v=>v.strength>=minStrength)?.label??'단서 없음'
  node.topics=topics
  for(const [key,info]of topics){if(info.strength<minStrength)continue;if(!index.has(key))index.set(key,[]);index.get(key).push(node)}
 }
 const pairs=new Map(),hubs=new Set(),primaryHubs=new Map()
 const connect=(a,b,info)=>{if(a.id===b.id)return;const key=[a.id,b.id].sort().join('\n'),old=pairs.get(key);if(!old||old.strength<info.strength)pairs.set(key,{source:a.id,target:b.id,strength:info.strength,reason:info.reason})}
 for(const [key,group]of [...index].sort((a,b)=>b[1][0].topics.get(b[0]).strength-a[1][0].topics.get(a[0]).strength)){
  if(group.length<2)continue
  const info=group[0].topics.get(key)
  if(info.strength<3&&primaryHubs.has(group[0].group)&&group.every(n=>n.group===group[0].group)){for(let i=0;i<group.length-1;i+=2)connect(group[i],group[i+1],info);continue}
  const hub=group.find(n=>n.kind==='directory'&&norm(n.name)===norm(info.label))??group.find(n=>n.kind==='directory')??group[0]
  if(group.length>=3){hubs.add(hub.id);if(group.every(n=>n.group===group[0].group))primaryHubs.set(group[0].group,hub.id)}
  for(const node of group)connect(hub,node,info)
  // Peer links share the same real topic; geometry never invents an association.
  if(group.length>3)for(let i=1;i<group.length-1;i+=2)connect(group[i],group[i+1],info)
 }
 const degree=new Map(),edges=[]
 for(const edge of [...pairs.values()].sort((a,b)=>b.strength-a.strength)){
  if(edges.length>=limit*3)break
  if(!hubs.has(edge.source)&&(degree.get(edge.source)??0)>=5||!hubs.has(edge.target)&&(degree.get(edge.target)??0)>=5)continue
  edges.push(edge);for(const id of [edge.source,edge.target])degree.set(id,(degree.get(id)??0)+1)
 }
 for(const node of candidates){node.degree=degree.get(node.id)??0;node.hub=hubs.has(node.id)&&node.degree>=3}
 return {nodes:candidates,edges,total,limited:matched>limit}
}
// Static circle packing in viewport pixels keeps communities round at every aspect ratio.
// No perpetual physics/render loop runs while the application is idle.
export function layoutRelationships(model,{width=1000,height=460}={}){
 width=Math.max(240,width);height=Math.max(100,height)
 const nodes=model.nodes.map(n=>({...n})),groups=new Map(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
 for(const n of nodes)if(n.degree>0){if(!groups.has(n.group))groups.set(n.group,{name:n.group,members:[]});groups.get(n.group).members.push(n)}
 const communities=[...groups.values()].sort((a,b)=>b.members.length-a.members.length)
 for(const [i,g]of communities.entries()){
  g.radius=Math.min(height*.4,width*.2,Math.max(28,14+Math.sqrt(g.members.length)*10))
  g.x=width/2+(i?Math.cos(i*2.39996)*width*.29:0);g.y=height/2+(i?Math.sin(i*2.39996)*height*.23:0)
  g.hub=[...g.members].sort((a,b)=>Number(b.hub)-Number(a.hub)||b.degree-a.degree)[0]
 }
 for(let iteration=0;iteration<100;iteration++){
  for(let i=0;i<communities.length;i++)for(let j=i+1;j<communities.length;j++){
   const a=communities[i],b=communities[j],dx=b.x-a.x||.1,dy=b.y-a.y||.1,d=Math.hypot(dx,dy),gap=a.radius+b.radius+24
   if(d<gap){const f=(gap-d)/d*.3;a.x-=dx*f;a.y-=dy*f;b.x+=dx*f;b.y+=dy*f}
  }
  for(const g of communities){g.x=clamp(g.x,g.radius+20,width-g.radius-20);g.y=clamp(g.y,g.radius+20,height-g.radius-20)}
 }
 for(const g of communities){
  g.hub.x=g.x;g.hub.y=g.y
  const leaves=g.members.filter(n=>n!==g.hub)
  for(const [i,n]of leaves.entries()){const angle=i*2.39996+.4,ring=g.radius*(.35+.65*Math.sqrt((i+.5)/leaves.length));n.x=g.x+Math.cos(angle)*ring;n.y=g.y+Math.sin(angle)*ring}
  for(let iteration=0;iteration<30;iteration++)for(let i=0;i<leaves.length;i++)for(let j=i+1;j<leaves.length;j++){
   const a=leaves[i],b=leaves[j],dx=b.x-a.x||.1,dy=b.y-a.y||.1,d=Math.hypot(dx,dy)
   if(d<10){const f=(10-d)/d*.25;a.x-=dx*f;a.y-=dy*f;b.x+=dx*f;b.y+=dy*f}
  }
 }
 const orphans=nodes.filter(n=>!n.degree)
 for(const [i,n]of orphans.entries()){
  for(let attempt=0;attempt<50;attempt++){const seed=i+attempt*17+1;n.x=24+((seed*.61803398875)%1)*(width-48);n.y=24+((seed*.41421356237)%1)*(height-48);if(!communities.some(g=>Math.hypot(n.x-g.x,n.y-g.y)<g.radius+16))break}
 }
 for(const n of nodes){n.x=clamp(n.x,20,width-20);n.y=clamp(n.y,20,height-20);n.radius=n.hub?Math.min(15,6+Math.sqrt(n.degree)*1.3):n.kind==='directory'?4:2.4+Math.min(1.1,n.degree*.16)}
 return {nodes,edges:model.edges,total:model.total,limited:model.limited,width,height,communities:communities.map(g=>({name:g.name,x:g.x,y:g.y,radius:g.radius,count:g.members.length,hub:g.hub.id}))}
}
