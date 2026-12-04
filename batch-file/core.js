export const MAX_FILES=100, MAX_BYTES=100*1024*1024, MAX_FILE=25*1024*1024, MAX_PIXELS=16000000;
export function parse(text){
 const found=[...text.matchAll(/https?:\/\/[^\s<>"'`]+/gi)], seen=new Set(), urls=[];let invalid=0;
 for(const match of found){let raw=match[0];
  // Remove a wrapping closing delimiter only when the opening delimiter is outside the URL.
  const closing={'(':')','[':']','{':'}'}[text[match.index-1]];if(closing&&raw.endsWith(closing))raw=raw.slice(0,-1);
  try{const u=new URL(raw);if(!['http:','https:'].includes(u.protocol)||!u.hostname||u.username||u.password)throw Error();if(!seen.has(raw)){seen.add(raw);urls.push(raw)}}catch{invalid++}
 }
 return {detected:found.length,invalid,urls};
}
export function mask(raw){return new URL(raw).host+' / …'}
export function typeOf(a){
 if(a.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>a[i]===v))return 'image/png';
 if(a.length>=3&&a[0]===255&&a[1]===216&&a[2]===255)return 'image/jpeg';
 if(a.length>=12&&String.fromCharCode(...a.slice(0,4))==='RIFF'&&String.fromCharCode(...a.slice(8,12))==='WEBP')return 'image/webp';
 return '';
}
export async function inspect(file){
 if(!file.size||file.size>MAX_FILE)throw Error('Empty or exceeds 25 MB');
 const data=await file.arrayBuffer(), mime=typeOf(new Uint8Array(data,0,Math.min(12,data.byteLength)));
 if(!mime)throw Error('Unsupported image format');
 const blob=new Blob([data],{type:mime});let bitmap;
 try{bitmap=await createImageBitmap(blob);const {width,height}=bitmap;if(!width||!height||width*height>MAX_PIXELS)throw Error('Image exceeds dimension limit');
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('');
  return {name:file.name,size:file.size,mime,width,height,sha256,blob};
 }finally{bitmap?.close()}
}
export function validate(files,expected){const unique=new Set(files.map(f=>f.sha256)).size;return {unique,duplicates:files.length-unique,mismatch:expected>0&&files.length!==expected}}
const enc=new TextEncoder();
// Narrow PDF 1.4 writer: one lossless RGB image XObject per Letter page, no metadata.
export async function pdf(files,progress=()=>{}){
 if(!files.length||files.length>MAX_FILES)throw Error('Invalid page count');
 const chunks=[],offsets=[0];let length=0;
 function add(x){const b=typeof x==='string'?enc.encode(x):x;chunks.push(b);length+=b.byteLength}
 function obj(n,body,stream){offsets[n]=length;add(n+' 0 obj\n'+body);if(stream){add('\nstream\n');add(stream);add('\nendstream')}add('\nendobj\n')}
 add('%PDF-1.4\n');add(new Uint8Array([37,226,227,207,211,10]));obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Count '+files.length+' /Kids ['+files.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 for(let i=0;i<files.length;i++){
  progress(i+1,files.length);const f=files[i],im=await createImageBitmap(f.blob),canvas=document.createElement('canvas');
  let compressed;try{canvas.width=im.width;canvas.height=im.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,im.width,im.height);ctx.drawImage(im,0,0);const rgba=ctx.getImageData(0,0,im.width,im.height).data,rgb=new Uint8Array(im.width*im.height*3);for(let a=0,b=0;a<rgba.length;a+=4){rgb[b++]=rgba[a];rgb[b++]=rgba[a+1];rgb[b++]=rgba[a+2]}compressed=new Uint8Array(await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());}finally{im.close();canvas.width=canvas.height=0}
  const n=3+i*3, scale=Math.min(540/f.width,720/f.height),w=f.width*scale,h=f.height*scale,cmd=enc.encode('q\n'+[w,0,0,h,(612-w)/2,(792-h)/2].map(v=>v.toFixed(4)).join(' ')+' cm\n/Im0 Do\nQ\n');
  obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 '+(n+2)+' 0 R >> >> /Contents '+(n+1)+' 0 R >>');
  obj(n+1,'<< /Length '+cmd.length+' >>',cmd);obj(n+2,'<< /Type /XObject /Subtype /Image /Width '+f.width+' /Height '+f.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Interpolate false /Filter /FlateDecode /Length '+compressed.length+' >>',compressed);
  if(length>MAX_BYTES)throw Error('PDF exceeds 100 MB; export fewer images');
 }
 const start=length;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');for(const off of offsets.slice(1))add(String(off).padStart(10,'0')+' 00000 n \n');add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');return new Blob(chunks,{type:'application/pdf'});
}
