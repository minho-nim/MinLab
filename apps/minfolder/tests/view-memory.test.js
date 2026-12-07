import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cleanViewState,createViewMemory} from '../view-memory.js'
const sample=()=>({source:['프로젝트','작업자료'],selected:['공무'],expanded:[[],['프로젝트']],camera:{zoom:12,left:240,top:80},filesTop:42,checked:['never restore'],queue:['never resume']})
function setup(){const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},document=new EventTarget();let state=sample();const memory=createViewMemory({snapshot:()=>state,storage,host:null,document});return {values,memory,document,set:v=>state=v}}
test('navigation memory excludes selections and rejects paths escaping the root',()=>{
 const saved=cleanViewState(sample());assert.equal(saved.checked,undefined);assert.equal(saved.queue,undefined)
 for(const path of [['..'],['C:'],['a/b'],['a\\b'],[''],Array(25).fill('x')])assert.equal(cleanViewState({...sample(),source:path}),null)
 assert.deepEqual(cleanViewState({...sample(),camera:{zoom:999,left:-10,top:Infinity}}).camera,{zoom:16,left:0,top:0})
})
test('navigation is isolated by connected root and survives a new controller',async()=>{
 const x=setup();x.memory.begin('root-A');x.memory.flush();x.memory.pause();x.set({...sample(),source:['other']});x.memory.begin('root-B');x.memory.flush();x.memory.pause()
 x.memory.begin('root-A');await x.memory.restore(async saved=>{assert.deepEqual(saved.source,['프로젝트','작업자료']);x.set(saved)});x.memory.pause()
 x.memory.begin('root-B');await x.memory.restore(async saved=>{assert.deepEqual(saved.source,['other']);x.set(saved)});x.memory.pause()
})
test('user interaction cancels pending restoration rather than replacing the new location',async()=>{
 const x=setup();x.memory.begin('A');x.memory.flush();x.memory.pause();x.memory.begin('A');x.document.dispatchEvent(new Event('pointerdown'));let called=false
 assert.equal(await x.memory.restore(async()=>{called=true}),false);assert.equal(called,false);x.memory.pause()
})
test('corrupt or unavailable preference storage does not prevent browsing',async()=>{
 const x=setup();x.values.set('minfolder.navigation.v1:A','{broken');x.memory.begin('A');assert.equal(await x.memory.restore(()=>assert.fail()),false);x.memory.pause()
 const broken=createViewMemory({snapshot:sample,storage:{getItem(){throw Error('denied')},setItem(){throw Error('full')}},host:null,document:null});broken.begin('A');broken.flush();broken.pause()
})

test('saved panes are bounded to four root-relative paths and a valid active pane',()=>{
 const saved=cleanViewState({...sample(),panes:{folders:[['계약별공사자료'],['..'],['총괄장'],[]],active:9}})
 assert.deepEqual(saved.panes,{folders:[['계약별공사자료'],[],['총괄장'],[]],active:3})
 assert.equal(cleanViewState({...sample(),panes:{folders:[[],[],[],[],[]],active:0}}).panes,undefined)
})
