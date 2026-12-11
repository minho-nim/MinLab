import {BASE} from './base.js';
const NS='http://schemas.openxmlformats.org';
// XML 1.0 forbids control characters even inside escaped text.
const clean=s=>String(s ?? '').replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,'');
const esc=s=>clean(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const emu=x=>Math.round(x*914400);
// Conservative line estimate; reduce font size before producing overflowing text.
function fittedSize(value,w,h,preferred){
 for(let size=preferred;size>=9;size--){
  const capacity=Math.max(1,(w*72-14)/size);let lines=0;
  for(const paragraph of String(value).split('\n')){let used=0;lines++;for(const char of paragraph){const width=char.charCodeAt(0)>255?1:.58;if(used+width>capacity){lines++;used=0;}used+=width;}}
  if(lines*size*1.22<=h*72-7)return size;
 }
 throw new RangeError('텍스트가 슬라이드 칸보다 깁니다. 내용을 줄여주세요.');
}
function text(id,value,x,y,w,h,size=18,color='243A36',align='l'){
 value=clean(value);size=fittedSize(value,w,h,size);
 return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr><a:lstStyle/>${String(value).split('\n').map(line=>`<a:p><a:pPr algn="${align}"/><a:r><a:rPr lang="ko-KR" sz="${size*100}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Arial"/><a:ea typeface="맑은 고딕"/></a:rPr><a:t>${esc(line)}</a:t></a:r><a:endParaRPr lang="ko-KR"/></a:p>`).join('')}</p:txBody></p:sp>`;
}
function pic(id,rid,x,y,w,h){return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Photo ${id}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;}
/** Creates native editable PowerPoint text boxes and separate pictures. JSZip is supplied by the host. */
export async function createPresentation({title='Photo report',description='',photos=[]},JSZip=globalThis.JSZip){
 if(!JSZip)throw new Error('JSZip을 불러오세요.');
 if(!Array.isArray(photos))throw new TypeError('photos는 배열이어야 합니다.');
 if(photos.length>3)throw new RangeError('한 슬라이드에는 사진을 최대 3장 넣을 수 있습니다.');
 title=clean(title);description=clean(description);
 if(title.length>120 || description.length>1000)throw new RangeError('제목은 120자, 설명은 1000자 이내로 입력하세요.');
 const zip=await JSZip.loadAsync(BASE,{base64:true});
 let shapes=text(2,title,.65,.48,12, .7,30)+text(3,description,.65,1.3,12,1.1,16);
 let rels=`<Relationship Id="rId1" Type="${NS}/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout7.xml"/>`;
 const selected=photos,w=selected.length===1?5.2:3.6,h=3.7,total=selected.length*w+Math.max(0,selected.length-1)*.45,start=(13.333333-total)/2;
 for(let i=0;i<selected.length;i++){
  const p=selected[i];if(!p || typeof p.data!=='string')throw new TypeError('사진 데이터가 필요합니다.');if(clean(p.caption).length>100)throw new RangeError('사진 제목은 100자 이내로 입력하세요.');const rid='rId'+(i+2),path=`ppt/media/photo${i+1}.png`;
  if(!/^data:image\/png;base64,/.test(p.data))throw new Error('사진은 PNG data URL이어야 합니다.');
  zip.file(path,p.data.split(',')[1],{base64:true});
  rels+=`<Relationship Id="${rid}" Type="${NS}/officeDocument/2006/relationships/image" Target="../media/photo${i+1}.png"/>`;
  const image=new Image();image.src=p.data;await image.decode();const ratio=Math.min(w/image.naturalWidth,h/image.naturalHeight),pw=image.naturalWidth*ratio,ph=image.naturalHeight*ratio;
  shapes+=pic(10+i,rid,start+i*(w+.45)+(w-pw)/2,2.65+(h-ph)/2,pw,ph)+text(20+i,clean(p.caption)||`Photo ${i+1}`,start+i*(w+.45),6.45,w,.45,14,'243A36','ctr');
 }
 const tree='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
 zip.file('ppt/slides/slide1.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="${NS}/drawingml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships" xmlns:p="${NS}/presentationml/2006/main"><p:cSld><p:spTree>${tree}${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
 zip.file('ppt/slides/_rels/slide1.xml.rels',`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${NS}/package/2006/relationships">${rels}</Relationships>`);
 let ct=await zip.file('[Content_Types].xml').async('string');if(!ct.includes('Extension="png"'))ct=ct.replace('</Types>','<Default Extension="png" ContentType="image/png"/></Types>');zip.file('[Content_Types].xml',ct);
 return zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',compression:'DEFLATE'});
}
/** Inspect referenced slides, rather than counting orphan XML files in the ZIP. */
export async function inspectPresentation(file, JSZip=globalThis.JSZip) {
 if(!JSZip)throw new Error('JSZip을 불러오세요.');
 const z=await JSZip.loadAsync(file);
 const parse=async path=>{
  if(!z.file(path))throw new Error('PPTX 필수 파일이 없습니다.');
  const doc=new DOMParser().parseFromString(await z.file(path).async('string'),'application/xml');
  if(doc.querySelector('parsererror'))throw new Error('PPTX XML을 읽을 수 없습니다.');
  return doc;
 };
 const ct=await parse('[Content_Types].xml');
 const type=[...ct.getElementsByTagNameNS('*','Override')].find(e=>e.getAttribute('PartName')==='/ppt/presentation.xml');
 if(type?.getAttribute('ContentType')!=='application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml')throw new Error('일반 PPTX 프레젠테이션이 아닙니다.');
 const main=await parse('ppt/presentation.xml'),rels=await parse('ppt/_rels/presentation.xml.rels');
 const map=new Map([...rels.getElementsByTagNameNS('*','Relationship')].map(e=>[e.getAttribute('Id'),e]));
 const slideIds=[...main.getElementsByTagNameNS(NS+'/presentationml/2006/main','sldId')];
 for(const id of slideIds){
  const rel=map.get(id.getAttributeNS(NS+'/officeDocument/2006/relationships','id'));
  if(!rel || rel.getAttribute('TargetMode')==='External' || !rel.getAttribute('Type').endsWith('/slide'))throw new Error('슬라이드 연결 정보가 올바르지 않습니다.');
  const path=new URL(rel.getAttribute('Target'),'https://package.local/ppt/').pathname.slice(1);
  if(!z.file(path))throw new Error('연결된 슬라이드 파일이 없습니다.');
 }
 const defaults=new Map([...ct.getElementsByTagNameNS('*','Default')].map(e=>[e.getAttribute('Extension').toLowerCase(),e.getAttribute('ContentType')]));
 const overrides=new Map([...ct.getElementsByTagNameNS('*','Override')].map(e=>[e.getAttribute('PartName').slice(1),e.getAttribute('ContentType')]));
 const images=Object.values(z.files).filter(x=>!x.dir && /^ppt\/media\/[^/]+$/.test(x.name) && (overrides.get(x.name)||defaults.get(x.name.split('.').pop().toLowerCase())||'').startsWith('image/')).length;
 return {slides:slideIds.length,images};
}
export function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
