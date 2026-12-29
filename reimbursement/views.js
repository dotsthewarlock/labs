import {total,eventName,dollars,nonExpense,tentative} from './trips.js?v=20261229-r242';
import {rateFor,assessmentDate} from './fx.js?v=20261229-r242';
import {attachments,folderLink,packageType} from './files.js?v=20261229-r242';
import {el,button,link,field,copy} from '../shared/ui.js?v=20261229-r242';
import {DOC,CLAIM,money,travel,purchase,counts,effectiveStatus,isOutstanding,needsLegacyReview} from './model.js?v=20261229-r242';
import {retrieval,ID_LABELS} from './merchants.js?v=20261229-r242';
const docLabels={missing:'Locate booking',placeholder:'Receipt needed',available:'Acquired',not_applicable:'Not applicable'};
const claimLabels={unverified:'Unverified',not_submitted:'Not submitted',submitted:'Submitted',reimbursed:'Reimbursed',not_applicable:'Not applicable'};
export const documentLabel=s=>docLabels[s]||s;
const opts=(values,labels)=>values.map(v=>[v,labels[v]]);
const merchant=r=>r.merchant||(r.category==='hotel'?'Unknown hotel':'Unknown airline');
const item=r=>r.category==='hotel'?'Hotel folio':r.route||'Airfare';
function status(r,claim=false){const s=claim?r.claim_status:effectiveStatus(r);return el('span','status '+s,claim?claimLabels[s]:docLabels[s]+(needsLegacyReview(r)?' · review':''));}
export const needsClaim=r=>!nonExpense(r)&&['unverified','not_submitted'].includes(r.claim_status);
export {eventName};
export function summary(records,groups){
 const c=counts(records),headline=el('span','headline'),overview=el('span');
 overview.textContent=groups.length+' trips · '+records.filter(r=>!nonExpense(r)&&!tentative(r)).length+' expenses · '+attachments(records).length+' documents';
 headline.append(overview,usd(records));
 const metrics=[el('small','',c.available+' of '+(c.available+c.outstanding)+' acquired · '+c.outstanding+' to collect'),
  el('small','',c.placeholder+' receipts needed · '+c.missing+' to locate'),
  el('small','',records.filter(needsClaim).length+' need review · '+c.reimbursed+' reimbursed')];
 return {headline,metrics};
}
const dateFmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
export const spanDates=g=>dateFmt.formatRange(new Date(g.start),new Date(g.end));
function dynamic(render,cls=''){
 const node=el('span',cls);
 node.dataset.valuation='';
 node.refreshAmount=()=>{node.textContent=render();};
 node.refreshAmount();
 return node;
}
export function updateAmounts(){
 document.querySelectorAll('[data-valuation]').forEach(n=>n.refreshAmount());
}
const usd=rows=>dynamic(()=>dollars(rows),'usd');
function receiptValue(r){
 if(nonExpense(r))return 'N/A';
 if(tentative(r))return 'Unconfirmed';
 if(r.currency==='CAD'&&!rateFor(r))return 'C$'+r.amount.toFixed(2)+' pending';
 return dollars([r]);
}
const shortDate=new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",timeZone:"UTC"});
function labelFor(r,f){
 if(!f)return [merchant(r),nonExpense(r)?'No expense':'Missing document'];
 const parts=f.name.replace(/\.[^.]+$/,'').split('_');
 const date=/^\d{4}-\d\d-\d\d$/.test(parts[0])?parts[0]:assessmentDate(r);
 const route=parts.find(v=>/^[A-Z]{3}(-[A-Z]{3})+$/.test(v))||r.route;
 const flights=parts.filter(x=>/^(DL|AC|AA|WN)\d{1,4}$/.test(x));
 const role=f.type?.replaceAll('_',' ')||(!f.name?'Document':parts.find(x=>/folio|reissue|receipt|itinerary|cancel/i.test(x))||'Document');
 const name=r.merchant||(['Hotel','Flight'].includes(parts[2])&&parts[3])||merchant(r);
 return [[name,route].filter(Boolean).join(' · '),[r.category==='hotel'?'Hotel':'Flight',role,date&&shortDate.format(new Date(date)),flights.join('/')].filter(Boolean).join(' · ')];
}
function iconLink(label,url,path){
 const a=link('',url,'doc-link');
 a.setAttribute('aria-label',label);a.title=label;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 p.setAttribute('d',path);svg.append(p);a.append(svg);return a;
}
function documentRow(r,f,primary,selected,onSelect){
 const row=el('div','doc-row'),[title,sub]=labelFor(r,f);
 const b=button('',()=>onSelect(r.id),primary?'expense':'support',selected&&primary);
 if(primary)b.dataset.recordId=r.id;
 b.title=f?.name||title;
 const info=el('span','doc-info');
 info.append(el('strong','',title),el('small','',sub));
 b.append(info,primary&&!nonExpense(r)?dynamic(()=>receiptValue(r),'usd'):el('span','usd','—'));
 row.append(b);
 if(f){
  const name=f.name||title+' '+sub;
  row.append(iconLink('Open '+name,f.open,'M14 4h6v6M20 4L10 14M10 5H4v15h15v-6'),
   iconLink('Download '+name,f.download,'M12 3v12M6 9l6 6 6-6M4 16v4h16v-4'));
 }
 return row;
}
function renderDocs(body,r,seen,selected,onSelect){
 const docs=attachments([r]).filter(f=>!seen.has(f.id));
 const rank=f=>/^(receipt|original_receipt|folio|folio_[ab]|final_folio)$/i.test(f.type)?0:/itinerary|reissue|cancel|history|support|confirmation|transcript/i.test(f.type+' '+f.name)?2:1;
 docs.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name));
 // A URL alone does not identify which of multiple attachments proves a charge.
 const primary=docs.filter(f=>rank(f)===0);
 const main=primary.length===1?primary[0]:docs.length===1&&rank(docs[0])<2?docs[0]:null;
 if(!main&&docs.length&&!nonExpense(r)){
  const group=el('div','scope',merchant(r)+' · Expense total ');
  group.append(usd([r]));body.append(group);
 }
 if(!docs.length)body.append(documentRow(r,null,true,selected,onSelect));
 for(const f of docs){
  seen.add(f.id);
  const row=documentRow(r,f,f===main,selected,onSelect);
  if(!main&&f===docs[0]){
   const b=row.querySelector('button');b.dataset.recordId=r.id;b.className='expense';
  }
  body.append(row);
 }
}
export function tripView(g,visibleIds,selected,actions){
 const box=el('details','trip'),head=el('summary','trip-head');
 box.dataset.trip=g.key;
 box.open=actions.open.has(g.key);
 box.ontoggle=()=>{
  if(!box.isConnected)return;
  if(box.open)actions.open.add(g.key);else actions.open.delete(g.key);
 };
 const items=g.rows.filter(r=>!nonExpense(r)&&!tentative(r));
 const eligible=items.filter(r=>r.claim_status!=='not_applicable');
 const submitted=eligible.filter(r=>['submitted','reimbursed'].includes(r.claim_status)).length;
 const matched=g.rows.filter(r=>visibleIds.has(r.id));
 const info=el('span','trip-info');
 const progress=submitted?' · '+submitted+'/'+eligible.length+' submitted':'';
 info.append(el('strong','',g.name),el('small','',spanDates(g)+progress));
 head.title=g.name;
 head.append(info,usd(items));
 box.append(head);
 const body=el('div','trip-body');
 if(matched.length!==g.rows.length)body.append(el('small','scope',matched.length+' of '+g.rows.length+' shown · totals cover the full trip'));
 const totals=el('div','category-totals'),seen=new Set();
 for(const [category,title] of [['airfare','Flights'],['hotel','Hotels']]){
  const rows=matched.filter(r=>r.category===category).sort((a,b)=>(assessmentDate(a)||a.travel_start).localeCompare(assessmentDate(b)||b.travel_start));
  for(const r of rows)renderDocs(body,r,seen,r.id===selected,actions.select);
  const all=items.filter(r=>r.category===category);
  if(all.length){
   const part=el('span','',title+' ');part.append(usd(all));totals.append(part);
  }
 }
 if(items.length)body.append(totals);
 if(items.some(r=>r.currency==='CAD'))body.append(el('small','fx-note','* Bank of Canada conversion to USD. Pending amounts excluded.'));
 const links=el('div','trip-links');
 const folders=new Set(g.rows.map(r=>folderLink(r.event_folder_url)).filter(Boolean));
 for(const url of folders)links.append(link('Open folder',url));
 body.append(links);
 const packages=attachments(g.rows,true);
 if(packages.length===1&&items.length&&items.every(r=>r.amount_basis==='documented'&&effectiveStatus(r)==='available'&&(r.currency!=='CAD'||r.fx))){
  const zip=packages[0];
  packageType(g.rows).then(type=>{
   if(zip.type===type&&zip.name.endsWith('_USD'+(Number(total(items).sum)/100).toFixed(2)+'.zip'))
    links.append(link('Download ZIP',zip.download,'zip'));
  }).catch(()=>{});
 }
 box.append(body);
 return box;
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
 const docs=attachments([r]);
 if(docs.length){
  const names=el('details','files');names.append(el('summary','','Document names'));
  for(const f of docs)names.append(link(f.name||labelFor(r,f).join(' · '),f.open));
  root.append(names);
 }
 const anchor=document.createComment('Claim controls');
 if(r.confirmation)root.append(el('p','detail-confirmation',r.confirmation));
 root.append(el('p','detail-meta',travel(r)),el('p','detail-meta','Purchase: '+purchase(r)),dynamic(()=>receiptValue(r),'detail-amount'));
 if(r.currency==='CAD')root.append(dynamic(()=>{
  const fx=rateFor(r);
  const note=fx?'Bank of Canada · '+fx.effective+' · 1 USD = '+fx.rate+' CAD':assessmentDate(r)?'Rate unavailable':r.category==='hotel'?'Checkout date needed':'Purchase date needed';
  return money(r)+' · '+note;
 },'detail-meta'));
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
