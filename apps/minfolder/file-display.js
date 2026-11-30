export function fileType(name){const ext=name.split('.').at(-1).toLowerCase();return ({doc:'DOC',docx:'DOC',xls:'XLS',xlsx:'XLS',ppt:'PPT',pptx:'PPT',pdf:'PDF',hwp:'HWP',hwpx:'HWP',txt:'TXT',csv:'CSV',png:'IMG',jpg:'IMG',jpeg:'IMG',zip:'ZIP'})[ext]??ext.slice(0,4).toUpperCase()}
// Browser documents open in a separate tab; active content and launchers are not opened.
export async function openWebFile(handle,{report=()=>{},valid=()=>true,open=()=>window.open('about:blank','_blank'),url=URL,schedule=setTimeout}={}){
 if(/\.(?:exe|msi|bat|cmd|com|ps1|vbs|vbe|js|jse|wsf|wsh|scr|pif|lnk|url|hta|html?|svg|mhtml|xhtml)$/i.test(handle.name)){report('이 형식은 앱에서 바로 열지 않아요. Windows 탐색기에서 확인해 주세요.');return false}
 const tab=open();if(!tab){report('파일 열기 창을 띄우지 못했어요. 브라우저의 팝업 설정을 확인해 주세요.');return false}
 try{tab.opener=null;const file=await handle.getFile();if(/^(?:text\/(?:html|javascript|xml)|application\/(?:xhtml\+xml|javascript|xml|xslt\+xml)|image\/svg\+xml)(?:;|$)/i.test(file.type)){tab.close();report('이 형식은 앱에서 바로 열지 않아요.');return false}if(!valid()){tab.close();return false}const object=url.createObjectURL(file);try{tab.location.replace(object)}finally{schedule(()=>url.revokeObjectURL(object),60000)}report('파일을 새 창에 열었어요. 문서 형식에 따라 브라우저에서 다운로드할 수 있어요.');return true}
 catch(e){tab.close();report('파일을 열지 못했어요. '+e.message);return false}
}
