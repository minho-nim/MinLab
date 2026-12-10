// Folder navigation stays inside the connected workspace. Eligibility is checked again on confirmation.
import {matchesName} from './name-search.js'

export function browseDestination({dialog,list,search,count,model,getTargets,initial,choose,busy}){
  const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text})
  const button=(text,action)=>{
    const b=make('button',text);b.type='button';b.onclick=action;return b
  }
  const toolbar=make('nav',''), address=make('span',''), footer=make('div','')
  toolbar.className='destination-address';footer.className='destination-footer'
  const up=button('↑',()=>openFolder(parent()))
  up.title='상위 폴더';up.setAttribute('aria-label',up.title)
  toolbar.append(up,address);search.before(toolbar)
  const confirm=button('폴더 선택',()=>{
    if(!busy()&&getTargets().some(t=>t.id===selection))choose(selection)
  })
  confirm.className='confirm-folder primary';footer.append(confirm);list.after(footer)
  const shortcuts=make('select','')
  shortcuts.setAttribute('aria-label','빠른 이동')
  shortcuts.add(new Option('빠른 이동',''))
  for(const target of getTargets().filter(n=>n.pinned||n.recent||n.current)){
    shortcuts.add(new Option((target.pinned?'고정':target.current?'현재':'최근')+' · '+target.label,target.id))
  }
  if(shortcuts.length>1)toolbar.append(shortcuts)
  shortcuts.onchange=()=>{
    const folder=model.folders().find(n=>n.id===shortcuts.value)
    shortcuts.value='';void openFolder(folder)
  }
  let location=null,selection=null,version=0,result={},pending=false
  const partsKey=parts=>JSON.stringify(parts)
  function parent(){
    if(!location?.parts.length)return null
    const path=partsKey(location.parts.slice(0,-1))
    return model.folders().find(n=>partsKey(n.parts)===path)
  }
  function updateSelection(){
    confirm.disabled=busy()||!getTargets().some(n=>n.id===selection)
    for(const row of list.querySelectorAll('.destination-result'))row.setAttribute('aria-pressed',String(row.dataset.id===selection))
  }
  async function openFolder(folder){
    if(!folder)return
    const request=++version
    location=folder;selection=folder.id;search.value='';pending=true;result={}
    render()
    try{const page=await model.read(folder.id);if(version===request)result=page}
    catch{if(version===request)result={error:true}}
    if(version===request){pending=false;render()}
  }
  function render(){
    const q=search.value.trim(),nodes=model.folders()
    const children=nodes.filter(n=>q?matchesName(n.path,q):location&&n.parts.length===location.parts.length+1&&location.parts.every((v,i)=>n.parts[i]===v))
    children.sort((a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true}))
    address.replaceChildren();address.title=location?.path||''
    if(location){
      const ancestors=new Map(nodes.map(n=>[partsKey(n.parts),n]))
      for(let depth=0;depth<=location.parts.length;depth++){
        const folder=ancestors.get(partsKey(location.parts.slice(0,depth)))
        if(!folder)continue
        if(depth)address.append(' › ')
        address.append(button(folder.name,()=>openFolder(folder)))
      }
    }
    up.disabled=!location?.parts.length
    count.textContent=q?'불러온 폴더 검색 결과 '+children.length+'개':'이름'
    list.replaceChildren()
    for(const node of children){
      const row=button(node.name,()=>{selection=node.id;updateSelection()})
      row.className='destination-result explorer-folder';row.dataset.id=node.id;row.title=node.path
      row.ondblclick=()=>openFolder(node)
      row.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();openFolder(node)}}
      if(q)row.append(make('small',node.path))
      list.append(row)
    }
    if(!children.length)list.append(make('p',pending?'폴더를 읽는 중…':result.error?'이 폴더를 읽지 못했어요.':q?'일치하는 폴더가 없어요.':'하위 폴더가 없어요.'))
    if(!q&&!pending&&(result.more||result.error))list.append(button(result.error?'다시 읽기':'더 불러오기',()=>openFolder(location)))
    updateSelection()
  }
  const nodes=model.folders()
  void openFolder(nodes.find(n=>n.id===initial)||nodes.find(n=>!n.parts.length))
  return {render,searchChanged(){selection=search.value.trim()?null:location?.id;render()},dispose(){version++;toolbar.remove();footer.remove()}}
}
