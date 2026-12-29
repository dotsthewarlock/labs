import {attachments,folderLink} from './files.js?v=20261228-r230';
import {el,button,link,field,copy} from '../shared/ui.js?v=20261228-r230';
import {DOC,CLAIM,money,travel,purchase,counts,outstandingValues,effectiveStatus,isOutstanding,needsLegacyReview} from './model.js?v=20261228-r230';
import {retrieval,ID_LABELS} from './merchants.js?v=20261228-r230';
const docLabels={missing:'Locate booking',placeholder:'Receipt needed',available:'Acquired',not_applicable:'Not applicable'};
const claimLabels={unverified:'Unverified',not_submitted:'Not submitted',submitted:'Submitted',reimbursed:'Reimbursed',not_applicable:'Not applicable'};
export const documentLabel=s=>docLabels[s]||s;
const opts=(values,labels)=>values.map(v=>[v,labels[v]]);
function dateShort(r){const fmt=new Intl.DateTimeFormat('en-CA',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});const d=s=>fmt.format(new Date(s+'T00:00:00Z'));return d(r.travel_start)+(r.travel_end===r.travel_start?'':' – '+d(r.travel_end))+(r.date_precision==='search_window'?'*':'');}
const merchant=r=>r.merchant||(r.category==='hotel'?'Unknown hotel':'Unknown airline');
const item=r=>r.category==='hotel'?'Hotel folio':r.route||'Airfare';
function status(r,claim=false){const s=claim?r.claim_status:effectiveStatus(r);return el('span','status '+s,claim?claimLabels[s]:docLabels[s]+(needsLegacyReview(r)?' · review':''));}
export const needsClaim=r=>['unverified','not_submitted'].includes(r.claim_status);
export const eventName=r=>r.event+' · '+r.location;
export function fileList(records,all=false){
 const files=attachments(records);
 const folders=new Map();
 for(const r of records){
  const url=folderLink(r.event_folder_url);
  if(url)folders.set(url,eventName(r));
 }
 if(!files.length&&!folders.size)return null;
 const box=el(all?'div':'details','files');
 if(!all)box.append(el('summary','',files.length?'Files ('+files.length+')':'Event folder'));
 for(const [url,name] of folders)box.append(link(all?name+' · Open folder':'Open event folder',url));
 for(const f of files){
  const row=el('div','file-row'),name=el('span','',f.name);
  if(all)name.append(el('small','',merchant(f.record)+' · '+eventName(f.record)));
  row.append(name);
  for(const [label,url] of [['Open',f.open],['Download',f.download]]){
   const a=link(label,url);a.setAttribute('aria-label',label+' '+f.name);row.append(a);
  }
  box.append(row);
 }
 return box;
}
export function summary(records,mode){
 const c=counts(records),v=outstandingValues(records),primary=el('div','summary-primary'),second=el('div','summary-secondary'),values=el('div','summary-values');
 if(mode==='claims'){
  const submitted=records.filter(r=>r.claim_status==='submitted').length;
  primary.append(el('small','','Claims'),el('strong','',c.reimbursed+' reimbursed'),el('small','',submitted+' submitted'));
  second.append(el('strong','',records.filter(needsClaim).length+' require review'),el('small','','Receipt status is independent of claim status.'));
  values.append(el('small','','Events'),el('strong','',c.events));
 }else{
  primary.append(el('small','','Receipt collection'),el('strong','',c.outstanding+' to collect'),el('small','',c.events+' events · '+records.length+' expenses'));
  const total=c.available+c.outstanding,p=el('progress');p.max=total||1;p.value=c.available;p.setAttribute('aria-label','Authoritative receipt acquisition progress');
  second.append(el('strong','',c.available+' of '+total+' acquired · '+(total?Math.round(c.available/total*100):100)+'%'),p,el('small','',c.placeholder+' receipts needed · '+c.missing+' to locate'));
  values.append(el('small','','Known outstanding value'));
  if(!Object.keys(v.sums).length)values.append(el('strong','','—'));
  for(const [currency,amount] of Object.entries(v.sums).sort())values.append(el('strong','',money({currency,amount,amount_basis:'documented'})));
  if(v.unknown)values.append(el('small','',v.unknown+' unknown '+(v.unknown===1?'value':'values')));
 }
 const headline=el('span','headline');
 headline.append(primary.querySelector('strong'),second.querySelector('strong'));
 return {headline,metrics:[primary,second,values]};
}
export function listRow(r,selected,onSelect,mode){
 const b=el('button','expense');b.type='button';b.dataset.recordId=r.id;b.setAttribute('aria-pressed',String(selected));b.onclick=()=>onSelect(r.id);
 const a=el('span','row-main'),z=el('span','row-end');
 a.append(el('strong','',merchant(r)),el('span','',r.event+' · '+r.location),el('small','',item(r)+' · '+dateShort(r)+(r.confirmation?' · '+r.confirmation:'')));
 const count=attachments([r]).length;
 const badges=el('span','badges');
 if(count){
  const chip=el('span','attachment',count);
  chip.setAttribute('aria-label',count+' files');
  chip.title=count+' files';
  badges.append(chip);
 }
 badges.append(status(r,mode==='claims'));
 z.append(el('strong','',money(r)),badges);b.append(a,z);return b;
}
function section(title){const s=el('section','detail-section');s.append(el('h3','',title));return s;}
function actionLink(entry,say,primary=false){
 const a=el('a','action-link'+(primary?' primary-action':''),(entry.identifier?'Copy & open ':'Open ')+entry.name+' · '+entry.label);
 a.href=entry.url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';
 // Native link navigation retains browser user activation; clipboard transfer is local.
 a.addEventListener('click',()=>{if(entry.identifier)copy(entry.identifier.value).then(()=>say('Copied '+ID_LABELS[entry.identifier.kind]+'. Paste it in the merchant portal.')).catch(()=>say('Clipboard unavailable; copy the identifier manually.'));});
 return a;
}
export function detail(r,handlers,mode){
 const {edit,acquire,resolve,say}=handlers;const root=el('div','detail-content');
 const header=el('div','detail-head'),identity=el('div');identity.append(el('h2','',merchant(r)),el('p','detail-meta',r.event+' · '+r.location+' · '+item(r)));header.append(identity,status(r));root.append(header);
 const files=fileList([r]);
 if(files)root.append(files);
 const anchor=document.createComment('Claim controls');
 if(r.confirmation)root.append(el('p','detail-confirmation',r.confirmation));
 root.append(el('p','detail-meta',travel(r)),el('p','detail-meta','Purchase: '+purchase(r)),el('p','detail-amount',money(r)));
 if(mode==='claims')root.append(anchor);
 if(r.booking_agency)root.append(el('p','detail-meta','Booked through '+r.booking_agency));
 if(r.details)root.append(el('p','hint muted',r.details));
 const retrievalInfo=retrieval(r),ident=section('Booking identifiers');
 for(const x of r.booking_identifiers){const line=el('div','identifier-row'),value=el('div','identifier-value');value.append(el('small','',ID_LABELS[x.kind]),el('strong','',x.value));const b=button('Copy',async()=>{try{await copy(x.value);say(ID_LABELS[x.kind]+' copied.');}catch{say('Clipboard unavailable; select the identifier manually.');}});b.setAttribute('aria-label','Copy '+ID_LABELS[x.kind]+' '+x.value);line.append(value,b);ident.append(line);}
 if(!r.booking_identifiers.length)ident.append(el('p','hint','No booking identifier recorded.'));
 ident.append(button(isOutstanding(r)?'Resolve / edit booking':'Edit booking details',()=>resolve(r.id)));
 if(retrievalInfo.primary||isOutstanding(r)){
  const retrieve=section('Receipt retrieval');
  if(retrievalInfo.agencyRequired)retrieve.append(el('p','hint','Airline excludes agency-issued tickets from its receipt portal; use booking agency for the purchase receipt.'));
  for(const [i,entry] of [retrievalInfo.primary,retrievalInfo.alternate].filter(Boolean).entries()){
   retrieve.append(actionLink(entry,say,i===0),el('p','hint',(entry.identifier?'Copies '+ID_LABELS[entry.identifier.kind]+': '+entry.identifier.value+' · ':'')+entry.hint));
   if(entry.help){const a=el('a','',entry.name+' receipt help');a.href=entry.help;a.target='_blank';a.rel='noopener noreferrer';retrieve.append(a);}
  }
  if(!retrievalInfo.primary)retrieve.append(el('p','hint','Locate the merchant in your booking histories, email or statements. Add the details above.'));
  if(isOutstanding(r))retrieve.append(button('Receipt acquired',()=>acquire(r.id),'acquire-action'));
  if(needsLegacyReview(r))retrieve.append(el('p','hint','Legacy evidence status needs review; verify the official receipt before marking acquired.'));
  root.append(retrieve);
 }
 root.append(ident);
 const notes=section('Working notes'),label=el('label','field note'),ta=el('textarea');ta.value=r.notes;ta.rows=3;ta.maxLength=4000;ta.placeholder='Search results, follow-up, claim notes';ta.setAttribute('aria-label','Working notes '+r.id);ta.addEventListener('input',()=>edit(r.id,'notes',ta.value,false));label.append(el('span','sr-only','Working notes'),ta);notes.append(label);root.append(notes);
 const controls=section(mode==='claims'?'Claim review':'Status and evidence');const doc=field('Document status','select',effectiveStatus(r),v=>edit(r.id,'document_status',v,true),opts(DOC,docLabels)),claim=field('Claim status','select',r.claim_status,v=>edit(r.id,'claim_status',v,true),opts(CLAIM,claimLabels));doc.querySelector('select').setAttribute('aria-label','Document status '+r.id);claim.querySelector('select').setAttribute('aria-label','Claim status '+r.id);controls.append(mode==='claims'?claim:doc,mode==='claims'?doc:claim);
 const other=r.references.filter(x=>!/(?:https?:|www\.|drive\.google\.com)/i.test(x));
 if(other.length){
  const d=el('details','refs'),ul=el('ul');
  d.append(el('summary','','Archive references ('+other.length+')'),ul);
  for(const ref of other)ul.append(el('li','',ref));
  controls.append(d);
 }
 if(mode==='claims')anchor.replaceWith(controls,notes);
 else root.append(controls);
 return root;
}
