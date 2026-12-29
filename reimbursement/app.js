import {trips} from './trips.js?v=20261228-r240';
import {ensureRates} from './fx.js?v=20261228-r240';
import {$,el,wireDialogs} from '../shared/ui.js?v=20261228-r240';
import {readLocal,writeLocal,backup} from '../shared/storage.js?v=20261228-r240';
import {retainPrivate,KEY,MAX_BYTES,validate,parse,merge,visible,needsLegacyReview,effectiveRecord,effectiveStatus,isOutstanding,resolveBooking,CLAIM,DOC} from './model.js?v=20261228-r240';
import {providerFor,ID_KINDS,ID_LABELS,primaryConfirmation} from './merchants.js?v=20261228-r240';
import {fileList,spanDates,tripView,updateAmounts,needsClaim,detail,summary,documentLabel} from './views.js?v=20261228-r240';
const openTrips=new Set();
let groups=[];
let state=null,raw=null,blocked=false,queue=Promise.resolve(),pending=null,selected=null,detailOpen=false,mode='all',undo=null,draft=null,bookingId=null;
const filters={query:'',sort:'asc',event:'',status:'all'};
const mobile=()=>matchMedia('(max-width:899px)').matches;
let feedbackTimer=null;
function hideFeedback({restore=false}={}){
 const inside=$('feedback').contains(document.activeElement);
 $('feedback').hidden=true;
 if(restore||inside){if(state){if(mobile()&&detailOpen)$('back').focus();else {rowFocus();if(document.activeElement===document.body)$($('complete').hidden?'search':'reviewClaims').focus();}}else $('workspace').focus();}
}
function say(m){clearTimeout(feedbackTimer);$('notice').textContent=m;$('feedback').hidden=false;$('undo').hidden=!undo;if(!undo)feedbackTimer=setTimeout(()=>{hideFeedback();},4500);}
function error(m){$('error').textContent=m;$('error').hidden=false;}
function clearError(){$('error').textContent='';$('error').hidden=true;}
function stop(m){blocked=true;error(m+' Export a backup if available, then reload before editing.');}
function rowFocus(preventScroll=false){const b=Array.from($('records').querySelectorAll('[data-record-id]')).find(x=>x.dataset.recordId===selected);const target=b?.closest('details:not([open])')?.querySelector('summary')||b;
 target?.focus({preventScroll});return !!target;}
// Browser history stores only a generic route marker. Record and filter context
// is deliberately confined to this document's memory, never URLs or history.state.
const NAV_KEY='labs.reimbursement.navigation';
const route=()=>history.state?.[NAV_KEY];
let listRoute=null,detailRoute=null,historyReturn=null,selectionEpoch=0;
function captureList(id){return {mode,filters:{...filters},selected:id,scrollY:window.scrollY};}
function restoreList(snapshot){
 if(!snapshot)return;
 mode=snapshot.mode;Object.assign(filters,snapshot.filters);selected=snapshot.selected;
 $('search').value=filters.query;$('sort').value=filters.sort;
}
function showList({restore=false,focus=false,scroll=false}={}){
 if(restore)restoreList(listRoute);
 detailOpen=false;render();
 if(focus){if(state){if(!rowFocus(true))$($('complete').hidden?'search':'reviewClaims').focus({preventScroll:true});}else $('workspace').focus({preventScroll:true});}
 if(scroll&&listRoute)window.scrollTo(0,listRoute.scrollY);
}
async function leaveDetail({restore=false,focus=false,scroll=true}={}){
 const wasDetail=detailOpen||route()==='detail';
 // Consume exactly the entry this app pushed; never push a replacement list.
 if(route()==='detail')await new Promise(resolve=>{historyReturn=resolve;history.back();});
 showList({restore,focus,scroll:scroll&&wasDetail});
}
async function refreshView({focus=false}={}){
 if(route()==='detail'&&(!state||!activeRows().some(r=>r.id===selected)))await leaveDetail({focus:true});
 else render({focus});
}
async function showRecord(id){
 if(!state||!activeRows().some(r=>r.id===id)){if(route()==='detail')await leaveDetail({focus:true});return;}
 if(route()==='detail'){
  detailRoute={id};detailOpen=true;selected=id;
  render({focus:true});if(mobile())window.scrollTo(0,0);
 }else{selected=id;detailOpen=false;render({focus:true});}
}
window.addEventListener('popstate',event=>{
 selectionEpoch++;
 if(historyReturn){const resolve=historyReturn;historyReturn=null;resolve();return;}
 const target=event.state?.[NAV_KEY];
 enqueue(async()=>{
  // A queued navigation may have been superseded by another browser traversal.
  if(route()!==target)return;
  if(target==='detail'){
   restoreList(listRoute);
   if(detailRoute&&activeRows().some(r=>r.id===detailRoute.id)){
    selected=detailRoute.id;detailOpen=true;render({focus:true});if(mobile())window.scrollTo(0,0);
   }else await leaveDetail({focus:true});
  }else if(detailOpen)showList({restore:true,focus:true,scroll:true});
 });
});

function activeRows(){
 if(!state)return [];
 const scope=groups.find(g=>g.key===filters.event);
 return visible(scope?scope.rows:state.records,{outstanding:mode==='collect',query:filters.query,sort:filters.sort}).filter(r=>(filters.status==='all'||(mode==='claims'&&filters.status==='review'?needsClaim(r):(mode==='claims'?r.claim_status:effectiveStatus(r))===filters.status)));
}
function updateOptions(){
 const opts=mode==='claims'?[['all','All claims'],['review','Needs review'],['unverified','Unverified'],['not_submitted','Not submitted'],['submitted','Submitted'],['reimbursed','Reimbursed'],['not_applicable','Not applicable']]:mode==='collect'?[['all','All tasks'],['placeholder','Need receipt'],['missing','Locate']]:[['all','All statuses'],...DOC.map(x=>[x,documentLabel(x)])];
 $('filter').replaceChildren(...opts.map(([v,t])=>{const o=el('option','',t);o.value=v;return o;}));$('filter').value=filters.status;
 const events=groups.map(g=>[g.key,g.name+' · '+spanDates(g)]).sort((a,b)=>a[1].localeCompare(b[1]));
 $('eventFilter').replaceChildren(...[['','All trips'],...events].map(([v,t])=>new Option(t,v)));
 $('eventFilter').value=filters.event;
}
function render({focus=false}={}){
 $('allFiles').hidden=!state;
 $('empty').hidden=!!state;$('dashboard').hidden=!state;$('export').disabled=!state;$('clear').disabled=!state&&raw===null;$('draftExport').hidden=!draft;
 if(!state)return;
 const records=state.records.map(effectiveRecord);
 groups=trips(records);
 if(!groups.some(g=>g.key===filters.event))filters.event='';
 ensureRates(records,updateAmounts);
 const {headline,metrics}=summary(records,mode,groups);
 $('headline').replaceChildren(headline);
 $('metrics').replaceChildren(...metrics);
 const complete=mode==='collect'&&!state.records.some(isOutstanding);
 $('layout').hidden=complete;$('complete').hidden=!complete;
 if(complete){
  const n=state.records.filter(needsClaim).length;
  $('completionText').textContent=n+' of '+state.records.length+' expenses need claim review.';
  $('reviewClaims').textContent=n?'Review claims ('+n+')':'View claims';
 }
 const active=Number(!!filters.event)+Number(filters.status!=='all')+Number(filters.sort!=='asc');
 $('toggleFilters').textContent=active?'Filters ('+active+')':'Filters';
 for(const [id,m] of [['outstanding','collect'],['all','all'],['claims','claims']])$(id).setAttribute('aria-pressed',String(mode===m));
 updateOptions();
 const rows=activeRows();if(!rows.some(r=>r.id===selected)){selected=rows[0]?.id||null;detailOpen=false;}
 $('count').textContent=rows.length+' of '+state.records.length+' expenses';
 const ids=new Set(rows.map(r=>r.id));
 const shown=groups.filter(g=>g.rows.some(r=>ids.has(r.id)));
 if(filters.sort==='desc')shown.reverse();
 const actions={select,open:openTrips,files:openFiles,review:reviewTrip};
 $('records').replaceChildren(...shown.map(g=>tripView(g,ids,selected,mode,actions)));
 if(records.some(r=>r.currency==='CAD'))$('records').append(el('small','fx-note','* Converted to USD · Bank of Canada. Pending amounts excluded.'));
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
 clearError();if(redraw)await refreshView({focus});if(notify)say('Saved locally.');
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
function select(id){
 const parent=groups.find(g=>g.rows.some(r=>r.id===id));
 if(parent)openTrips.add(parent.key);
 // Push synchronously in the trusted row click, before the save queue can
 // delay rendering. WebKit may skip non-user-initiated history entries.
 const epoch=++selectionEpoch;
 if(mobile()&&route()!=='detail'&&!historyReturn&&state&&activeRows().some(r=>r.id===id)){
  listRoute=captureList(id);detailRoute={id};
  history.pushState({[NAV_KEY]:'detail'},'');
  history.scrollRestoration='manual';
 }
 enqueue(async()=>{if(epoch!==selectionEpoch)return;if(!undo)$('feedback').hidden=true;await showRecord(id);});
}
function nav(next){enqueue(async()=>{mode=next;filters.status='all';selected=null;await leaveDetail({scroll:false});});}
function acquire(id){enqueue(async()=>{
 const r=state.records.find(x=>x.id===id);if(!r||!isOutstanding(r))return;
 const previous={document_status:r.document_status,status_origin:r.status_origin};
 await commit(s=>change(s,id,{document_status:'available',status_origin:'user'}),false,{notify:false});
 undo={id,previous};await leaveDetail({focus:true});say('Receipt acquired. Progress updated.');
});}
$('undo').onclick=()=>enqueue(async()=>{
 if(!undo)return;const u=undo,r=state?.records.find(x=>x.id===u.id);
 if(!r||r.document_status!=='available'||r.status_origin!=='user'){undo=null;say('Receipt status changed; undo no longer applies.');return;}
 await commit(s=>change(s,u.id,u.previous),false,{notify:false});
 undo=null;mode='collect';filters.status='all';filters.event='';filters.query='';$('search').value='';selected=u.id;await leaveDetail({focus:true});say('Receipt acquisition undone.');
});
$('dismissFeedback').onclick=()=>{clearTimeout(feedbackTimer);undo=null;hideFeedback({restore:true});};
function displayChange(value){
 return JSON.stringify(value,(key,v)=>{
  if(key==='drive_file_id'||key==='resourcekey')return undefined;
  if(typeof v==='string'&&/^https?:/i.test(v))return 'Private link';
  return v;
 });
}
function diffText(conflicts){return conflicts.map(c=>c.id+' / '+c.key+'\n  Existing: '+displayChange(c.before)+'\n  Incoming: '+displayChange(c.after)+(c.preserveLocal?' (local value retained)':'')).join('\n\n');}
function showReview(proposed,data,migrate=false){
 pending={data,raw,migrate};$('changes').textContent=diffText(proposed.conflicts);$('legacyChoices').replaceChildren();
 for(const c of proposed.conflicts.filter(x=>x.ambiguous)){
  const r=proposed.state.records.find(x=>x.id===c.id),label=el('label','legacy-choice'),input=el('input');input.type='checkbox';input.value=c.id;
  label.append(input,el('span','','Keep previous '+c.before+' status for '+(r.confirmation||r.event+' '+r.location)+' ('+c.id+')'));$('legacyChoices').append(label);
 }
 $('review').showModal();
}
async function importFile(file,refresh=false){
 if(!file)return;if(file.size>MAX_BYTES)throw new Error('File exceeds 1 MB limit');
 const {updated_at,...workspace}=JSON.parse(await file.text());
 const stamp=typeof updated_at==='string'&&Number.isFinite(Date.parse(updated_at))?new Date(updated_at):null;
 const incoming=retainPrivate(workspace,state,!!file.publicSnapshot);
 const data=validate(incoming),proposed=merge(state,data);
 if(proposed.conflicts.length){showReview(proposed,data);pending.stamp=stamp;pending.refresh=refresh;syncStatus.textContent='Review required';return;}
 await commit(s=>merge(s,data).state,false,{notify:false});undo=null;setSource(stamp,refresh);await refreshView();say('Imported '+data.records.length+' expenses. Local work retained.');return true;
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
  $('bookingDialog').close();await refreshView();say('Booking details saved. Receipt status remains separate.');
 });
});
try{raw=localStorage.getItem(KEY);state=raw===null?null:validate(readLocal(KEY));}catch(e){blocked=true;error('Stored workspace cannot be read: '+e.message+'. Existing data was not overwritten.');}
if(!navigator.locks)stop('Safe write coordination unavailable.');
window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue!==raw)stop('Workspace changed in another tab.');});
wireDialogs();
$('toggleFilters').onclick=()=>{
 $('filters').hidden=!$('filters').hidden;
 $('toggleFilters').setAttribute('aria-expanded',String(!$('filters').hidden));
};
$('reviewClaims').onclick=()=>enqueue(async()=>{
 mode='claims';selected=null;filters.status=state.records.some(needsClaim)?'review':'all';
 filters.event='';filters.query='';$('search').value='';
 await leaveDetail({scroll:false});
 $('claims').focus();
});
function reviewTrip(key){
 enqueue(async()=>{
  mode='claims';selected=null;filters.status='all';filters.event=key;
  filters.query='';$('search').value='';openTrips.add(key);
  await leaveDetail({scroll:false});$('claims').focus();
 });
}
window.addEventListener('online',()=>{if(state)ensureRates(state.records.map(effectiveRecord),updateAmounts,true);});
function showFiles(){
 const event=$('filesEvent').value;
 const rows=event?(groups.find(g=>g.key===event)?.rows||[]):state.records.map(effectiveRecord);
 $('resetFiles').hidden=!event;
 $('fileList').replaceChildren(fileList(rows,true)||el('p','muted','No linked files for this selection.'));
}
$('allFiles').onclick=()=>openFiles(filters.event);
function openFiles(key){
 $('workspaceDialog').close();
 $('filesEvent').replaceChildren(...Array.from($('eventFilter').options,o=>o.cloneNode(true)));
 $('filesEvent').value=key;
 showFiles();$('filesDialog').showModal();
};
$('filesEvent').onchange=showFiles;
$('resetFiles').onclick=()=>{$('filesEvent').value='';showFiles();$('filesEvent').focus();};
$('filesDialog').onclose=()=>{$('fileList').replaceChildren();$('workspace').focus();};
$('workspace').onclick=()=>$('workspaceDialog').showModal();
$('firstImport').onclick=()=>$('workspaceDialog').showModal();
$('importFile').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';$('workspaceDialog').close();enqueue(()=>importFile(f));});
$('applyMerge').onclick=()=>{const p=pending,keepLegacyIds=Array.from($('legacyChoices').querySelectorAll('input:checked'),x=>x.value);pending=null;$('review').close();if(p)enqueue(async()=>{showSource();if(raw!==p.raw)throw new Error('Workspace changed since review; import again');await commit(s=>merge(p.migrate?null:s,p.data,{keepLegacyIds}).state);undo=null;if(!p.migrate)setSource(p.stamp,p.refresh);});};
$('cancelMerge').onclick=()=>{pending=null;showSource();$('review').close();say('Import cancelled; existing records unchanged.');};
$('review').addEventListener('cancel',()=>{pending=null;showSource();say('Import cancelled; existing records unchanged.');});
$('outstanding').onclick=()=>nav('collect');$('all').onclick=()=>nav('all');$('claims').onclick=()=>nav('claims');
$('back').onclick=()=>enqueue(()=>leaveDetail({restore:true,focus:true}));
$('search').addEventListener('input',e=>{const v=e.target.value;enqueue(async()=>{filters.query=v;await leaveDetail({scroll:false});});});
$('sort').onchange=e=>{const v=e.target.value;enqueue(async()=>{filters.sort=v;await refreshView();});};
$('filter').onchange=e=>{const v=e.target.value;enqueue(async()=>{filters.status=v;await leaveDetail({scroll:false});});};
$('eventFilter').onchange=e=>{const v=e.target.value;enqueue(async()=>{filters.event=v;await leaveDetail({scroll:false});});};
$('export').onclick=()=>enqueue(async()=>{if(state){const m=await backup('reimbursement-backup.json',state,true);say(m||'Export cancelled.');}});
$('draftExport').onclick=()=>enqueue(async()=>{if(draft){const m=await backup('reimbursement-unsaved-draft.json',draft,true);say(m||'Export cancelled.');}});
$('clear').onclick=()=>{if(confirm('Clear reimbursement data from this browser? Export a backup first.'))enqueue(async()=>{await commit(()=>null,false,{notify:false});$('workspaceDialog').close();undo=null;selected=null;openTrips.clear();mode='all';filters.query=filters.event=$('search').value='';filters.status='all';await leaveDetail({scroll:false});detailRoute=null;listRoute=null;setSource(null,false);say('Local workspace cleared.');});};
// A full reload has no in-memory record context. Return to the preceding
// owned list entry instead of accumulating duplicate history entries.
if(route()==='detail'){render();history.back();}
else{history.replaceState({[NAV_KEY]:'list'},'');history.scrollRestoration='manual';render();}
// One-time Seattle duplicate cleanup; retain edited records for manual review.
if(state&&!blocked&&state.dataset_id==='2026-reimbursement'){
 const confirmed=state.records.find(r=>r.id==='2026-SEA-F01'&&r.merchant==='Delta'&&r.amount===736.8&&r.document_status==='available');
 const obsolete=r=>r.id!=='2026-SEA-F01'&&r.event==='AcademyHealth'&&r.location==='Seattle, WA'&&r.category==='airfare'&&!r.merchant&&r.amount===null&&r.document_status==='missing'&&r.travel_start==='2026-06-01'&&r.travel_end==='2026-06-03'&&!r.notes&&r.claim_status==='unverified'&&r.status_origin!=='user'&&!Object.keys(r.booking_overrides||{}).length&&!r.files?.length&&!r.event_folder_url&&!(r.references||[]).length&&!(r.booking_identifiers||[]).length;
 if(confirmed&&state.records.some(obsolete))enqueue(()=>commit(s=>({...s,records:s.records.filter(r=>!obsolete(r))})));
}
if(state&&!blocked&&state.records.some(needsLegacyReview)){const proposed=merge(null,state);showReview(proposed,state,true);}

const sourceKey='labs.reimbursement.driveSource';
const refreshDrive=$('refresh'),syncStatus=$('sync');
const source=el('input'),saveSource=el('button','','Save Drive link'),openDrive=el('button','','Open Drive');
source.type='url';source.placeholder='Google Drive JSON link';source.setAttribute('aria-label','Google Drive JSON source');
source.value=localStorage.getItem(sourceKey)||'';
function driveUrl(){const u=new URL(source.value.trim());if(u.origin!=='https://drive.google.com'||!/^\/file\/d\/[A-Za-z0-9_-]+\/view\/?$/.test(u.pathname))throw Error('Enter a Google Drive file link');return u;}
saveSource.onclick=()=>{try{localStorage.setItem(sourceKey,driveUrl().href);say('Drive source saved locally.');}catch(e){say(e.message);}};
openDrive.onclick=()=>{try{window.open(driveUrl().href,'_blank','noopener,noreferrer');}catch(e){say(e.message);}};
$('importFile').closest('label').before(source,saveSource,openDrive);
const stampKey='labs.reimbursement.sourceStamp';
let lastSource='Manual';
function showSource(){syncStatus.textContent=lastSource;}
function setSource(date,refresh){
 lastSource=date?(refresh?'Synced':'Imported')+' · '+date.toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'}):refresh?'Refreshed':'Manual';
 showSource();
 try{
  if(state)localStorage.setItem(stampKey,JSON.stringify({id:state.dataset_id,label:lastSource}));
  else localStorage.removeItem(stampKey);
 }catch{/* The timestamp is optional when storage is full. */}
}
try{
 const saved=JSON.parse(localStorage.getItem(stampKey));
 if(state&&saved?.id===state.dataset_id&&typeof saved.label==='string')lastSource=saved.label;
}catch{/* A missing timestamp must not block local work. */}
showSource();
refreshDrive.onclick=()=>{
 if(!source.value.trim()){$('workspaceDialog').showModal();source.focus();return;}
 refreshDrive.disabled=true;syncStatus.textContent='Refreshing…';
 enqueue(async()=>{try{
 const u=driveUrl();localStorage.setItem(sourceKey,u.href);
 const id=u.pathname.split('/')[3];
 const response=await fetch('https://drive.google.com/uc?export=download&id='+encodeURIComponent(id),{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Drive HTTP '+response.status);
 const file=await response.blob();if(file.size>MAX_BYTES)throw Error('Manifest exceeds 1 MB');
 await importFile(file,true);
 }catch(e){
  syncStatus.textContent='Sync failed · '+lastSource;
  say('Refresh failed. Use Open Drive and Import JSON. Existing data retained.');
  if(!$('workspaceDialog').open)$('workspaceDialog').showModal();
 }
 finally{refreshDrive.disabled=false;}});
};
