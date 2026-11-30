import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTreeExpansion} from '../tree-expansion.js'
const tree=(depth,width)=>({children:depth?Array.from({length:width},()=>tree(depth-1,width)):[]})
test('bulk traversal opens two levels and caps directory reads even for a wide tree',async()=>{
 const root=tree(4,10),reads=[],opened=[]
 const expand=createTreeExpansion({read:async n=>reads.push(n),children:n=>n.children,open:n=>opened.push(n)})
 const result=await expand.expand(root,{depth:2,maxFolders:8})
 assert.equal(reads.length,8);assert.equal(opened.length,8);assert.ok(result.limited);assert.ok(reads.every(n=>n===root||root.children.includes(n)))
})
test('stop prevents pending I/O from opening branches or scheduling more reads',async()=>{
 const root=tree(4,3),opened=[],reads=[];let finish
 const expansion=createTreeExpansion({read:n=>{reads.push(n);return new Promise(r=>finish=r)},children:n=>n.children,open:n=>opened.push(n)})
 const task=expansion.expand(root);expansion.cancel();finish();const result=await task
 assert.ok(result.cancelled);assert.equal(reads.length,1);assert.equal(opened.length,0);assert.equal(expansion.running,false)
})
test('errors are isolated and page limits do not trigger more directory reads',async()=>{
 const root=tree(2,3);root.children[0].denied=true;root.children[1].partial=true;let reads=0
 const expansion=createTreeExpansion({read:async n=>{reads++;if(n.denied)throw Error('share unavailable')},children:n=>n.children,open:n=>n.open=true,partial:n=>n.partial})
 const result=await expansion.expand(root);assert.equal(reads,4);assert.equal(result.errors,1);assert.ok(result.limited);assert.ok(root.children[2].open)
})
test('repeating a bounded expansion advances past already opened siblings',async()=>{
 const root=tree(2,10);let reads=0
 const expansion=createTreeExpansion({read:async n=>{if(!n.loaded)reads++;n.loaded=true},children:n=>n.children,open:n=>n.open=true,isOpen:n=>n.loaded&&n.open})
 await expansion.expand(root,{maxFolders:4});assert.equal(reads,4)
 await expansion.expand(root,{maxFolders:4});assert.equal(reads,7)
 await expansion.expand(root,{maxFolders:4});assert.equal(reads,10)
 const result=await expansion.expand(root,{maxFolders:4});assert.equal(reads,11);assert.equal(result.limited,false)
})

test('slow initial reads stop automatic fan-out, while explicit expansion can continue',async()=>{
 const root=tree(2,8),reads=[]
 const expansion=createTreeExpansion({read:async n=>reads.push(n),children:n=>n.children,open:n=>n.open=true,slow:n=>n===root})
 const initial=await expansion.expand(root,{initial:true});assert.equal(reads.length,1);assert.equal(initial.deferred,true);assert.equal(initial.limited,true)
 const explicit=await expansion.expand(root);assert.equal(explicit.deferred,false);assert.equal(reads.length,10)
})
