import {test} from 'node:test'
import assert from 'node:assert/strict'
import {buildRelationships,layoutRelationships} from '../relationship-model.js'
const folder=(id,name,parent,files=[])=>({id,name,parent,path:id,files,children:[]})
const file=(id,name)=>({id,name})
function data(extra=[],files=[]){const root=folder('root','업무자료',null,files);return {root,nodes:new Map([root,...extra].map(n=>[n.id,n]))}}
test('related project names connect files across real storage folders and explain the match',()=>{
 const input=data([folder('group','계약별공사자료','root'),folder('songdo','송도공사','group',[file('contract','견적서.pdf')])],[file('received','송도_견적서.xlsx')]);const graph=buildRelationships(input,{minStrength:3})
 const linked=new Set(['f:received']);for(let i=0;i<graph.nodes.length;i++)for(const edge of graph.edges)if(linked.has(edge.source)||linked.has(edge.target)){linked.add(edge.source);linked.add(edge.target)}assert.ok(linked.has('f:contract'));assert.ok(graph.edges.every(e=>/송도공사/.test(e.reason)));assert.ok(graph.edges.every(e=>e.strength===3));assert.equal(input.nodes.get('root').files.length,1)
})
test('extensions, dates and generic final/copy names alone create no relationships',()=>{
 const graph=buildRelationships(data([],[file('a','2026년_최종.xlsx'),file('b','2026년_최종.pdf'),file('c','복사본.csv'),file('d','최종본.xlsx'),file('e','최종본.pdf')]));assert.equal(graph.nodes.length,5);assert.equal(graph.edges.length,0)
})
test('large graphs bound nodes and edges while searching all cached names',()=>{
 const input=data([],Array.from({length:700},(_,i)=>file(String(i),'문서자료_'+i+'.xlsx'))),graph=buildRelationships(input);assert.equal(graph.nodes.length,220);assert.equal(graph.total,700);assert.equal(graph.limited,true);assert.ok(graph.edges.length<=550)
 const search=buildRelationships(input,{query:'699'});assert.equal(search.nodes.length,1);assert.equal(search.nodes[0].entry.name,'문서자료_699.xlsx')
})
test('layout is deterministic, finite, bounded, and does not modify source cache',()=>{
 const input=data([folder('a','송도공사','root')],[file('b','송도공사_견적서.xlsx'),file('c','송도공사_회의록.docx')]),model=buildRelationships(input),a=layoutRelationships(model);assert.deepEqual(a,layoutRelationships(model));for(const n of a.nodes){assert.ok(Number.isFinite(n.x)&&Number.isFinite(n.y));assert.ok(n.x>=0&&n.x<=1000&&n.y>=0&&n.y<=460)}assert.equal(model.nodes[0].x,undefined)
})

test('document type links are opt-in and top-level project folders are recognized',()=>{
 const input=data([],[file('a','견적서.xlsx'),file('b','견적서.pdf')]);assert.equal(buildRelationships(input).edges.length,0);assert.equal(buildRelationships(input,{minStrength:1}).edges.length,1)
 const projects=data([folder('songdo','송도공사','root',[file('x','회의록.pdf')])],[file('received','송도_견적서.xlsx')]);const graph=buildRelationships(projects,{minStrength:3});assert.ok(graph.edges.some(e=>e.source==='f:received'||e.target==='f:received'));assert.ok(graph.edges.some(e=>e.source==='f:x'||e.target==='f:x'))
})

test('real project folders become high-degree hubs without inventing nodes or associations',()=>{
 const input=data([folder('songdo','송도공사','root')],Array.from({length:60},(_,i)=>file('f'+i,'송도_보고_'+i+'.xlsx'))),graph=buildRelationships(input),hub=graph.nodes.find(n=>n.id==='d:songdo')
 assert.ok(hub.hub&&hub.degree>=40);assert.ok(graph.nodes.every(n=>n.entry.id===n.id.slice(2)));assert.ok(graph.edges.every(e=>/송도/.test(e.reason)))
 const layout=layoutRelationships(graph,{width:1800,height:360}),cloud=layout.nodes.filter(n=>n.kind==='file'),xs=cloud.map(n=>n.x),ys=cloud.map(n=>n.y),ratio=(Math.max(...xs)-Math.min(...xs))/(Math.max(...ys)-Math.min(...ys));assert.ok(ratio>.65&&ratio<1.5,'Communities remain round: '+ratio);assert.ok(layout.nodes.find(n=>n.id===hub.id).radius>cloud[0].radius)
})

test('project aliases must be exact and unambiguous, and ancestor terms cannot join unrelated project groups',()=>{
 const input=data([
  folder('contracts','계약별공사자료','root'),
  folder('first','송도케이블공사','contracts',[file('a','2026_SK_일일점검.xlsx')]),
  folder('second','송도설비공사','contracts',[file('b','2026_SK_월간점검.xlsx')])
 ],[file('ambiguous','송도_견적서.xlsx'),file('partial','송도설비공사팀_견적서.xlsx'),file('exact','송도설비공사_견적서.xlsx')])
 const graph=buildRelationships(input)
 assert.equal(graph.edges.length,3)
 assert.ok(graph.edges.some(e=>e.source==='d:second'&&e.target==='f:exact'))
 assert.equal(graph.nodes.find(n=>n.id==='f:ambiguous').degree,0)
 assert.equal(graph.nodes.find(n=>n.id==='f:partial').degree,0)
})

test('same file name can connect across folders while common words and document types alone are insufficient',()=>{
 const graph=buildRelationships(data([
  folder('first','정리 1','root',[file('a','ATDT_정기점검.xlsx'),file('x','ATDT_강남회의록.xlsx'),file('z1','2025 연간 운영계획.xlsx'),file('r1','보고서.xlsx')]),
  folder('second','정리 2','root',[file('b','ATDT_정기점검.pdf'),file('y','ATDT_수원회의록.xlsx'),file('z2','2026 연간 운영계획.pdf'),file('r2','보고서.pdf')])
 ]),{minStrength:1})
 assert.deepEqual(graph.edges.map(e=>[e.source,e.target,e.strength]),[['f:a','f:b',2]])
})

test('all cached items are reachable in non-overlapping pages, including directories after files',()=>{
 const directories=Array.from({length:90},(_,i)=>folder('d'+i,'폴더 '+i,'root'))
 const files=Array.from({length:400},(_,i)=>file('f'+i,'문서 '+i+'.pdf'))
 const input=data(directories,files)
 const pages=[0,220,440].map(offset=>buildRelationships(input,{offset}))
 assert.deepEqual(pages.map(page=>page.nodes.length),[220,220,50])
 assert.equal(new Set(pages.flatMap(page=>page.nodes.map(node=>node.id))).size,490)
})

test('physical project branches follow the closest displayed ancestor and filename matches stay distinct', () => {
 const graph=buildRelationships(data([
  folder('project','송도공사','root'),
  folder('work','작업자료','project'),
  folder('procedure','작업절차서','work',[file('stored','작업절차서.pdf')]),
  folder('safety','안전서류','project',[file('safety-file','위험성평가.xlsx')]),
 ],[file('inbox','송도_견적서.xlsx')]))
 assert.deepEqual(graph.edges.map(({source,target,kind})=>[source,target,kind]),[
  ['d:project','d:work','folder'],
  ['d:work','d:procedure','folder'],
  ['d:project','d:safety','folder'],
  ['d:project','f:inbox','project'],
  ['d:procedure','f:stored','folder'],
  ['d:safety','f:safety-file','folder'],
 ])
 const {nodes}=layoutRelationships(graph)
 assert.ok(nodes.every(node=>Number.isFinite(node.x)&&Number.isFinite(node.y)))
})

test('file variants link inside a project without crossing project, date or work number boundaries', () => {
 const input=data([
  folder('project','송도공사','root',[
   file('original','공사021_점검 표_2026-12-07_v01.xlsx'),
   file('revision','공사021_점검표_2026-12-07_rev2.pdf'),
   file('final','공사021_점검표_2026-12-07_최종본.pdf'),
   file('other-date','공사021_점검표_2026-12-08_v02.xlsx'),
   file('other-work','공사022_점검표_2026-12-07_v02.xlsx'),
  ]),
  folder('different','평택공사','root',[file('other-project','공사021_점검표_2026-12-07_v02.xlsx')]),
 ])
 const edges=buildRelationships(input).edges.filter(edge=>edge.kind==='name')
 assert.equal(edges.length,2)
 assert.deepEqual(new Set(edges.flatMap(edge=>[edge.source,edge.target])),new Set(['f:original','f:revision','f:final']))
 assert.ok(edges.every(edge=>/버전·상태 표기/.test(edge.reason)))
 assert.equal(buildRelationships(input,{minStrength:3}).edges.some(edge=>edge.kind==='name'),false)
})

test('generic document types only connect as versions within the same folder', () => {
 const input=data([
  folder('first','정리 1','root',[file('a','견적서.xlsx'),file('b','견적서_v02.pdf'),file('generic','보고서_최종본.pdf')]),
  folder('second','정리 2','root',[file('c','견적서_v03.pdf'),file('generic-other','보고서_v02.pdf')]),
 ])
 const edges=buildRelationships(input).edges.filter(edge=>edge.kind==='name')
 assert.equal(edges.length,1)
 assert.deepEqual(new Set([edges[0].source,edges[0].target]),new Set(['f:a','f:b']))
})

test('cross-project comparison groups document kinds without treating them as versions', () => {
 const input = data([
  folder('songdo','송도공사','root',[
   file('settle-a','송도공사_정산 내역서_2026.xlsx'),
   file('rating-a','송도공사_평가서_021.docx'),
   file('details-a','송도공사_산출내역서.xlsx'),
   file('risk','송도공사_위험성평가서.pdf'),
   file('settle-copy','송도공사_정산내역서_이전.xlsx'),
   file('generic-a','송도공사_내역서.xlsx'),
  ]),
  folder('pyeongtaek','평택현장','root',[
   file('settle-b','평택현장-정산내역서.pdf'),
   file('rating-b','평택공사_평가서_022.pdf'),
   file('details-b','평택공사_산출내역서.pdf'),
   file('credit','평택공사_신용평가서.pdf'),
   file('generic-b','평택현장_내역서.pdf'),
  ]),
 ],[file('unscoped','정산내역서.xlsx')])
 const graph=buildRelationships(input,{compareTypes:true})
 assert.deepEqual(graph.edges.map(({source,target,kind})=>[source,target,kind]),[
  ['f:settle-a','f:settle-b','compare'],
  ['f:settle-b','f:settle-copy','compare'],
  ['f:rating-a','f:rating-b','compare'],
  ['f:details-a','f:details-b','compare'],
  ['f:generic-a','f:generic-b','compare'],
 ])
 assert.match(graph.edges[0].reason,/정산내역서.*송도공사.*평택현장/)
 assert.equal(graph.nodes.find(node=>node.id==='f:settle-a').groupKey,'정산내역서')
 assert.equal(buildRelationships(input).edges.some(edge=>edge.kind==='compare'),false)
 assert.ok(layoutRelationships(graph).nodes.every(node=>Number.isFinite(node.x)&&Number.isFinite(node.y)))
})

test('overview draws only a few weak cross-project bridges while comparison lists all matches', () => {
 const forms=['정산내역서','산출내역서','위험성평가서','평가서']
 const input=data(['송도공사','평택공사','강남공사'].map((name,index)=>
  folder(String(index),name,'root',forms.map((form,i)=>file(`${index}-${i}`,`${name}_${form}.pdf`)))))
 const overview=buildRelationships(input)
 const bridges=overview.edges.filter(edge=>edge.kind==='bridge')
 assert.equal(bridges.length,3)
 assert.equal(new Set(bridges.map(edge=>[edge.source[2],edge.target[2]].sort().join())).size,3)
 assert.ok(bridges.every(edge=>!/‘평가서’/.test(edge.reason)))
 assert.equal(buildRelationships(input,{compareTypes:true}).edges.length,8)
 assert.equal(buildRelationships(input,{minStrength:3}).edges.some(edge=>edge.kind==='bridge'),false)
})

test('file and folder circles grow with meaningful links and weak links have less effect', () => {
 const input=data([
  folder('project','송도공사','root',[
   file('a','공사021_점검표_v01.xlsx'),file('b','공사021_점검표_v02.xlsx'),file('c','공사021_점검표_최종본.pdf'),
   file('d','공사022_점검표.xlsx'),file('e','송도_정산내역서.pdf'),
  ]),
  folder('other','평택공사','root',[file('f','평택_정산내역서.pdf')]),
 ])
 const nodes=new Map(layoutRelationships(buildRelationships(input)).nodes.map(node=>[node.id,node]))
 assert.equal(nodes.get('f:a').kind,'file')
 assert.ok(nodes.get('f:a').radius>nodes.get('f:d').radius)
 assert.ok(nodes.get('f:a').radius>nodes.get('f:e').radius)
 assert.ok(nodes.get('d:project').radius>nodes.get('d:other').radius)
 assert.ok(nodes.get('f:e').radius-nodes.get('f:d').radius<.2)
})
