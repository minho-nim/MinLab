import {test} from 'node:test'
import assert from 'node:assert/strict'
import {folderTileCounts,tileRectangles} from '../folder-tiles.js'
test('tile counts include only cached files and distinguish unread folders from empty ones',()=>{
 const nodes=new Map([['root',{files:[{}],children:['a','b','c'],loaded:true,done:true}],['a',{files:[{},{}],children:[],loaded:true,done:true}],['b',{files:[],children:[],loaded:false,done:false}],['c',{files:[],children:[],loaded:true,done:true}]]),counts=folderTileCounts({nodes});assert.deepEqual(counts.get('root'),{files:3,incomplete:true});assert.deepEqual(counts.get('a'),{files:2,incomplete:false});assert.deepEqual(counts.get('b'),{files:0,incomplete:true});assert.deepEqual(counts.get('c'),{files:0,incomplete:false});assert.equal(nodes.get('root').files.length,1)
})
test('treemap rectangles fill the area with proportional file counts and do not overlap',()=>{
 const items=[{id:'a',weight:60},{id:'b',weight:30},{id:'c',weight:10}],rects=tileRectangles(items,0,0,1000,400);assert.equal(rects.length,3)
 for(const rect of rects){assert.ok(Math.abs(rect.width*rect.height/400000-rect.weight/100)<1e-9);assert.ok(rect.width>0&&rect.height>0);assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=1000&&rect.y+rect.height<=400)}
 for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j];assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y)}
 assert.equal(items[0].x,undefined)
})
