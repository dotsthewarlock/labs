import {$,el,button} from '../shared/ui.js?v=20261204-bfc-r14';
import {pdf,MAX_FILES,MAX_BYTES} from './core.js?v=20261204-bfc-r13';
import {detector,extract} from './qr.js?v=20261204-bfc-r13';
import {toast} from './snackbar.js?v=20261204-bfc-r14b';
import {buildVectorPdf} from './vector.js?v=20261204-bfc-r14b';
let files=[],issues=[],active=null,busy=false,saveURL=null,exported=new Set(),sourceBytes=0,sourceCount=0;
const status=t=>{$('qrStatus').textContent=t};
const expected=()=>{const n=Number($('expected').value);return Number.isInteger(n)&&n>=1&&n<=MAX_FILES?n:0};
const matched=()=>expected()>0&&files.length===expected()&&!issues.length;
const warn=()=>{const n=expected();return [n&&files.length!==n?files.length+' of '+n+' expected QR codes available.':'',issues.length?'Review scan notices.':''].filter(Boolean).join(' ')};
const key=()=>JSON.stringify(files.map(f=>f.sha256));
function render(){
 $('screens').disabled=busy;$('expected').disabled=busy;$('autoQr').disabled=busy;$('clearQr').disabled=busy;$('cancelQr').hidden=!active;
 $('qrCount').textContent=files.length+' unique · '+files.length+' verified'+(expected()?' / '+expected()+' expected':' · expected count unknown')+(issues.length?' · '+issues.join('; '):'');
 $('exportQr').disabled=busy||!files.length;$('vectorQr').disabled=busy||!files.length;
 $('exportQr').textContent='Export original crop PDF'+(files.length?' · '+files.length+' pages':'');$('vectorQr').textContent='Export clean vector PDF'+(files.length?' · '+files.length+' pages':'');
 $('qrFiles').replaceChildren();files.forEach((f,i)=>{const li=el('li'),im=el('img');im.src=f.preview;im.alt='Verified QR '+(i+1);li.append(im,el('strong','',String(i+1).padStart(2,'0')+' · Verified'));const row=el('div','row');for(const [label,d] of [['↑',-1],['↓',1]]){const b=button(label,()=>{[files[i],files[i+d]]=[files[i+d],files[i]];changed()});b.disabled=busy||i+d<0||i+d>=files.length;b.setAttribute('aria-label','Move QR '+(i+1)+(d<0?' up':' down'));row.append(b)}const rm=button('×',()=>{URL.revokeObjectURL(f.preview);files.splice(i,1);changed()});rm.disabled=busy;rm.setAttribute('aria-label','Remove QR '+(i+1));row.append(rm);li.append(row);$('qrFiles').append(li)});
}
function changed(){if(saveURL)URL.revokeObjectURL(saveURL);saveURL=null;$('saveQr').hidden=true;$('saveQr').removeAttribute('href');render()}
async function output(automatic=false,vector=false){
 if(busy||$('exportQr').disabled||(automatic&&(!matched()||exported.has(key()))))return;
 const k=key();busy=true;render();try{const blob=await (vector?buildVectorPdf:pdf)(files,(i,n)=>status('Preparing '+(vector?'verified vector ':'')+'page '+i+' / '+n));if(saveURL)URL.revokeObjectURL(saveURL);saveURL=URL.createObjectURL(blob);const a=$('saveQr');a.href=saveURL;a.download=vector?'qr-vector.pdf':'qr-batch.pdf';a.hidden=false;a.click();if(!vector)exported.add(k);status((vector?'Verified vector PDF':'PDF')+' prepared: '+files.length+' pages. Use Save prepared PDF again if necessary.')}catch(e){status(vector?(e.message||'Vector reconstruction failed; use original crops.'):'PDF preparation failed. Verified images retained.');if(vector)toast('Vector export unavailable. Original crops retained.')}finally{busy=false;render()}
}
async function ingest(incoming){
 if(busy||!incoming.length)return;busy=true;active=new AbortController();changed();
 try{
  const native=await detector();$('decoderStatus').textContent=native?'Native detector with local fallback':'Local jsQR detector';
  for(const [i,file] of incoming.entries()){
   if(active.signal.aborted){issues.push('Scan cancelled');break}
   if(sourceCount>=MAX_FILES||sourceBytes+file.size>MAX_BYTES){issues.push('Screenshot session limit reached');break}
   sourceCount++;sourceBytes+=file.size;
   try{
    const result=await extract(file,native,active.signal,n=>status('Screenshot '+(i+1)+' / '+incoming.length+' · scanned '+n+' regions'));
    if(!result.files.length)issues.push('Screenshot '+(i+1)+': no verified QR codes');
    if(result.unverified)issues.push(result.unverified+' crop(s) could not be verified');
    for(const f of result.files){if(files.some(q=>q.payload===f.payload))continue;
     if(files.length>=MAX_FILES||files.reduce((n,q)=>n+q.size,0)+f.size>MAX_BYTES){issues.push('QR output limit reached');break}
     f.preview=URL.createObjectURL(f.blob);files.push(f);
    }
   }catch(e){issues.push(active.signal.aborted?'Scan cancelled':'Screenshot '+(i+1)+': '+(['Scan time limit reached','QR output limit reached','Unsupported image format','Empty or exceeds 25 MB','Image exceeds dimension limit'].includes(e.message)?e.message:'could not complete scan'));if(active.signal.aborted)break}
   render();
  }
 }catch{issues.push('QR decoder unavailable')}finally{busy=false;active=null;changed()}
 status(files.length+' verified QR image(s). '+(matched()?'Expected count matched.':'Review completeness before export.'));
 if(warn())toast(warn());if($('autoQr').checked&&matched())await output(true);
}
$('screens').onchange=()=>{const incoming=Array.from($('screens').files);$('screens').value='';ingest(incoming)};
$('expected').oninput=()=>{changed();if(files.length)toast(warn())};$('exportQr').onclick=()=>{if(warn())toast(warn());return output()};$('vectorQr').onclick=()=>{if(warn())toast(warn());return output(false,true)};$('cancelQr').onclick=()=>active?.abort();
$('clearQr').onclick=()=>{if(busy)return;if((files.length||issues.length)&&!confirm('Clear screenshot session?'))return;for(const f of files)URL.revokeObjectURL(f.preview);files=[];issues=[];sourceBytes=sourceCount=0;exported.clear();$('expected').value='';$('autoQr').checked=false;$('decoderStatus').textContent='';status('Ready.');toast('');changed()};
render();
