// Local verified reconstruction; no payload logging, persistence, or network.
import {qrcode} from './vendor/qrcode.mjs?v=2.0.4';
const levels=['L','M','Q','H'];
const modes={numeric:'Numeric',alphanumeric:'Alphanumeric',byte:'Byte'};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const chars=b=>String.fromCharCode(...b);
function metadata(d){
 if(!d||!Number.isInteger(d.version)||d.version<1||d.version>40||!Number.isInteger(d.errorCorrectionLevel)||!levels[d.errorCorrectionLevel]||!Array.isArray(d.binaryData)||!Array.isArray(d.chunks)||!d.chunks.length||!d.binaryData.length||d.binaryData.length>2953)throw Error('Unsupported or incomplete QR metadata');
 if(!d.binaryData.every(b=>Number.isInteger(b)&&b>=32&&b<=126)||chars(d.binaryData)!==d.data)throw Error('Unsupported non-ASCII QR data');
 const segments=d.chunks.map(c=>{
  if(!Object.hasOwn(modes,c.type)||typeof c.text!=='string'||!c.text.length)throw Error('Unsupported QR segment');
  if(c.type==='numeric'&&!/^[0-9]+$/.test(c.text))throw Error('Invalid numeric QR segment');
  if(c.type==='alphanumeric'&&!/^[0-9A-Z $%*+./:-]+$/.test(c.text))throw Error('Invalid alphanumeric QR segment');
  if(c.type==='byte'&&(!Array.isArray(c.bytes)||!equal(c.bytes,Array.from(c.text,c=>c.charCodeAt(0)))))throw Error('QR byte segment mismatch');
  return [c.type,c.text];
 });
 if(segments.map(s=>s[1]).join('')!==d.data)throw Error('QR segment data mismatch');
 return {version:d.version,level:d.errorCorrectionLevel,bytes:d.binaryData,segments};
}
export function raster(matrix,scale=6){
 const n=matrix.length,w=(n+8)*scale,pixels=new Uint8ClampedArray(w*w*4).fill(255);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(matrix[y][x]){
  for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){const p=(((y+4)*scale+dy)*w+(x+4)*scale+dx)*4;pixels[p]=pixels[p+1]=pixels[p+2]=0}
 }
 return {pixels,width:w,height:w};
}
export function reconstruct(source,expected,decode){
 const original=metadata(source);
 if(source.data!==expected)throw Error('Source payload disagreement');
 const q=qrcode(original.version,levels[original.level]);
 for(const [mode,value] of original.segments)q.addData(value,modes[mode]);
 q.make();const n=q.getModuleCount();
 if(n!==17+4*original.version)throw Error('QR version mismatch');
 const matrix=Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>q.isDark(y,x)));
 const {pixels,width,height}=raster(matrix);
 const after=metadata(decode(pixels,width,height,{inversionAttempts:'attemptBoth'}));
 if(!equal(original,after))throw Error('QR round-trip verification failed');
 return matrix;
}
// ASCII-only PDF 1.4 with vector rectangles, no image XObjects or payload metadata.
export function vectorPdf(matrices){
 if(!matrices.length||matrices.length>100)throw Error('Invalid vector page count');
 let body='%PDF-1.4\n';const offsets=[0];
 const obj=(n,s)=>{offsets[n]=body.length;body+=n+' 0 obj\n'+s+'\nendobj\n'};
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Count '+matrices.length+' /Kids ['+matrices.map((_,i)=>(3+i*2)+' 0 R').join(' ')+'] >>');
 for(const [i,matrix] of matrices.entries()){
  const n=matrix.length;
  if(n<21||n>177||(n-17)%4||matrix.some(row=>row.length!==n||row.some(v=>typeof v!=='boolean')))throw Error('Invalid QR matrix');
  const step=Math.min(12,Math.floor(480/(n+8))),size=(n+8)*step,left=(612-size)/2,top=(792-size)/2;
  let stream='1 g\n0 0 612 792 re f\n0 g\n';
  for(let y=0;y<n;y++)for(let x=0;x<n;){if(!matrix[y][x]){x++;continue}const begin=x;while(x<n&&matrix[y][x])x++;
   stream+=[left+(begin+4)*step,top+(n-y+3)*step,(x-begin)*step,step].join(' ')+' re f\n';
  }
  const page=3+i*2;
  obj(page,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> /Contents '+(page+1)+' 0 R >>');
  obj(page+1,'<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
  if(body.length>100*1024*1024)throw Error('PDF exceeds size limit');
 }
 const start=body.length;body+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n';
 for(const offset of offsets.slice(1))body+=String(offset).padStart(10,'0')+' 00000 n \n';
 return body+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
}
export async function buildVectorPdf(files,progress=()=>{}){
 const matrices=[];
 for(const [i,file] of files.entries()){
  progress(i+1,files.length);const im=await createImageBitmap(file.blob);const c=document.createElement('canvas');
  try{c.width=im.width;c.height=im.height;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0);const pixels=ctx.getImageData(0,0,c.width,c.height);
   const source=globalThis.jsQR(pixels.data,c.width,c.height,{inversionAttempts:'attemptBoth'});
   matrices.push(reconstruct(source,file.payload,globalThis.jsQR));
  }catch{throw Error('QR '+(i+1)+' could not be reconstructed with exact supported encoding. Use original crop export.')}
  finally{im.close();c.width=c.height=0}
  await new Promise(r=>setTimeout(r,0));
 }
 return new Blob([vectorPdf(matrices)],{type:'application/pdf'});
}
