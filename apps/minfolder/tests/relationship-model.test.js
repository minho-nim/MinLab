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
