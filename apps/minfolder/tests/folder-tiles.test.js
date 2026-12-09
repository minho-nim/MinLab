import {test} from 'node:test'
import assert from 'node:assert/strict'
import {folderTileCounts} from '../folder-tiles.js'
test('tile counts include only cached files and distinguish unread folders from empty ones',()=>{
 const nodes=new Map([['root',{files:[{}],children:['a','b','c'],loaded:true,done:true}],['a',{files:[{},{}],children:[],loaded:true,done:true}],['b',{files:[],children:[],loaded:false,done:false}],['c',{files:[],children:[],loaded:true,done:true}]]),counts=folderTileCounts({nodes});assert.deepEqual(counts.get('root'),{files:3,incomplete:true});assert.deepEqual(counts.get('a'),{files:2,incomplete:false});assert.deepEqual(counts.get('b'),{files:0,incomplete:true});assert.deepEqual(counts.get('c'),{files:0,incomplete:false});assert.equal(nodes.get('root').files.length,1)
})
