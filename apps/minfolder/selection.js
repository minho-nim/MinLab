// Selection follows source file IDs; destination browsing never changes it.
export function createSelection({get,set,ids,visibleIds=ids,onChange}){
  let anchor=null
  return {
    reset(){anchor=null;set(new Set())},
    prune(){const live=new Set(ids());set(new Set([...get()].filter(id=>live.has(id))))},
    toggle(id,value,shift=false){
      const list=visibleIds(),next=new Set(get()),a=list.indexOf(anchor),b=list.indexOf(id)
      for(const item of shift&&a>=0&&b>=0?list.slice(Math.min(a,b),Math.max(a,b)+1):[id])value?next.add(item):next.delete(item)
      anchor=id;set(next);onChange()
    },
    all(visible,value){const next=new Set(get());for(const id of visible)value?next.add(id):next.delete(id);set(next);onChange()},
    reflect(input,visible,busy){const n=visible.filter(id=>get().has(id)).length;input.checked=visible.length>0&&n===visible.length;input.indeterminate=n>0&&n<visible.length;input.disabled=busy||!visible.length;input.dataset.unavailable=String(!visible.length)}
  }
}
