import {el,button,metric,field,link,copy} from '../shared/ui.js?v=20261203-reimbursement-r1a';
import {DOC,CLAIM,money,travel,purchase,counts,effectiveStatus,isOutstanding,needsLegacyReview,receiptHelp} from './model.js?v=20261203-reimbursement-r1a';
const labels={missing:'Missing',placeholder:'Placeholder',available:'Available',not_applicable:'Not applicable',unverified:'Unverified',not_submitted:'Not submitted',submitted:'Submitted',reimbursed:'Reimbursed'};
const opts=values=>values.map(v=>[v,labels[v]]);
export function summary(records){const c=counts(records);return [metric('Available',c.available,'Authoritative receipts','good'),metric('Placeholders',c.placeholder,'Official receipt needed'),metric('Missing',c.missing,'Locate booking',c.missing?'danger':''),metric('Outstanding',c.outstanding,'Acquisition tasks',c.outstanding?'danger':'')];}
export function record(r,edit){
 const node=el('article','card expense');node.dataset.recordId=r.id;
 const head=el('div','expense-head');const primary=el('div','identity');
 const title=el('h2','pnr',r.confirmation||'Confirmation unknown');primary.append(title);
 if(r.confirmation){
  const copyStatus=el('small','copy-status','');copyStatus.setAttribute('role','status');
  const b=button('Copy confirmation',async()=>{try{await copy(r.confirmation);copyStatus.textContent='Copied.';}catch{copyStatus.textContent='Copy unavailable; select the confirmation text manually.';}},'copy-confirm');
  b.setAttribute('aria-label','Copy confirmation '+r.id);primary.append(b,copyStatus);
 }
 const identifiers=r.identifiers.join(' · ');
 if(identifiers)primary.append(el('small','identifiers',identifiers));
 const effective=effectiveStatus(r);const status=el('span','status '+effective,labels[effective]+(needsLegacyReview(r)?' · review':''));
 head.append(primary,status);node.append(head);
 const facts=el('div','facts');const event=el('div','event');
 event.append(el('strong','',r.event+' · '+r.location),el('span','muted',r.category==='hotel'?'Hotel folio':r.route||'Airfare'));
 const dates=el('div','dates');dates.append(el('strong','',travel(r)),el('small','', 'Purchase: '+purchase(r)));
 const amount=el('div','amount');amount.append(el('strong','',money(r)),el('small','',r.merchant||'Merchant unknown'));
 facts.append(event,dates,amount);node.append(facts);
 if(r.details)node.append(el('p','details',r.details));
 if(isOutstanding(r)){
  const help=receiptHelp(r.merchant);if(help)node.append(link(help.label,help.url,'receipt-help'));
  if(needsLegacyReview(r))node.append(el('p','details','Legacy status needs review. Select the status explicitly or import the updated dataset.'));
 }
 const actions=el('div','fields statuses');
 const doc=field('Document status','select',effective,v=>edit(r.id,'document_status',v,true),opts(DOC));
 const claim=field('Claim status','select',r.claim_status,v=>edit(r.id,'claim_status',v,true),opts(CLAIM));
 doc.querySelector('select').setAttribute('aria-label','Document status '+r.id);claim.querySelector('select').setAttribute('aria-label','Claim status '+r.id);
 actions.append(doc,claim);node.append(actions);
 if(needsLegacyReview(r)){const confirm=button('I already acquired the official receipt',()=>edit(r.id,'document_status','available',true));node.append(confirm);}
 const notes=el('label','field note');notes.append(el('small','','Working notes'));
 const input=el('textarea');input.value=r.notes;input.rows=2;input.maxLength=4000;input.placeholder='Search results, follow-up, reimbursement notes';input.setAttribute('aria-label','Working notes '+r.id);
 input.addEventListener('input',()=>edit(r.id,'notes',input.value,false));notes.append(input);node.append(notes);
 if(r.references.length){const d=el('details','refs');d.append(el('summary','','Archive references ('+r.references.length+')'));const ul=el('ul');for(const ref of r.references)ul.append(el('li','',ref));d.append(ul);node.append(d);}
 return node;
}
