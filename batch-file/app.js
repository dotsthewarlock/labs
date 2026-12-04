import {$,el,button,metric} from '../shared/ui.js?v=20261203-bfc-r11';
import {parse,mask,inspect,validate,pdf,MAX_FILES,MAX_BYTES} from './core.js?v=20261203-bfc-r11';
import {acquire,BATCH_MS} from './acquire.js?v=20261203-bfc-r11';
let parsed=parse(''),attempts=new Map(),files=[],busy=false,running=false,stop=false,issues=[],revealed=new Set(),exportURL=null,directController=null,autoExported=new Set();
const signature=()=>JSON.stringify(files.map(f=>f.sha256));
const complete=()=>parsed.urls.length>0&&!parsed.invalid&&parsed.urls.length<=MAX_FILES&&files.length===parsed.urls.length&&validate(files,parsed.urls.length).duplicates===0&&!issues.length;
const directReady=()=>!files.length&&!parsed.invalid&&parsed.urls.length>0&&parsed.urls.length<=MAX_FILES&&parsed.urls.every(u=>new URL(u).protocol==='https:'&&!attempts.has(u));
const notice=t=>{$('notice').textContent=t};
function btn(label,action,disabled=false){const b=button(label,action);b.disabled=disabled;return b}
function render(){
 const n=parsed.urls.length, tried=parsed.urls.filter(u=>attempts.has(u)).length,v=validate(files,n), pending=parsed.urls.filter(u=>!attempts.has(u)).length,warn=v.mismatch||v.duplicates>0;
 $('stats').replaceChildren(metric('Detected',parsed.detected,parsed.invalid?parsed.invalid+' invalid':''),metric('Unique',n,''),metric('Initiated',tried+'/'+n,''),metric('Imported',files.length+'/'+(n||'—'),v.unique+' unique'));
 $('batch').textContent='Download '+(pending<n?'remaining ':'all ')+pending;$('batch').disabled=busy||running||!pending||n>MAX_FILES;$('stop').hidden=!running;$('paste').disabled=busy||running;$('reset').disabled=busy;$('pick').disabled=busy||running;$('direct').disabled=busy||running||!directReady();$('auto').disabled=busy||running;$('ackIssues').hidden=!issues.length;$('ackIssues').disabled=busy||running;
 $('links').replaceChildren();parsed.urls.forEach((u,i)=>{const li=el('li'),row=el('div','row');row.append(el('span','link-name',(i+1)+'. '+(revealed.has(u)?u:mask(u))+' · '+(attempts.get(u)||'pending')),btn(revealed.has(u)?'Hide':'Reveal',()=>{revealed.has(u)?revealed.delete(u):revealed.add(u);render()}),btn('Copy',async()=>{try{await navigator.clipboard.writeText(u);notice('Link copied')}catch{notice('Clipboard unavailable; reveal and copy manually')}}),btn(attempts.has(u)?'Retry':'Download',()=>single(u),busy||running));li.append(row);$('links').append(li)});
 $('files').replaceChildren();files.forEach((f,i)=>{const li=el('li'),im=el('img');im.src=f.preview;im.alt='Image '+(i+1);li.append(im,el('strong','filename',(i+1)+'. '+f.name),el('small','',f.width+' × '+f.height+' · '+Math.ceil(f.size/1024)+' KB'+(files.some((x,j)=>j!==i&&x.sha256===f.sha256)?' · Duplicate':'')));const row=el('div','row');const up=btn('↑',()=>move(i,-1),busy||running||i===0),down=btn('↓',()=>move(i,1),busy||running||i===files.length-1),remove=btn('×',()=>{URL.revokeObjectURL(f.preview);files.splice(i,1);changed()},busy||running);up.setAttribute('aria-label','Move image '+(i+1)+' up');down.setAttribute('aria-label','Move image '+(i+1)+' down');remove.setAttribute('aria-label','Remove image '+(i+1));row.append(up,down,remove);li.append(row);$('files').append(li)});
 $('importStatus').textContent=issues.join(' · ');$('validation').textContent=(files.length?(v.mismatch?'Count mismatch: expected '+n+', imported '+files.length+'. ':n?'Count matched. ':'No source links supplied. ')+(v.duplicates?v.duplicates+' duplicate file(s). ':'')+v.unique+' unique image(s).':'Import images to begin.')+(n>MAX_FILES?' Queue limit is 100 URLs; shorten the input.':'');$('partialLabel').hidden=!warn;$('partial').disabled=busy||running;$('export').disabled=busy||running||!files.length||(warn&&!$('partial').checked);$('export').textContent='Export PDF'+(files.length?' · '+files.length+' pages':'');
}
function changed(){$('partial').checked=false;render()}
function move(i,d){[files[i],files[i+d]]=[files[i+d],files[i]];changed()}
$('paste').addEventListener('input',()=>{parsed=parse($('paste').value);revealed.clear();changed()});$('partial').onchange=render;
function single(u){if(busy||running)return;if(attempts.has(u)&&!confirm('Retry this link? It may already have been consumed.'))return;attempts.set(u,'initiated');const a=el('a');a.href=u;a.target='_blank';a.rel='noopener noreferrer';document.body.append(a);a.click();a.remove();attempts.set(u,'initiated');render()}
function native(u){attempts.set(u,'initiated');const f=el('iframe');f.setAttribute('sandbox','allow-downloads');f.referrerPolicy='no-referrer';f.title='Download attempt';f.src=u;$('frames').append(f);attempts.set(u,'initiated')}
$('batch').onclick=async()=>{if(running||busy||parsed.urls.length>MAX_FILES)return;const queue=parsed.urls.filter(u=>!attempts.has(u));if(!queue.length)return;running=true;stop=false;render();try{for(const u of queue){if(stop)break;try{native(u)}catch{attempts.set(u,'error')}render();await new Promise(r=>setTimeout(r,400))}}finally{running=false;render();notice('Queue ended. Check Chrome downloads, then import the files.')}};
$('stop').onclick=()=>{stop=true;directController?.abort()};
$('direct').onclick=async()=>{
 if(busy||running||!directReady())return;
 const queue=[...parsed.urls],deadline=performance.now()+BATCH_MS;
 running=true;stop=false;directController=new AbortController();issues=[];changed();
 try{
  for(let i=0;i<queue.length;i++){
   if(stop||performance.now()>=deadline)break;
   const remaining=MAX_BYTES-files.reduce((sum,f)=>sum+f.size,0);
   if(remaining<=0){issues.push('Session byte limit reached; remaining links were not requested.');break}
   const u=queue[i];attempts.set(u,'request started');render();notice('Acquiring image '+(i+1)+' of '+queue.length);
   try{
    const f=await acquire(u,i,remaining,directController.signal,deadline);
    f.preview=URL.createObjectURL(f.blob);files.push(f);attempts.set(u,'acquired');render();
   }catch(e){attempts.set(u,'outcome uncertain');issues.push('Link '+(i+1)+': '+e.message+'. No automatic retry.');break}
  }
 }finally{running=false;directController=null;changed()}
 if(!stop&&complete())await exportPDF(true);
 else notice('Direct acquisition ended. Retained '+files.length+' image(s). Review links before any retry; only untouched links are eligible for the native batch.');
};
$('ackIssues').onclick=()=>{if(busy||running)return;issues=[];changed();notice('Import or acquisition notices acknowledged. Review files before export.')};
$('auto').onchange=()=>{if($('auto').checked)notice('Automatic export enabled for future complete imports, in the imported order.');};
async function ingest(incoming){if(busy||running)return;busy=true;render();$('importStatus').textContent='Importing images…';let total=files.reduce((s,f)=>s+f.size,0);try{for(const file of incoming){try{if(files.length>=MAX_FILES||total+file.size>MAX_BYTES)throw Error('Session limit reached');const f=await inspect(file);f.preview=URL.createObjectURL(f.blob);files.push(f);total+=f.size}catch(e){issues.push(file.name+': '+(e.message||'Invalid image'))}}}finally{busy=false;changed()}if($('auto').checked&&complete()&&!autoExported.has(signature()))await exportPDF(true)}
$('pick').onchange=()=>{const f=Array.from($('pick').files);$('pick').value='';ingest(f)};const area=$('importArea');for(const name of ['dragover','drop'])area.addEventListener(name,e=>{e.preventDefault();if(name==='dragover')area.classList.add('drag');else{area.classList.remove('drag');ingest(Array.from(e.dataTransfer.files))}});area.addEventListener('dragleave',()=>area.classList.remove('drag'));
async function exportPDF(automatic=false){if(busy||running||$('export').disabled||(automatic&&(!complete()||autoExported.has(signature()))))return;const key=signature();busy=true;render();try{if(exportURL)URL.revokeObjectURL(exportURL);exportURL=URL.createObjectURL(await pdf(files,(i,n)=>notice('Preparing page '+i+' of '+n)));const d=new Date(),stamp=d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')+'-'+String(d.getHours()).padStart(2,'0')+String(d.getMinutes()).padStart(2,'0'),a=el('a');a.href=exportURL;a.download='batch-'+stamp+'.pdf';document.body.append(a);a.click();a.remove();if(automatic)autoExported.add(key);notice('PDF prepared: '+files.length+' pages. Check your downloads.')}catch(e){notice('PDF failed: '+(e.message||'Unknown error'))}finally{busy=false;render()}}
$('export').onclick=()=>exportPDF();
$('reset').onclick=()=>{if(busy)return;if(running){stop=true;directController?.abort();notice('Queue stopping; reset once it ends.');return}if((files.length||$('paste').value)&&!confirm('Clear this session? Downloaded files remain.'))return;for(const f of files)URL.revokeObjectURL(f.preview);if(exportURL)URL.revokeObjectURL(exportURL);exportURL=null;$('paste').value='';$('frames').replaceChildren();parsed=parse('');attempts.clear();revealed.clear();files=[];issues=[];autoExported.clear();$('auto').checked=false;$('details').open=false;notice('');changed()};
render();
