import {bindFileActivation} from './file-activation.js'
import {fileType} from './file-display.js'
import {folderReadBadge} from './folder-read-state.js'
import {matchesName} from './name-search.js'
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n}
const button=(text,run)=>{const b=el('button',text);b.type='button';b.onclick=run;return b}
const byName=new Intl.Collator('ko',{numeric:true,sensitivity:'base'})
const PAGE=100,RESULTS=200

// Both hosts supply their existing cache. Rendering and searching never read disk.
export function createColumnView({viewport,getData,select,load,query,compact=()=>false,details=()=>false,historyOffset,fileMetadata,decorateFolder,decorateFile,pickResult,selectFile,openFile}){
  const columnWidths=new Map()
  const pages=new Map();let lastPath='',lastLeft=0
  let sortKey='name',direction=1
  function typeName(item){
    if(item.kind==='directory')return '파일 폴더'
    const ext=item.entry.name.match(/\.([^.]+)$/)?.[1]
    return ext?ext.toUpperCase()+' 파일':'파일'
  }
  function compare(a,b){
    if(a.kind!==b.kind)return a.kind==='directory'?-1:1
    if(sortKey==='type')return byName.compare(typeName(a),typeName(b))*direction||byName.compare(a.entry.name,b.entry.name)
    if(sortKey!=='name'){
      const x=a.entry[sortKey],y=b.entry[sortKey]
      if(x==null&&y!=null)return 1
      if(y==null&&x!=null)return -1
      if(x!=null&&y!=null){
        const difference=Number(x)-Number(y)
        if(difference)return Math.sign(difference)*direction
      }
    }
    return byName.compare(a.entry.name,b.entry.name)*(sortKey==='name'?direction:1)
  }
  function makeHeader(node,busy){
    const header=el('div',undefined,'explorer-file-header')
    const fields=fileMetadata?[['name','이름'],['modified','수정한 날짜'],['type','유형'],['size','크기']]:[['name','이름']]
    for(const [key,label] of fields){
      const cell=el('div',undefined,'explorer-heading-cell')
      if(key!=='name')cell.classList.add(key==='size'?'explorer-file-size':key==='type'?'explorer-file-type':'explorer-file-date')
      const sort=button(label,()=>{
        direction=sortKey===key?-direction:['name','type'].includes(key)?1:-1
        sortKey=key;pages.set(node.id,0);render()
      })
      sort.disabled=busy;sort.dataset.focusKey='sort:'+key
      sort.setAttribute('aria-label',label+' 정렬')
      if(sortKey===key){sort.dataset.direction=direction===1?'▲':'▼';sort.setAttribute('aria-label',label+' 정렬 · '+(direction===1?'오름차순':'내림차순'))}
      cell.append(sort)
      if(fileMetadata&&key!=='size'){
        const grip=el('span',undefined,'explorer-column-grip')
        grip.title=label+' 열 너비 조절'
        grip.tabIndex=0
        grip.setAttribute('role','separator')
        grip.setAttribute('aria-orientation','vertical')
        grip.setAttribute('aria-label',grip.title)
        function resizer(){
          const cells=Array.from(header.children)
          const index=cells.indexOf(cell)
          const left=cell.getBoundingClientRect().width,right=cells[index+1].getBoundingClientRect().width
          const widths=['','--explorer-date-width','--explorer-type-width','--explorer-size-width']
          const minimums=[64,72,52,44]
          return distance=>{
            const delta=Math.max(minimums[index]-left,Math.min(distance,right-minimums[index+1]))
            if(index)viewport.style.setProperty(widths[index],(left+delta)+'px')
            viewport.style.setProperty(widths[index+1],(right-delta)+'px')
          }
        }
        grip.onkeydown=e=>{
          if(!['ArrowLeft','ArrowRight'].includes(e.key))return
          e.preventDefault();resizer()(e.key==='ArrowLeft'?-8:8)
        }
        grip.onpointerdown=e=>{
          if(e.button!==0)return
          e.preventDefault();grip.setPointerCapture(e.pointerId)
          const start=e.clientX,resize=resizer()
          grip.onpointermove=move=>resize(move.clientX-start)
          grip.onlostpointercapture=()=>{grip.onpointermove=null}
        }
        cell.append(grip)
      }
      header.append(cell)
    }
    return header
  }
  function addFolderDivider(column,node){
    const grip=el('span',undefined,'folder-column-divider')
    grip.tabIndex=0
    grip.title=node.name+' 열 너비 조절'
    grip.setAttribute('role','separator')
    grip.setAttribute('aria-label',grip.title)
    grip.setAttribute('aria-orientation','vertical')
    grip.setAttribute('aria-valuemin','80')
    function resize(width){
      const next=Math.max(80,Math.min(viewport.clientWidth,Math.round(width)))
      columnWidths.set(node.id,next)
      column.style.setProperty('--folder-column-width',next+'px')
      grip.setAttribute('aria-valuenow',String(next))
    }
    if(columnWidths.has(node.id))column.style.setProperty('--folder-column-width',columnWidths.get(node.id)+'px')
    grip.onfocus=()=>grip.setAttribute('aria-valuenow',String(column.offsetWidth))
    grip.onkeydown=event=>{
      if(!['ArrowLeft','ArrowRight'].includes(event.key))return
      event.preventDefault();resize(column.offsetWidth+(event.key==='ArrowLeft'?-12:12))
    }
    grip.onpointerdown=event=>{
      if(event.button!==0)return
      event.preventDefault();grip.focus({preventScroll:true});grip.setPointerCapture(event.pointerId)
      const start=event.clientX,width=column.getBoundingClientRect().width
      grip.onpointermove=move=>{if(move.pointerId===event.pointerId)resize(width+move.clientX-start)}
      grip.onlostpointercapture=()=>{grip.onpointermove=null}
    }
    column.append(grip)
  }
  function render(){
    const active=viewport.contains(document.activeElement)?document.activeElement.dataset.focusKey:null,priorColumns=viewport.querySelector('.folder-columns')
    if(priorColumns)lastLeft=priorColumns.scrollLeft
    const scrolls=new Map([...viewport.querySelectorAll('[data-column]')].map(n=>[n.dataset.column,n.scrollTop]))
    const {root,selected,nodes,busy}=getData(),q=query().trim(),singleFolder=compact(),showDetails=details()
    viewport.replaceChildren();viewport.classList.add('folder-explorer')
    if(!root){viewport.append(el('p',singleFolder?'연결한 폴더의 내용이 여기에 표시됩니다.':'폴더를 연결하면 상위·하위 폴더를 나란히 탐색할 수 있어요.','empty'));return}
    const current=nodes.get(selected)??root,chain=[]
    for(let n=current;n;n=nodes.get(n.parent))chain.unshift(n)
    const crumbs=el('nav',undefined,'folder-crumbs');crumbs.setAttribute('aria-label','탐색 위치');const navigation=el('div',undefined,'explorer-nav-actions')
    const parent=nodes.get(current.parent)
    for(const [label,symbol,act] of [['뒤로','←',historyOffset?.(-1)],['앞으로','→',historyOffset?.(1)],['상위 폴더','↑',parent&&(()=>select(parent.id))],['새로 고침','⟳',()=>load(current.id,true)]]){
      const control=button(symbol,act)
      control.title=label;control.setAttribute('aria-label',label);control.disabled=busy||!act
      navigation.append(control)
    }
    crumbs.append(navigation)
    if(singleFolder){
      crumbs.classList.add('folder-crumbs-compact');crumbs.title=current.path
      if(chain.length>1){
        const route=chain.slice(0,-1).map(node=>node.name).join(' › ')
        const prefix=el('span',route+' ›','explorer-path-prefix');prefix.title=route;crumbs.classList.add('has-parent');crumbs.append(prefix)
      }
    }else crumbs.append(el('small','탐색 위치 ·'))
    for(const [i,node] of (singleFolder?[current]:chain).entries()){
      if(i)crumbs.append(el('span','›'))
      const b=button(node.name,()=>select(node.id));b.disabled=busy;b.dataset.focusKey='crumb:'+node.id
      if(node.id===current.id){
        b.setAttribute('aria-current','location')
        if(singleFolder){b.dataset.folder=node.id;decorateFolder?.(b,node)}
      }
      crumbs.append(b)
    }
    viewport.append(crumbs)
    if(q){
      const results=el('div',undefined,'folder-search-results');results.setAttribute('aria-label','불러온 항목 검색 결과')
      let total=0,shown=0
      const add=(entry,parent,kind)=>{
        if(!matchesName(entry.name,q))return
        total++;if(shown>=RESULTS)return;shown++
        const row=button('',()=>pickResult({entry,parent,kind}));row.className='folder-result';row.disabled=busy
        row.dataset.focusKey='result:'+entry.id;row.append(el('span',kind==='directory'?'폴더':'파일','folder-kind'),el('strong',entry.name),el('small',parent.path))
        row.title='지도에서 위치 보기 · '+parent.path;const wrap=el('div',undefined,'folder-result-row');wrap.append(row);if(kind==='file'&&openFile){const launch=button('열기',()=>{if(!busy)void openFile({entry,parent,kind})});launch.disabled=busy;launch.className='column-file-open';launch.setAttribute('aria-label',entry.name+' 열기');wrap.append(launch)}results.append(wrap)
      }
      for(const node of nodes.values()){
        if(node.id!==root.id)add(node,nodes.get(node.parent)??root,'directory')
        for(const file of node.files)add(file,node,'file')
      }
      const summary=el('p',`불러온 이름에서 ${total}건 · 아직 펼치지 않은 폴더는 제외`,'folder-search-summary');summary.setAttribute('role','status');results.prepend(summary)
      if(!total)results.append(el('p','검색 결과가 없어요. 아직 펼치지 않은 폴더는 검색에 포함되지 않아요. 필요한 폴더를 열거나 검색어를 바꿔 주세요.','empty'))
      if(total>RESULTS)results.append(el('p',`앞의 ${RESULTS}건을 표시합니다. 검색어를 추가해 범위를 줄여 주세요.`,'empty'))
      viewport.append(results)
    }else{
      const columns=el('div',undefined,'folder-columns');columns.setAttribute('aria-label','탐색기')
      if(singleFolder)columns.classList.add('single-folder-columns')
      for(const node of singleFolder?[current]:chain){
        const col=el('section',undefined,'folder-column'),heading=el('h3',node.name);col.setAttribute('aria-label',node.name+' 폴더와 파일')
        const list=el('div',undefined,'folder-column-list');list.dataset.column=node.id
        const detailList=showDetails||!!fileMetadata&&node===current
        if(detailList){
          list.classList.toggle('with-metadata',!!fileMetadata)
          list.append(makeHeader(node,busy))
        }
        const folders=node.children.map(id=>nodes.get(id)).filter(Boolean),items=[...folders.map(entry=>({entry,kind:'directory'})),...node.files.map(entry=>({entry,kind:'file'}))],page=Math.min(pages.get(node.id)??0,Math.max(0,Math.ceil(items.length/PAGE)-1))
        if(detailList)items.sort(compare)
        for(const {entry:child,kind} of items.slice(page*PAGE,(page+1)*PAGE)){
          if(kind==='file'){
            const b=button('',()=>{});b.className='column-file';b.disabled=busy;b.title=child.name;b.dataset.focusKey='column-file:'+child.id;b.dataset.fileType=fileType(child.name)
            b.append(el('small',fileType(child.name),'file-type'),el('span',child.name))
            if(detailList&&fileMetadata){
              const {date,size}=fileMetadata(child)
              for(const [value,cls] of [[date,'explorer-file-date'],[typeName({entry:child,kind}),'explorer-file-type'],[size,'explorer-file-size']]){
                const cell=el('small',value,cls);cell.setAttribute('aria-hidden','true');b.append(cell)
              }
            }
            bindFileActivation(b,{select:()=>selectFile?.({entry:child,parent:node,kind}),open:()=>openFile?.({entry:child,parent:node,kind}),available:()=>!busy});decorateFile?.(b,child,node);list.append(b);continue
          }
          const b=button('',()=>select(child.id));b.className='column-folder';b.disabled=busy;b.title=child.path
          b.dataset.focusKey='column-folder:'+child.id;b.dataset.folder=child.id
          b.setAttribute('aria-pressed',String(chain.some(n=>n.id===child.id)))
          b.append(el('span','▱','folder-symbol'),el('span',child.name),el('span','›','folder-chevron'));if(detailList&&fileMetadata){
            b.lastChild.remove()
            b.append(el('small',fileMetadata(child).date,'explorer-file-date'),el('small','파일 폴더','explorer-file-type'),el('small','','explorer-file-size'))
          }
          decorateFolder?.(b,child);list.append(b)
        }
        if(node.error&&!node.loading)list.append(el('p','폴더를 읽지 못했어요. '+node.error,'empty'))
        else if(!items.length)list.append(el('p',node.loading||!node.loaded?'읽는 중…':'빈 폴더예요.','empty'))
        const controls=el('div',undefined,'column-pages')
        if(page>0)controls.append(button('이전',()=>{pages.set(node.id,page-1);render()}))
        if((page+1)*PAGE<items.length)controls.append(button('다음',()=>{pages.set(node.id,page+1);render()}))
        else if(!node.done&&!node.error){const more=button(node.loading?'읽는 중…':'다음 항목 불러오기',()=>load(node.id));more.disabled=busy||!!node.loading;controls.append(more)}
        for(const b of controls.querySelectorAll('button'))b.disabled=busy||!!node.loading
        if(singleFolder)heading.classList.add('sr')
        const readState=el('div',undefined,'column-read-status')
        folderReadBadge(readState,{loading:!!node.loading,slow:!!node.readSlow,error:node.error,retry:()=>load(node.id,true),busy})
        const retry=readState.querySelector('button')
        if(retry){retry.removeAttribute('aria-label');retry.dataset.focusKey='retry:'+node.id}
        col.append(heading,readState,list,el('p',`${folders.length}개 폴더 · ${node.files.length}개 파일${node.done?'':' · 일부만 읽음'}`,'column-count'),controls)
        if(!singleFolder&&node!==current)addFolderDivider(col,node)
        columns.append(col)
      }
      viewport.append(columns)
      for(const list of columns.querySelectorAll('[data-column]'))list.scrollTop=scrolls.get(list.dataset.column)??0
      const path=chain.map(n=>n.id).join('/')
      columns.scrollLeft=lastPath!==path?columns.scrollWidth:lastLeft
      lastPath=path
    }
    if(active)[...viewport.querySelectorAll('[data-focus-key]')].find(n=>n.dataset.focusKey===active)?.focus({preventScroll:true})
  }
  viewport.addEventListener('keydown',e=>{
    if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return
    const list=e.target.closest('.folder-column-list'),buttons=list&&[...list.querySelectorAll('.column-folder:not(:disabled),.column-file:not(:disabled)')]
    if(!buttons?.length)return
    const index=buttons.indexOf(document.activeElement);if(index<0)return
    e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,index+(e.key==='ArrowDown'?1:-1)))
    buttons[next].focus()
  })
  return {render,reset(){columnWidths.clear();pages.clear();lastPath='';lastLeft=0}}
}
