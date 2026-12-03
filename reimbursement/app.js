import {$,el,wireDialogs} from '../shared/ui.js?v=20261203-reimbursement-r21';
import {readLocal,writeLocal,backup} from '../shared/storage.js?v=20261203-reimbursement-r21';
import {KEY,MAX_BYTES,validate,parse,merge,visible,needsLegacyReview,effectiveRecord,effectiveStatus,isOutstanding,resolveBooking,CLAIM,DOC} from './model.js?v=20261203-reimbursement-r21';
import {providerFor,ID_KINDS,ID_LABELS,primaryConfirmation} from './merchants.js?v=20261203-reimbursement-r21';
import {listRow,detail,summary,documentLabel} from './views.js?v=20261203-reimbursement-r21';
let state=null,raw=null,blocked=false,queue=Promise.resolve(),pending=null,selected=null,detailOpen=false,mode='collect',undo=null,draft=null,bookingId=null;
const filters={query:'',sort:'asc',event:'',status:'all'};
const mobile=()=>matchMedia('(max-width:899px)').matches;
let feedbackTimer=null;
function hideFeedback({restore=false}={}){
 const inside=$('feedback').contains(document.activeElement);
 $('feedback').hidden=true;
 if(restore||inside){if(state){if(mobile()&&detailOpen)$('back').focus();else {rowFocus();if(document.activeElement===document.body)$('search').focus();}}else $('workspace').focus();}
}
function say(m){clearTimeout(feedbackTimer);$('notice').textContent=m;$('feedback').hidden=false;$('undo').hidden=!undo;if(!undo)feedbackTimer=setTimeout(()=>{hideFeedback();},4500);}
function error(m){$('error').textContent=m;$('error').hidden=false;}
function clearError(){$('error').textContent='';$('error').hidden=true;}
function stop(m){blocked=true;error(m+' Export a backup if available, then reload before editing.');}
function rowFocus(){const b=Array.from($('records').querySelectorAll('[data-record-id]')).find(x=>x.dataset.recordId===selected);b?.focus();}
function activeRows(){
 if(!state)return [];
 return visible(state.records,{outstanding:mode==='collect',query:filters.query,sort:filters.sort}).filter(r=>(!filters.event||r.event+' · '+r.location===filters.event)&&(filters.status==='all'||(mode==='claims'?r.claim_status:effectiveStatus(r))===filters.status));
}
function updateOptions(){
 const opts=mode==='claims'?[['all','All claims'],['unverified','Unverified'],['not_submitted','Not submitted'],['submitted','Submitted'],['reimbursed','Reimbursed'],['not_applicable','Not applicable']]:mode==='collect'?[['all','All tasks'],['placeholder','Need receipt'],['missing','Locate']]:[['all','All statuses'],...DOC.map(x=>[x,documentLabel(x)])];
 $('filter').replaceChildren(...opts.map(([v,t])=>{const o=el('option','',t);o.value=v;return o;}));$('filter').value=filters.status;
 const events=Array.from(new Set((state?.records||[]).map(r=>r.event+' · '+r.location))).sort();
 $('eventFilter').replaceChildren(...[['','All events'],...events.map(x=>[x,x])].map(([v,t])=>{const o=el('option','',t);o.value=v;return o;}));$('eventFilter').value=filters.event;
}
function render({focus=false}={}){
 $('empty').hidden=!!state;$('dashboard').hidden=!state;$('export').disabled=!state;$('clear').disabled=!state&&raw===null;$('draftExport').hidden=!draft;
 if(!state)return;
 $('summary').replaceChildren(...summary(state.records,mode));
 for(const [id,m] of [['outstanding','collect'],['all','all'],['claims','claims']])$(id).setAttribute('aria-pressed',String(mode===m));
 updateOptions();
 const rows=activeRows();if(!rows.some(r=>r.id===selected)){selected=rows[0]?.id||null;detailOpen=false;}
 $('count').textContent=rows.length+' of '+state.records.length+' expenses';
 $('records').replaceChildren(...rows.map(r=>listRow(r,r.id===selected,select,mode)));
 if(!rows.length)$('records').append(el('p','muted empty-list',mode==='collect'?'No matching outstanding receipts.':'No matching expenses.'));
 const r=rows.find(x=>x.id===selected);$('detail').replaceChildren(r?detail(r,{edit,acquire,resolve:openBooking,say},mode):el('p','muted','Select an expense to see its details.'));
 $('layout').dataset.detail=String(detailOpen&&!!r);$('dashboard').dataset.detail=String(detailOpen&&!!r);
 if(focus){if(mobile()&&detailOpen)$('back').focus();else rowFocus();}
}
async function commit(make,redraw=true,{notify=true,focus=false}={}){
 if(blocked)throw new Error('Workspace writes are blocked; reload first.');
 if(!navigator.locks)throw new Error('Safe write coordination unavailable in this browser.');
 let checked;
 await navigator.locks.request(KEY,()=>{
  const next=make(state);
  if(next!==null){checked=validate(next);if(new TextEncoder().encode(JSON.stringify(checked)).length>MAX_BYTES)throw new Error('Workspace exceeds 1 MB limit; existing data retained');}
  if(localStorage.getItem(KEY)!==raw){if(checked)draft=checked;stop('Workspace changed in another tab.');$('draftExport').hidden=!draft;throw new Error('Stale workspace');}
  try{if(next===null)localStorage.removeItem(KEY);else writeLocal(KEY,checked);}
  catch(e){if(checked)draft=checked;stop('Workspace write failed.');$('draftExport').hidden=!draft;throw e;}
  raw=localStorage.getItem(KEY);state=next===null?null:checked;
 });
 clearError();if(redraw)render({focus});if(notify)say('Saved locally.');
}
function enqueue(fn){queue=queue.then(fn).catch(e=>{error('Not saved: '+e.message+(draft?' An unsaved draft can be exported in Workspace.':' Existing saved data was not replaced.'));});return queue;}
function change(s,id,patch){return {...s,records:s.records.map(r=>r.id===id?{...r,...patch}:r)};}
function edit(id,key,value,redraw){
 const patch={ [key]:value,...(key==='document_status'?{status_origin:'user'}:{})};
 enqueue(async()=>{
  if(key==='document_status'&&undo?.id===id)undo=null;
  if(blocked&&key==='notes'&&(draft||state)){draft=validate(change(draft||state,id,patch));$('draftExport').hidden=false;throw new Error('Workspace writes blocked; latest note retained in unsaved draft.');}
  await commit(s=>change(s,id,patch),redraw,{notify:key!=='notes'});
 });
}
function select(id){enqueue(async()=>{if(!undo)$('feedback').hidden=true;selected=id;detailOpen=true;render({focus:true});});}
function nav(next){enqueue(async()=>{mode=next;filters.status='all';selected=null;detailOpen=false;render();});}
function acquire(id){enqueue(async()=>{
 const r=state.records.find(x=>x.id===id);if(!r||!isOutstanding(r))return;
 const previous={document_status:r.document_status,status_origin:r.status_origin};
 await commit(s=>change(s,id,{document_status:'available',status_origin:'user'}),false,{notify:false});
 undo={id,previous};detailOpen=false;render({focus:true});say('Receipt acquired. Progress updated.');
});}
$('undo').onclick=()=>enqueue(async()=>{
 if(!undo)return;const u=undo,r=state?.records.find(x=>x.id===u.id);
 if(!r||r.document_status!=='available'||r.status_origin!=='user'){undo=null;say('Receipt status changed; undo no longer applies.');return;}
 await commit(s=>change(s,u.id,u.previous),false,{notify:false});
 undo=null;mode='collect';filters.status='all';filters.event='';filters.query='';$('search').value='';selected=u.id;detailOpen=false;render({focus:true});say('Receipt acquisition undone.');
});
$('dismissFeedback').onclick=()=>{clearTimeout(feedbackTimer);undo=null;hideFeedback({restore:true});};
function diffText(conflicts){return conflicts.map(c=>c.id+' / '+c.key+'\n  Existing: '+JSON.stringify(c.before)+'\n  Incoming: '+JSON.stringify(c.after)+(c.preserveLocal?' (local value retained)':'')).join('\n\n');}
function showReview(proposed,data,migrate=false){
 pending={data,raw,migrate};$('changes').textContent=diffText(proposed.conflicts);$('legacyChoices').replaceChildren();
 for(const c of proposed.conflicts.filter(x=>x.ambiguous)){
  const r=proposed.state.records.find(x=>x.id===c.id),label=el('label','legacy-choice'),input=el('input');input.type='checkbox';input.value=c.id;
  label.append(input,el('span','','Keep previous '+c.before+' status for '+(r.confirmation||r.event+' '+r.location)+' ('+c.id+')'));$('legacyChoices').append(label);
 }
 $('review').showModal();
}
async function importFile(file){
 if(!file)return;if(file.size>MAX_BYTES)throw new Error('File exceeds 1 MB limit');
 const data=parse(await file.text()),proposed=merge(state,data);
 if(proposed.conflicts.length){showReview(proposed,data);return;}
 await commit(s=>merge(s,data).state,false,{notify:false});undo=null;render();say('Imported '+data.records.length+' expenses. Local work retained.');
}
function kindOptions(select,kind){select.replaceChildren(...ID_KINDS.map(k=>{const o=el('option','',ID_LABELS[k]);o.value=k;return o;}));select.value=kind;}
function identifierEditorRow(item){
 const row=el('div','identifier-edit-row'),kind=el('select'),value=el('input'),remove=el('button','','Remove');
 kindOptions(kind,item.kind);kind.setAttribute('aria-label','Identifier type');value.value=item.value;value.maxLength=120;value.setAttribute('aria-label','Identifier value');remove.type='button';remove.setAttribute('aria-label','Remove identifier');remove.onclick=()=>{row.remove();$('addIdentifier').focus();};row.append(kind,value,remove);$('editIdentifiers').append(row);
}
$('addIdentifier').onclick=()=>{const value=$('editIdentifier').value.trim();if(!value){$('editIdentifier').focus();return;}identifierEditorRow({kind:$('editIdentifierKind').value,value});$('editIdentifier').value='';$('editIdentifier').focus();};
function openBooking(id){enqueue(async()=>{
 const base=state.records.find(x=>x.id===id);if(!base)return;const r=effectiveRecord(base);bookingId=id;
 const values={editMerchant:r.merchant||'',editAgency:r.booking_agency||'',editConfirmation:primaryConfirmation(r.booking_identifiers)||'',editIdentifier:'',editStart:r.travel_start,editEnd:r.travel_end,editPrecision:r.date_precision,editPurchase:r.purchase_date||'',editAmount:r.amount??'',editCurrency:r.currency||'USD',editBasis:r.amount_basis==='documented'?'documented':'estimated'};
 for(const [k,v] of Object.entries(values))$(k).value=v;
 kindOptions($('editIdentifierKind'),r.category==='hotel'?'folio':'ticket');$('editIdentifiers').replaceChildren();const primary=primaryConfirmation(r.booking_identifiers);let skipped=false;for(const x of r.booking_identifiers){if(!skipped&&x.kind==='confirmation'&&x.value===primary){skipped=true;continue;}identifierEditorRow(x);}
 $('editLocated').checked=effectiveStatus(r)==='missing';$('editLocated').disabled=effectiveStatus(r)!=='missing';$('bookingError').hidden=true;$('bookingDialog').showModal();
});}
$('bookingForm').addEventListener('submit',e=>{
 e.preventDefault();
 const id=bookingId,base=state?.records.find(r=>r.id===id);if(!base)return;const r=effectiveRecord(base),value=k=>$(k).value.trim();
 const merchant=value('editMerchant')||null,agency=value('editAgency')||null,confirmation=value('editConfirmation')||null;
 let identifiers=confirmation?[{kind:'confirmation',value:confirmation}]:[];
 for(const row of $('editIdentifiers').children){const [kind,input]=row.querySelectorAll('select,input');if(input.value.trim())identifiers.push({kind:kind.value,value:input.value.trim()});}
 if(value('editIdentifier'))identifiers.push({kind:value('editIdentifierKind'),value:value('editIdentifier')});
 identifiers=identifiers.filter((x,i,all)=>all.findIndex(y=>y.kind===x.kind&&y.value===x.value)===i);
 const amount=value('editAmount')===''?null:Number(value('editAmount'));
 const patch={merchant,provider_id:providerFor(merchant),booking_agency:agency,confirmation:primaryConfirmation(identifiers),booking_identifiers:identifiers,travel_start:value('editStart'),travel_end:value('editEnd'),date_precision:value('editPrecision'),purchase_date:value('editPurchase')||null,amount,currency:amount===null?null:value('editCurrency'),amount_basis:amount===null?'unknown':value('editBasis')};
 const located=$('editLocated').checked&&!$('editLocated').disabled;
 if(located&&(!merchant||!identifiers.length)){ $('bookingError').textContent='Add a merchant and at least one booking identifier, or uncheck Booking located.';$('bookingError').hidden=false;return;}
 try{resolveBooking(base,patch);}catch(err){$('bookingError').textContent=err.message;$('bookingError').hidden=false;return;}
 enqueue(async()=>{
  await commit(s=>({...s,records:s.records.map(x=>x.id!==id?x:{...resolveBooking(x,patch),...(located&&effectiveStatus(x)==='missing'?{document_status:'placeholder',status_origin:'user'}:{})})}),false,{notify:false});
  $('bookingDialog').close();render();say('Booking details saved. Receipt status remains separate.');
 });
});
try{raw=localStorage.getItem(KEY);state=raw===null?null:validate(readLocal(KEY));}catch(e){blocked=true;error('Stored workspace cannot be read: '+e.message+'. Existing data was not overwritten.');}
if(!navigator.locks)stop('Safe write coordination unavailable.');
window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue!==raw)stop('Workspace changed in another tab.');});
wireDialogs();
$('workspace').onclick=()=>$('workspaceDialog').showModal();
$('firstImport').onclick=()=>$('workspaceDialog').showModal();
$('importFile').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';$('workspaceDialog').close();enqueue(()=>importFile(f));});
$('applyMerge').onclick=()=>{const p=pending,keepLegacyIds=Array.from($('legacyChoices').querySelectorAll('input:checked'),x=>x.value);pending=null;$('review').close();if(p)enqueue(async()=>{if(raw!==p.raw)throw new Error('Workspace changed since review; import again');await commit(s=>merge(p.migrate?null:s,p.data,{keepLegacyIds}).state);undo=null;});};
$('cancelMerge').onclick=()=>{pending=null;$('review').close();say('Import cancelled; existing records unchanged.');};
$('review').addEventListener('cancel',()=>{pending=null;say('Import cancelled; existing records unchanged.');});
$('outstanding').onclick=()=>nav('collect');$('all').onclick=()=>nav('all');$('claims').onclick=()=>nav('claims');
$('back').onclick=()=>enqueue(async()=>{detailOpen=false;render({focus:true});});
$('search').addEventListener('input',e=>{const v=e.target.value;enqueue(async()=>{filters.query=v;detailOpen=false;render();});});
$('sort').onchange=e=>{const v=e.target.value;enqueue(async()=>{filters.sort=v;render();});};
$('filter').onchange=e=>{const v=e.target.value;enqueue(async()=>{filters.status=v;detailOpen=false;render();});};
$('eventFilter').onchange=e=>{const v=e.target.value;enqueue(async()=>{filters.event=v;detailOpen=false;render();});};
$('export').onclick=()=>enqueue(async()=>{if(state){const m=await backup('reimbursement-backup.json',state,true);say(m||'Export cancelled.');}});
$('draftExport').onclick=()=>enqueue(async()=>{if(draft){const m=await backup('reimbursement-unsaved-draft.json',draft,true);say(m||'Export cancelled.');}});
$('clear').onclick=()=>{if(confirm('Clear reimbursement data from this browser? Export a backup first.'))enqueue(async()=>{await commit(()=>null,false,{notify:false});$('workspaceDialog').close();undo=null;selected=null;detailOpen=false;render();say('Local workspace cleared.');});};
render();
if(state&&!blocked&&state.records.some(needsLegacyReview)){const proposed=merge(null,state);showReview(proposed,state,true);}
