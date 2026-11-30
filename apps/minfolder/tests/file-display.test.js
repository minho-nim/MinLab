import {test} from 'node:test'
import assert from 'node:assert/strict'
import {openWebFile} from '../file-display.js'
function host(){const log=[],tab={opener:'parent',location:{replace:value=>log.push(value)},close:()=>log.push('closed')};return {log,tab,options:{open:()=>tab,url:{createObjectURL:()=> 'blob:document',revokeObjectURL:()=>log.push('released')},schedule:fn=>fn()}}}
test('document opening detaches the opener, uses a temporary URL and never mutates files',async()=>{
 const {log,tab,options}=host();assert.ok(await openWebFile({name:'공사.pdf',getFile:async()=>new Blob(['pdf'])},options));assert.equal(tab.opener,null);assert.deepEqual(log,['blob:document','released'])
})
test('launchers and active content are refused before opening or reading',async()=>{
 for(const name of ['a.EXE','a.cmd','a.html','a.svg','a.url','a.js'])assert.equal(await openWebFile({name,getFile:()=>{throw Error('must not read')}},{open:()=>{throw Error('must not open')}}),false)
})
test('connection changes or failed reads close the blank tab without exposing a file',async()=>{
 const {log,options}=host();assert.equal(await openWebFile({name:'a.pdf',getFile:async()=>new Blob(['pdf'])},{...options,valid:()=>false}),false);assert.deepEqual(log,['closed'])
 const failed=host();assert.equal(await openWebFile({name:'a.pdf',getFile:async()=>{throw Error('disconnected')}},failed.options),false);assert.deepEqual(failed.log,['closed'])
})
test('active MIME content is refused even when disguised with a document filename',async()=>{
 const {log,options}=host();assert.equal(await openWebFile({name:'공사.pdf',getFile:async()=>new Blob(['<script>'],{type:'text/html'})},options),false);assert.deepEqual(log,['closed'])
})
