// Bounded breadth-first expansion. Never drains a folder's pagination or scans file contents.
export function createTreeExpansion({read,children,open,isOpen=()=>false,failed=()=>false,partial=()=>false,slow=()=>false,onProgress=()=>{}}){
 let generation=0,running=false
 function cancel(){generation++;if(running){running=false;onProgress({running:false,cancelled:true})}}
 async function expand(root,{depth=2,maxFolders=24,current=()=>true,initial=false}={}){
  cancel();const token=++generation,valid=()=>token===generation&&current(),queue=[{node:root,level:0}],seen=new Set();let visited=0,errors=0,limited=false,deferred=false
  running=true;onProgress({running:true,visited,maxFolders})
  try{
   while(queue.length&&visited<maxFolders&&!deferred&&valid()){
    const batch=queue.splice(0,Math.min(2,maxFolders-visited)),next=[]
    await Promise.all(batch.map(async({node,level})=>{
     if(!node||seen.has(node)||!valid())return;seen.add(node);if(level>0&&level+1>=depth&&isOpen(node))return;visited++
     try{await read(node);if(!valid())return;if(failed(node)){errors++;return}open(node,{initial});limited||=partial(node);if(initial&&slow(node))deferred=true
      if(level+1<depth)for(const child of children(node))next.push({node:child,level:level+1})
     }catch{if(valid())errors++}
    }))
    queue.push(...next);if(valid())onProgress({running:true,visited,maxFolders})
    if(queue.length&&valid())await new Promise(resolve=>setTimeout(resolve,0))
   }
   const result={running:false,visited,errors,deferred,limited:limited||queue.length>0,cancelled:!valid()}
   if(token===generation){running=false;onProgress(result)}return result
  }finally{if(token===generation)running=false}
 }
 return {expand,cancel,get running(){return running}}
}

// Incremental graph discovery shares the live folder cache and does not open map branches.
export async function readTreePages(rootId,{folder,read,current=()=>true,maxPages=12}){
 const queue=[rootId],known=new Set(queue)
 let pages=0
 for(let i=0;i<queue.length&&pages<maxPages&&current();i++){
  const id=queue[i]
  let node=folder(id)
  if(!node)continue
  if(!node.done&&!node.error){
   await read(id);pages++
   if(maxPages===Infinity&&pages%12===0)await new Promise(resolve=>setTimeout(resolve,32))
   if(!current())break
   node=folder(id)
   if(!node)continue
  }
  for(const child of node.children)if(!known.has(child)){known.add(child);queue.push(child)}
  if(!node.done&&!node.error)queue.push(id)
  if(maxPages!==Infinity&&node.lastReadMs>=750&&!node.done)break
 }
 return pages
}
