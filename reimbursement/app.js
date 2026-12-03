import {$,el} from '../shared/ui.js?v=20261203-reimbursement-r1a';
import {readLocal,writeLocal,backup} from '../shared/storage.js?v=20261203-reimbursement-r1a';
import {KEY,MAX_BYTES,validate,parse,merge,visible,needsLegacyReview} from './model.js?v=20261203-reimbursement-r1a';
import {record,summary} from './views.js?v=20261203-reimbursement-r1a';
let state=null,raw=null,blocked=false,queue=Promise.resolve(),pending=null;
const filters={outstanding:true,query:'',sort:'asc'};
const say=m=>{$('notice').textContent=m};
function error(m){$('error').textContent=m;$('error').hidden=false;}
function clearError(){$('error').textContent='';$('error').hidden=true;}
function render(){
 $('empty').hidden=!!state;$('dashboard').hidden=!state;$('export').disabled=!state;$('clear').disabled=!state;
 if(!state)return;
 $('summary').replaceChildren(...summary(state.records));
 const rows=visible(state.records,filters);$('count').textContent=rows.length+' of '+state.records.length+' records';
 $('outstanding').setAttribute('aria-pressed',String(filters.outstanding));$('all').setAttribute('aria-pressed',String(!filters.outstanding));
 $('records').replaceChildren(...rows.map(r=>record(r,edit)));
 if(!rows.length)$('records').append(el('p','card muted','No matching records.'));
}
function stop(m){blocked=true;error(m+' Export a backup if available, then reload before editing.');}
async function commit(make,redraw=true){
 if(blocked)throw new Error('Workspace writes are blocked; reload first.');
 if(!navigator.locks)throw new Error('Safe write coordination unavailable in this browser.');
 await navigator.locks.request(KEY,()=>{
  if(localStorage.getItem(KEY)!==raw){stop('Workspace changed in another tab.');throw new Error('Stale workspace');}
  const next=make(state);
  if(next===null)localStorage.removeItem(KEY);else {const checked=validate(next);if(new TextEncoder().encode(JSON.stringify(checked)).length>MAX_BYTES)throw new Error('Workspace exceeds 1 MB limit; existing data retained');writeLocal(KEY,checked);}
  raw=localStorage.getItem(KEY);state=next===null?null:parse(raw);
 });
 clearError();if(redraw)render();say('Saved locally.');
}
function enqueue(fn){queue=queue.then(fn).catch(e=>{error('Not saved: '+e.message+' Unsaved notes remain on screen.');});return queue;}
function edit(id,key,value,redraw){
 enqueue(()=>commit(s=>({...s,records:s.records.map(r=>r.id===id?{...r,[key]:value,...(key==='document_status'?{status_origin:'user'}:{})}:r)}),redraw));
}
function diffText(conflicts){return conflicts.map(c=>c.id+' / '+c.key+'\n  Existing: '+JSON.stringify(c.before)+'\n  Incoming: '+JSON.stringify(c.after)).join('\n\n');}
function showReview(proposed,data,migrate=false){
 pending={data,raw,migrate};$('changes').textContent=diffText(proposed.conflicts);$('legacyChoices').replaceChildren();
 for(const c of proposed.conflicts.filter(x=>x.ambiguous)){
  const r=proposed.state.records.find(x=>x.id===c.id);const label=el('label','legacy-choice');const input=el('input');input.type='checkbox';input.value=c.id;
  label.append(input,el('span','','Keep previous '+c.before+' status for '+(r.confirmation||r.event+' '+r.location)+' ('+c.id+')'));$('legacyChoices').append(label);
 }
 $('review').showModal();
}
async function importFile(file){
 if(!file)return;
 if(file.size>MAX_BYTES)throw new Error('File exceeds 1 MB limit');
 const data=parse(await file.text());
 const proposed=merge(state,data);
 if(proposed.conflicts.length){
  showReview(proposed,data);return;
 }
 await commit(s=>merge(s,data).state);say('Imported '+data.records.length+' records. Existing working notes and intentional status changes retained.');
}
try{raw=localStorage.getItem(KEY);state=raw===null?null:validate(readLocal(KEY));}catch(e){blocked=true;error('Stored workspace cannot be read: '+e.message+'. Existing data was not overwritten.');}
if(!navigator.locks)stop('Safe write coordination unavailable.');
window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue!==raw)stop('Workspace changed in another tab.');});
$('importFile').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';enqueue(()=>importFile(file));});
$('applyMerge').onclick=()=>{const p=pending,keepLegacyIds=Array.from($('legacyChoices').querySelectorAll('input:checked'),x=>x.value);pending=null;$('review').close();if(p)enqueue(()=>{if(raw!==p.raw)throw new Error('Workspace changed since review; import again');return commit(s=>merge(p.migrate?null:s,p.data,{keepLegacyIds}).state);});};
$('cancelMerge').onclick=()=>{pending=null;$('review').close();say('Import cancelled; existing records unchanged.');};
$('review').addEventListener('cancel',()=>{pending=null;say('Import cancelled; existing records unchanged.');});
$('outstanding').onclick=()=>{filters.outstanding=true;render();};
$('all').onclick=()=>{filters.outstanding=false;render();};
$('search').addEventListener('input',e=>{filters.query=e.target.value;render();});
$('sort').onchange=e=>{filters.sort=e.target.value;render();};
$('export').onclick=()=>enqueue(async()=>{if(state){const message=await backup('reimbursement-backup.json',state,true);say(message||'Export cancelled.');}});
$('clear').onclick=()=>{if(confirm('Clear reimbursement data from this browser? Export a backup first.'))enqueue(()=>commit(()=>null));};
render();
if(state&&!blocked&&state.records.some(needsLegacyReview)){const proposed=merge(null,state);showReview(proposed,state,true);}
