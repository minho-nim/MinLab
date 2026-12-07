// Only navigation preferences are stored. File selections and operations are never restored.
export const safeFolderPath=value=>Array.isArray(value)&&value.length<=24&&value.every(n=>typeof n==='string'&&n.length>0&&n.length<=255&&!/[\\/\0:]/u.test(n)&&n!=='.'&&n!=='..')
const bounded=(n,min,max,fallback)=>Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback
export function cleanViewState(value){
 if(!value||!safeFolderPath(value.source)||!safeFolderPath(value.selected))return null
 const folders=value.panes?.folders
 const panes=Array.isArray(folders)&&folders.length>=1&&folders.length<=4
   ? {folders:folders.map(path=>safeFolderPath(path)?path:[]),active:bounded(Number.isInteger(value.panes.active)?value.panes.active:0,0,folders.length-1,0)}
   : undefined
 return {...(panes?{panes}:{}),source:value.source,selected:value.selected,expanded:(Array.isArray(value.expanded)?value.expanded:[]).filter(safeFolderPath).slice(0,24),camera:{zoom:bounded(value.camera?.zoom,5,16,10),left:bounded(value.camera?.left,0,100000,0),top:bounded(value.camera?.top,0,100000,0)},filesTop:bounded(value.filesTop,0,100000,0)}
}
export function createViewMemory({snapshot,storage,host=globalThis.window,document=globalThis.document}){
 let key=null,pending=null,generation=0,timer=null,restoring=false
 const savedStorage=()=>storage??globalThis.localStorage
 function flush(){clearTimeout(timer);timer=null;if(!key||restoring)return;try{const value=cleanViewState(snapshot());if(value)savedStorage().setItem(key,JSON.stringify(value))}catch{}}
 function changed(){if(key&&!restoring){clearTimeout(timer);timer=setTimeout(flush,300)}}
 function pause(){flush();key=null;pending=null;restoring=false;generation++}
 function cancel(){if(restoring){restoring=false;pending=null;generation++;changed()}}
 function begin(scope){pause();key='minfolder.navigation.v1:'+scope;try{pending=cleanViewState(JSON.parse(savedStorage().getItem(key)))}catch{}restoring=!!pending}
 async function restore(apply){const value=pending,ticket=generation;if(!value||!restoring){changed();return false}pending=null;try{await apply(value,()=>ticket===generation)}finally{if(ticket===generation){restoring=false;changed()}}return ticket===generation}
 for(const type of ['pointerdown','keydown','wheel'])document?.addEventListener(type,cancel,{capture:true,passive:true})
 for(const type of ['click','input','change','pointerup','wheel','scroll'])document?.addEventListener(type,changed,{capture:true,passive:true})
 host?.addEventListener('pagehide',flush);host?.addEventListener('beforeunload',flush)
 document?.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()})
 return {begin,restore,pause,changed,flush,get hasSaved(){return !!pending&&restoring}}
}
