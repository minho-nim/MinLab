export function createExplorerTree({viewport,select,load,decorateFolder}){
 const expanded=new Set()
 let lastSelected
 const list=document.createElement('ul')
 viewport.append(list)

 function reveal(id,nodes){
  for(let parent=nodes.get(nodes.get(id)?.parent);parent;parent=nodes.get(parent.parent))expanded.add(parent.id)
 }

 function render({root,nodes,busy},selected){
  if(selected!==lastSelected){reveal(selected,nodes);lastSelected=selected}
  const focused=viewport.contains(document.activeElement)?document.activeElement.dataset.treeKey:null
  const rows=document.createDocumentFragment()
  function add(node,depth){
   const row=document.createElement('li')
   row.style.setProperty('--tree-depth',Math.min(depth,8))
   const open=expanded.has(node.id)
   const toggle=document.createElement('button')
   toggle.type='button'
   toggle.className='explorer-tree-toggle'
   toggle.dataset.treeKey='toggle:'+node.id
   toggle.hidden=node.done&&!node.children.length
   toggle.disabled=busy
   toggle.textContent=open?'▾':'▸'
   toggle.setAttribute('aria-label',node.name+' '+(open?'접기':'펼치기'))
   toggle.setAttribute('aria-expanded',String(open))
   toggle.onclick=()=>{
    if(open)expanded.delete(node.id)
    else expanded.add(node.id)
    render({root,nodes,busy},selected)
    if(!open&&!node.loaded&&!node.loading&&!node.error)void load(node.id)
   }
   const name=document.createElement('button')
   name.type='button'
   name.className='explorer-tree-folder'
   name.textContent=node.name
   name.title=node.path
   name.disabled=busy
   name.dataset.treeKey='folder:'+node.id
   name.dataset.folder=node.id
   if(node.id===selected)name.setAttribute('aria-current','location')
   name.onclick=()=>select(node.id)
   decorateFolder?.(name,node)
   row.append(toggle,name)
   rows.append(row)
   if(!open)return
   for(const id of node.children){const child=nodes.get(id);if(child)add(child,depth+1)}
   if(node.done&&!node.error&&!node.loading)return
   const extra=document.createElement('li')
   extra.className='explorer-tree-more'
   extra.style.setProperty('--tree-depth',Math.min(depth+1,8))
   if(node.loading||!node.loaded&&!node.error){
    extra.setAttribute('role','status')
    extra.textContent='읽는 중…'
   }else{
    const more=document.createElement('button')
    more.type='button'
    more.textContent=node.error?'다시 읽기':'다음 항목 불러오기'
    more.title=node.error||node.path
    more.disabled=busy
    more.dataset.treeKey='more:'+node.id
    more.onclick=()=>load(node.id,!!node.error)
    extra.append(more)
   }
   rows.append(extra)
  }
  if(root)add(root,0)
  list.replaceChildren(rows)
  if(focused)list.querySelector(`[data-tree-key="${CSS.escape(focused)}"]`)?.focus({preventScroll:true})
 }

 return {render,reset(root){expanded.clear();if(root)expanded.add(root);lastSelected=undefined}}
}
