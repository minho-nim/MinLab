// File selection and opening are separate actions in every browsing surface.
export function bindFileActivation(button,{select,open,available=()=>!button.disabled}){
 button.title=(button.title||button.textContent)+' · 한 번 클릭 선택 · 더블클릭 또는 Enter 열기'
 button.onclick=event=>{if(available()&&event.detail<2)select?.(event)}
 button.ondblclick=event=>{if(available()&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey)open?.()}
 button.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();if(available()&&!event.repeat)open?.()}}
}
export function markFile(button){
 const scope=button.closest('.folder-column-list,.destination-contents,.map-graph')
 for(const old of scope?.querySelectorAll('[data-file-highlight]')??[]){old.removeAttribute('data-file-highlight');old.setAttribute('aria-pressed','false')}
 button.dataset.fileHighlight='true';button.setAttribute('aria-pressed','true')
}
