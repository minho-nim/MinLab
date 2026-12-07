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
 const candidates=[];let total=0,matched=0
 for(const folder of folders.values()){
  const path=pathOf(folder)
  if(folder.id!==root.id){total++;if(matchesName(folder.name+' '+folder.path,query)&&++matched&&candidates.length<limit)candidates.push({id:'d:'+folder.id,kind:'directory',entry:folder,parent:folders.get(folder.parent)??root,name:folder.name,path:folder.path,parts:path})}
  for(const entry of folder.files??[]){total++;if(matchesName(entry.name+' '+folder.path,query)&&++matched&&candidates.length<limit)candidates.push({id:'f:'+entry.id,kind:'file',entry,parent:folder,name:entry.name,path:entry.path??folder.path+' / '+entry.name,parts:path})}
 }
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
 const pairs=new Map()
 for(const [key,group]of index){if(group.length<2)continue;for(let i=0;i<group.length;i++)for(const step of [1,2]){const a=group[i],b=group[(i+step)%group.length];if(a===b)continue;const pair=[a.id,b.id].sort().join('\n'),info=a.topics.get(key),old=pairs.get(pair);if(!old||old.strength<info.strength)pairs.set(pair,{source:a.id,target:b.id,strength:info.strength,reason:info.reason})}}
 // Bound both the layout and visual density, even when hundreds share a project.
 const degree=new Map(),edges=[]
 for(const edge of [...pairs.values()].sort((a,b)=>b.strength-a.strength)){if((degree.get(edge.source)??0)>=5||(degree.get(edge.target)??0)>=5)continue;edges.push(edge);for(const id of [edge.source,edge.target])degree.set(id,(degree.get(id)??0)+1)}
 return {nodes:candidates,edges,total,limited:matched>limit}
}
export function layoutRelationships(model){
 const nodes=model.nodes.map((n,i)=>({...n,x:500+Math.cos(i*2.39996)*Math.sqrt(i+1)*20,y:230+Math.sin(i*2.39996)*Math.sqrt(i+1)*12})),groups=[...new Set(nodes.map(n=>n.group))]
 const indices=new Map(nodes.map((n,i)=>[n.id,i])),springs=model.edges.map(e=>[indices.get(e.source),indices.get(e.target)])
 const cols=Math.max(1,Math.ceil(Math.sqrt(groups.length*2))),rows=Math.max(1,Math.ceil(groups.length/cols))
 const anchors=new Map(groups.map((g,i)=>[g,{x:(i%cols+.5)*1000/cols,y:(Math.floor(i/cols)+.5)*460/rows}]))
 const offsets=new Map()
 for(const n of nodes){const i=offsets.get(n.group)??0;offsets.set(n.group,i+1);const a=anchors.get(n.group),r=12+Math.sqrt(i)*18;n.x=a.x+Math.cos(i*2.39996)*r;n.y=a.y+Math.sin(i*2.39996)*r*.7}
 for(let iteration=0;iteration<70;iteration++){
  const delta=nodes.map(()=>({x:0,y:0}))
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){const a=nodes[i],b=nodes[j],dx=a.x-b.x,dy=a.y-b.y,d2=dx*dx+dy*dy+5,f=45/d2;delta[i].x+=dx*f;delta[i].y+=dy*f;delta[j].x-=dx*f;delta[j].y-=dy*f}
  for(const [i,j] of springs){const a=nodes[i],b=nodes[j],dx=b.x-a.x,dy=b.y-a.y,f=.025;delta[i].x+=dx*f;delta[i].y+=dy*f;delta[j].x-=dx*f;delta[j].y-=dy*f}
  for(let i=0;i<nodes.length;i++){const n=nodes[i],anchor=anchors.get(n.group);n.x=Math.max(30,Math.min(940,n.x+Math.max(-12,Math.min(12,delta[i].x+(anchor.x-n.x)*.06))));n.y=Math.max(25,Math.min(430,n.y+Math.max(-12,Math.min(12,delta[i].y+(anchor.y-n.y)*.06))))}
 }
 return {nodes,edges:model.edges,total:model.total,limited:model.limited}
}
