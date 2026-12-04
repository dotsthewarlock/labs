// Local deterministic QR detection. Never logs or transmits decoded values.
import {inspect,MAX_FILES,MAX_BYTES} from './core.js?v=20261203-bfc-r11';
const pause=()=>new Promise(r=>setTimeout(r,0));
// Edge-aligned 50% overlap avoids splitting codes across the original sparse grid.
const TILE=768, STEP=384, LIMIT=120000;
function anchors(length){
 const end=Math.max(0,length-TILE),out=[];
 for(let p=0;p<end;p+=STEP)out.push(p);
 out.push(end);return out;
}
export async function detector(){
 let native=null;
 try{if(globalThis.BarcodeDetector&&(await BarcodeDetector.getSupportedFormats()).includes('qr_code'))native=new BarcodeDetector({formats:['qr_code']})}catch{}
 if(!native&&typeof globalThis.jsQR!=='function')throw Error('No QR decoder available');
 return native;
}
function box(points){return {x:Math.min(...points.map(p=>p.x)),y:Math.min(...points.map(p=>p.y)),r:Math.max(...points.map(p=>p.x)),b:Math.max(...points.map(p=>p.y))}}
async function detect(canvas,native){
 if(native)try{const out=await native.detect(canvas);const valid=out.filter(d=>d.rawValue&&d.cornerPoints?.length===4).map(d=>({value:d.rawValue,points:d.cornerPoints}));if(valid.length)return valid}catch{}
 const ctx=canvas.getContext('2d',{willReadFrequently:true}),data=ctx.getImageData(0,0,canvas.width,canvas.height);
 const result=globalThis.jsQR?.(data.data,data.width,data.height,{inversionAttempts:'attemptBoth'});
 if(!result?.data)return [];
 const l=result.location;return [{value:result.data,points:[l.topLeftCorner,l.topRightCorner,l.bottomRightCorner,l.bottomLeftCorner]}];
}
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function png(c){return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Crop failed')),'image/png'))}
export async function extract(file,native,signal,progress=()=>{}){
 const source=await inspect(file),im=await createImageBitmap(source.blob),deadline=performance.now()+LIMIT;
 const found=new Map(),warnings=[];let tiles=0,detected=0;
 const guard=()=>{if(signal.aborted)throw Error('Scan cancelled');if(performance.now()>deadline)throw Error('Scan time limit reached')};
 const tile=canvas(1,1);
 try{
  for(const y of anchors(im.height)){
   for(const x of anchors(im.width)){
    guard();tile.width=Math.min(TILE,im.width-x);tile.height=Math.min(TILE,im.height-y);
    if(tile.width<21||tile.height<21)continue;
    const ctx=tile.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,tile.width,tile.height);ctx.drawImage(im,x,y,tile.width,tile.height,0,0,tile.width,tile.height);
    for(let pass=0;pass<16;pass++){
     guard();const results=await detect(tile,native);if(!results.length)break;
     let masked=false;
     for(const d of results){
      guard();const b=box(d.points);if(!Object.values(b).every(Number.isFinite)||b.r<=b.x||b.b<=b.y)continue;
      const p={x:b.x+x,y:b.y+y,r:b.r+x,b:b.b+y},w=p.r-p.x,h=p.b-p.y;
      const margin=Math.ceil(Math.max(w,h)*0.20),left=Math.floor(p.x)-margin,top=Math.floor(p.y)-margin,right=Math.ceil(p.r)+margin,bottom=Math.ceil(p.b)+margin;
      if(p.x>=0&&p.y>=0&&p.r<=im.width&&p.b<=im.height){
       detected++;
       if(!found.has(d.value)){
        const crop=canvas(right-left,bottom-top);try{
         const c=crop.getContext('2d',{willReadFrequently:true});c.fillStyle='#fff';c.fillRect(0,0,crop.width,crop.height);
         const sx=Math.max(0,left),sy=Math.max(0,top),ex=Math.min(im.width,right),ey=Math.min(im.height,bottom);
         c.drawImage(im,sx,sy,ex-sx,ey-sy,sx-left,sy-top,ex-sx,ey-sy);
         const check=await detect(crop,native);
         if(check.some(q=>q.value===d.value)){
          const blob=await png(crop),f=await inspect(new File([blob],'QR image.png',{type:'image/png'}));
          if(found.size>=MAX_FILES||Array.from(found.values()).reduce((n,q)=>n+q.size,0)+f.size>MAX_BYTES)throw Error('QR output limit reached');
          found.set(d.value,{...f,payload:d.value,x:p.x,y:p.y});
         }else warnings.push(d.value);
        }finally{crop.width=crop.height=0}
       }
      }
      // Mask only the detected symbol within this temporary tile; original remains untouched.
      ctx.fillStyle='#fff';ctx.fillRect(Math.floor(b.x)-2,Math.floor(b.y)-2,Math.ceil(w)+4,Math.ceil(h)+4);masked=true;
     }
     if(!masked)break;await pause();
    }
    progress(++tiles);await pause();
   }
  }
 }finally{im.close();tile.width=tile.height=0}
 const rows=[...found.values()].sort((a,b)=>a.y-b.y||a.x-b.x),ordered=[];
 while(rows.length){const first=rows.shift(),band=[first];while(rows.length&&rows[0].y-first.y<=Math.min(first.height,rows[0].height)*0.25)band.push(rows.shift());band.sort((a,b)=>a.x-b.x);ordered.push(...band)}
 return {files:ordered,unverified:new Set(warnings.filter(v=>!found.has(v))).size,detected};
}
