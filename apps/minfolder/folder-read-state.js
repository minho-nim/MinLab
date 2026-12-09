// A slow read stays local to its folder; this never cancels or duplicates filesystem I/O.
export function observeFolderRead(node,refresh,current=()=>true){
 node.readSlow=false
 const timer=setTimeout(()=>{if(current()){node.readSlow=true;refresh()}},750)
 return ()=>{clearTimeout(timer);node.readSlow=false}
}
export function folderReadBadge(card,{loading=false,slow=false,error='',retry,busy=false}){
 card.setAttribute('aria-busy',String(loading))
 if(!loading&&!error)return
 const label=document.createElement('small');label.className='folder-read-state'
 label.setAttribute('role','status')
 label.textContent=loading?(slow?'응답 대기 중':'읽는 중'):'연결 확인 필요'
 label.title=(!loading&&error)|| (slow?'이 폴더의 응답을 기다려요. 다른 폴더는 계속 탐색할 수 있어요.':'폴더 목록을 읽고 있어요.')
 card.append(label)
 if(error&&!loading&&retry){const b=document.createElement('button');b.type='button';b.className='folder-retry';b.textContent='다시 읽기';b.setAttribute('aria-label','이 폴더 다시 읽기');b.disabled=busy;b.onclick=retry;card.append(b)}
}
