import {PhotoEditor} from '../photo-editor/editor.js';
import {createPresentation,inspectPresentation,download} from '../ppt-tools/presentation.js';
const $=s=>document.querySelector(s),editor=new PhotoEditor();
const preview=$('#preview'),stage=$('#stage'),box=$('#cropBox');let cropping=false,uploadVersion=0;
function render(){editor.render(preview,{fit:$('#fit').value});$('#zoomValue').textContent=Math.round(editor.zoom*100)+'%';$('#zoom').value=editor.zoom*100;updateSlide();}
function updateSlide(){if($('#ppt').hidden)return;$('#slideTitle').textContent=$('#title').value;$('#slideDescription').textContent=$('#description').value;$('#slideCaption').textContent=$('#caption').value;if(editor.image)$('#slidePhoto').src=preview.toDataURL('image/png');}
function boxRender(){const c=editor.crop;Object.assign(box.style,{left:c.x*100+'%',top:c.y*100+'%',width:c.w*100+'%',height:c.h*100+'%'});}
function stopCrop(){cropping=false;box.hidden=true;$('#crop').textContent='자르기';$('#hint').textContent='원본을 보존하며 편집합니다. 이미지를 끌어 넣거나 붙여넣어도 됩니다.';}
async function load(file){
 if(!file)return;
 if(!file.type.startsWith('image/')){$('#hint').textContent='이미지 파일을 선택하세요.';return;}
 const version=++uploadVersion;$('#hint').textContent='사진을 불러오는 중입니다.';$('#export').disabled=true;
 try{
  const url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
  if(version!==uploadVersion)return;
  if(!await editor.load(url) || version!==uploadVersion)return;
  $('#original').src=url;
  const ratio=editor.image.naturalWidth/editor.image.naturalHeight;
  stage.style.aspectRatio=String(ratio);stage.style.maxWidth=Math.min(520,420*ratio)+'px';
  stopCrop();render();
 }catch{if(version===uploadVersion)$('#hint').textContent='이 사진을 열 수 없습니다. JPG·PNG 사진을 선택하세요.';}
 finally{if(version===uploadVersion)$('#export').disabled=false;}
}
await editor.load('assets/sample.svg');$('#description').value=$('#description').value.replaceAll('\\n','\n');render();
$('#file').onchange=e=>{load(e.target.files[0]);e.target.value='';};$('#rotate').onclick=()=>{editor.rotate();render();};$('#reset').onclick=()=>{editor.reset();stopCrop();render();};$('#fit').onchange=render;$('#zoom').oninput=e=>{editor.zoom=Number(e.target.value)/100;render();};
$('#crop').onclick=()=>{cropping=!cropping;box.hidden=!cropping;$('#crop').textContent=cropping?'자르기 완료':'자르기';$('#hint').textContent=cropping?'모서리 손잡이를 끌어 범위를 조절하세요. 선택 영역 안을 끌면 이동합니다.':'원본을 보존하며 편집합니다.';if(cropping)boxRender();render();};
box.addEventListener('pointerdown',e=>{e.preventDefault();const start={x:e.clientX,y:e.clientY},c={...editor.crop},r=stage.getBoundingClientRect(),handle=e.target.dataset.h;box.setPointerCapture(e.pointerId);
 const move=ev=>{const dx=(ev.clientX-start.x)/r.width,dy=(ev.clientY-start.y)/r.height;let n={...c};if(!handle){n.x=Math.max(0,Math.min(1-c.w,c.x+dx));n.y=Math.max(0,Math.min(1-c.h,c.y+dy));}else{if(handle.includes('w')){n.x=Math.max(0,Math.min(c.x+c.w-.05,c.x+dx));n.w=c.x+c.w-n.x;}if(handle.includes('e'))n.w=Math.max(.05,Math.min(1-c.x,c.w+dx));if(handle.includes('n')){n.y=Math.max(0,Math.min(c.y+c.h-.05,c.y+dy));n.h=c.y+c.h-n.y;}if(handle.includes('s'))n.h=Math.max(.05,Math.min(1-c.y,c.h+dy));}editor.setCrop(n);boxRender();render();};
 const end=()=>{box.removeEventListener('pointermove',move);box.removeEventListener('pointerup',end);box.removeEventListener('pointercancel',end);};box.addEventListener('pointermove',move);box.addEventListener('pointerup',end);box.addEventListener('pointercancel',end);
});
for(const event of ['dragover','drop'])stage.addEventListener(event,e=>{e.preventDefault();if(event==='drop')load(e.dataTransfer.files[0]);});
document.addEventListener('paste',e=>{if(!$('#edit').hidden&&!/INPUT|TEXTAREA/.test(e.target.tagName)){const f=[...e.clipboardData.files].find(x=>x.type.startsWith('image/'));if(f){e.preventDefault();load(f);}}});
$('#savePhoto').onclick=()=>preview.toBlob(b=>download(b,'edited-photo.png'));
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t===b));$('#edit').hidden=b.dataset.tab!=='edit';$('#ppt').hidden=b.dataset.tab!=='ppt';updateSlide();});
for(const id of ['title','description','caption'])$('#'+id).addEventListener('input',updateSlide);
$('#export').onclick=async()=>{const b=$('#export');b.disabled=true;try{download(await createPresentation({title:$('#title').value,description:$('#description').value,photos:[{data:preview.toDataURL('image/png'),caption:$('#caption').value}]}),'photo-example.pptx');$('#status').textContent='PPT를 저장했습니다.';}catch(e){$('#status').textContent='출력 실패: '+e.message;}finally{b.disabled=false;}};
$('#inspect').onchange=async e=>{try{const x=await inspectPresentation(e.target.files[0]);$('#status').textContent=`슬라이드 ${x.slides}장 · 이미지 파일 ${x.images}개`;}catch{$('#status').textContent='PPTX 파일을 확인해 주세요.';}};
window.demo={editor,render,createPresentation};
