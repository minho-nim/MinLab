import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileGroup,filterSourceFiles,nativeModified} from '../source-view.js'
import {createSelection} from '../selection.js'
test('업무 문서 종류와 한글·초성 검색, 숫자가 포함된 이름순',()=>{
 const files=['작업절차서10.HWPX','작업절차서2.hwp','작업절차서1.PDF','견적.xlsm','대장.CSV','파일'].map(name=>({name}))
 assert.equal(fileGroup('계약서.HWPX'),'hwp');assert.equal(fileGroup('견적.xlsm'),'excel');assert.equal(fileGroup('대장.CSV'),'excel');assert.equal(fileGroup('파일'),'other')
 assert.deepEqual(filterSourceFiles(files,{query:'ㅈㅇㅈㅊㅅ',type:'hwp'}).map(f=>f.name),['작업절차서2.hwp','작업절차서10.HWPX'])
 assert.equal(filterSourceFiles(files,{type:'documents'}).length,5)
})
test('최근 수정순은 확인 불가 항목을 뒤로 보내고 동률은 이름순',()=>{
 const files=[{name:'d',date:null},{name:'b',date:4},{name:'c',date:8},{name:'a',date:4},{name:'e',date:0}]
 assert.deepEqual(filterSourceFiles(files,{sort:'modified'},f=>f.date).map(f=>f.name),['c','a','b','e','d'])
 assert.equal(nativeModified({modified:'1795392000123456789'}),1795392000123);assert.equal(nativeModified({modified:'bad'}),null)
})
test('Shift 선택은 보이는 순서만 사용하고 전체 선택 해제는 숨긴 선택을 보존',()=>{
 let checked=new Set(['hidden']);const selection=createSelection({get:()=>checked,set:v=>checked=v,ids:()=>['a','hidden','b'],visibleIds:()=>['a','b'],onChange(){}})
 selection.toggle('a',true);selection.toggle('b',true,true);assert.deepEqual([...checked].sort(),['a','b','hidden'])
 selection.all(['a','b'],false);assert.deepEqual([...checked],['hidden'])
})
