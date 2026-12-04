import {$,el,button} from '../shared/ui.js?v=20261204-bfc-r14';
import {inspect,validate,pdf,MAX_FILES,MAX_BYTES} from './core.js?v=20261204-bfc-r13';
import {toast} from './snackbar.js?v=20261204-bfc-r14b';
let files=[],busy=false,issues=[],exportURL=null,autoExported=new Set();
const notice=t=>{$('notice').textContent=t};
const signature=()=>JSON.stringify(files.map(f=>f.sha256));
const expected=()=>{const n=Number($('expectedImages').value);return Number.isInteger(n)&&n>=1&&n<=MAX_FILES?n:0};
const invalidCount=()=>$('expectedImages').validity.badInput||($('expectedImages').value!==''&&!expected());
const complete=()=>expected()>0&&!invalidCount()&&files.length===expected()&&!validate(files,expected()).duplicates&&!issues.length;
function btn(label,action,disabled=false){const b=button(label,action);b.disabled=disabled;return b}
function warn(){const n=expected(),v=validate(files,n);const messages=[];if(invalidCount())messages.push('Invalid expected count.');else if(v.mismatch)messages.push(files.length+' of '+n+' expected images available.');if(v.duplicates)messages.push(v.duplicates+' duplicate image(s).');if(issues.length)messages.push('Review import notices.');return messages.join(' ')}
function render(){
 const n=expected(),v=validate(files,n);
 for(const id of ['reset','pick','auto','expectedImages','ackIssues'])$(id).disabled=busy;
 $('ackIssues').hidden=!issues.length;$('importStatus').textContent=issues.join(' · ');
 $('files').replaceChildren();files.forEach((f,i)=>{const li=el('li'),im=el('img');im.src=f.preview;im.alt='Image '+(i+1);li.append(im,el('strong','filename',(i+1)+'. '+f.name),el('small','',f.width+' × '+f.height+' · '+Math.ceil(f.size/1024)+' KB'+(files.some((x,j)=>j!==i&&x.sha256===f.sha256)?' · Duplicate':'')));const row=el('div','row');const up=btn('↑',()=>move(i,-1),busy||i===0),down=btn('↓',()=>move(i,1),busy||i===files.length-1),remove=btn('×',()=>{URL.revokeObjectURL(f.preview);files.splice(i,1);changed()},busy);up.setAttribute('aria-label','Move image '+(i+1)+' up');down.setAttribute('aria-label','Move image '+(i+1)+' down');remove.setAttribute('aria-label','Remove image '+(i+1));row.append(up,down,remove);li.append(row);$('files').append(li)});
 $('validation').textContent=(files.length?(v.mismatch?'Count mismatch: expected '+n+', imported '+files.length+'. ':n?'Count matched. ':'')+(v.duplicates?v.duplicates+' duplicate file(s). ':'')+v.unique+' unique image(s).':'Import images to begin.')+(invalidCount()?' Enter an expected count from 1 to 100.':'');
 $('export').disabled=busy||!files.length;$('export').textContent='Export PDF'+(files.length?' · '+files.length+' pages':'');
}
function changed(){if(exportURL)URL.revokeObjectURL(exportURL);exportURL=null;$('saveImages').hidden=true;$('saveImages').removeAttribute('href');render()}
function move(i,d){[files[i],files[i+d]]=[files[i+d],files[i]];changed()}
$('expectedImages').oninput=()=>{changed();if(files.length)toast(warn())};
$('ackIssues').onclick=()=>{if(busy)return;issues=[];changed();notice('Notices acknowledged. Review the available images before exporting.')};
$('auto').onchange=()=>{if($('auto').checked)notice('Automatic export applies to future imports when the expected count matches and no issues remain.')};
async function ingest(incoming){if(busy||!incoming.length)return;busy=true;changed();$('importStatus').textContent='Importing images…';let total=files.reduce((s,f)=>s+f.size,0);try{for(const file of incoming){try{if(files.length>=MAX_FILES||total+file.size>MAX_BYTES)throw Error('Session limit reached');const f=await inspect(file);f.preview=URL.createObjectURL(f.blob);files.push(f);total+=f.size}catch(e){issues.push(file.name+': '+(e.message||'Invalid image'))}}}finally{busy=false;changed()}if(warn())toast(warn());if($('auto').checked&&complete()&&!autoExported.has(signature()))await exportPDF(true)}
$('pick').onchange=()=>{const f=Array.from($('pick').files);$('pick').value='';ingest(f)};const area=$('importArea');for(const name of ['dragover','drop'])area.addEventListener(name,e=>{e.preventDefault();if(name==='dragover')area.classList.add('drag');else{area.classList.remove('drag');ingest(Array.from(e.dataTransfer.files))}});area.addEventListener('dragleave',()=>area.classList.remove('drag'));
async function exportPDF(automatic=false){if(busy||$('export').disabled||(automatic&&(!complete()||autoExported.has(signature()))))return;const key=signature();busy=true;render();try{const blob=await pdf(files,(i,n)=>notice('Preparing page '+i+' of '+n));if(exportURL)URL.revokeObjectURL(exportURL);exportURL=URL.createObjectURL(blob);const a=$('saveImages');a.href=exportURL;a.hidden=false;a.click();autoExported.add(key);notice('PDF prepared: '+files.length+' pages. Use Save prepared PDF again if necessary.')}catch(e){notice('PDF failed: '+(e.message||'Unknown error'))}finally{busy=false;render()}}
$('export').onclick=()=>{if(warn())toast(warn());return exportPDF()};
$('reset').onclick=()=>{if(busy)return;if((files.length||issues.length)&&!confirm('Clear this session? Saved PDFs remain.'))return;for(const f of files)URL.revokeObjectURL(f.preview);files=[];issues=[];autoExported.clear();$('auto').checked=false;$('expectedImages').value='';notice('');toast('');changed()};
render();
