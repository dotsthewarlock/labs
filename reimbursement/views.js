import {el,button,metric,field} from '../shared/ui.js?v=20261203-reimbursement-r1';
import {DOC,CLAIM,money,travel,purchase,counts} from './model.js?v=20261203-reimbursement-r1';
const labels={missing:'Missing',available:'Available',not_applicable:'Not applicable',unverified:'Unverified',not_submitted:'Not submitted',submitted:'Submitted',reimbursed:'Reimbursed'};
const opts=values=>values.map(v=>[v,labels[v]]);
export function summary(records){const c=counts(records);return [metric('Events',c.events,'Conference / location'),metric('Missing',c.missing,'Receipt collection',c.missing?'danger':''),metric('Available',c.available,'Evidence located','good'),metric('Reimbursed',c.reimbursed,'User-confirmed claims')];}
export function record(r,edit){
 const node=el('article','card expense');node.dataset.recordId=r.id;
 const head=el('div','expense-head');const primary=el('div','identity');
 const title=el('h2','pnr',r.confirmation||'Confirmation unknown');primary.append(title);
 const identifiers=r.identifiers.join(' · ');
 if(identifiers)primary.append(el('small','identifiers',identifiers));
 const status=el('span','status '+r.document_status,labels[r.document_status]);
 head.append(primary,status);node.append(head);
 const facts=el('div','facts');const event=el('div','event');
 event.append(el('strong','',r.event+' · '+r.location),el('span','muted',r.category==='hotel'?'Hotel folio':r.route||'Airfare'));
 const dates=el('div','dates');dates.append(el('strong','',travel(r)),el('small','', 'Purchase: '+purchase(r)));
 const amount=el('div','amount');amount.append(el('strong','',money(r)),el('small','',r.merchant||'Merchant unknown'));
 facts.append(event,dates,amount);node.append(facts);
 if(r.details)node.append(el('p','details',r.details));
 const actions=el('div','fields statuses');
 const doc=field('Document status','select',r.document_status,v=>edit(r.id,'document_status',v,true),opts(DOC));
 const claim=field('Claim status','select',r.claim_status,v=>edit(r.id,'claim_status',v,true),opts(CLAIM));
 doc.querySelector('select').setAttribute('aria-label','Document status '+r.id);claim.querySelector('select').setAttribute('aria-label','Claim status '+r.id);
 actions.append(doc,claim);node.append(actions);
 const notes=el('label','field note');notes.append(el('small','','Working notes'));
 const input=el('textarea');input.value=r.notes;input.rows=2;input.maxLength=4000;input.placeholder='Search results, follow-up, reimbursement notes';input.setAttribute('aria-label','Working notes '+r.id);
 input.addEventListener('input',()=>edit(r.id,'notes',input.value,false));notes.append(input);node.append(notes);
 if(r.references.length){const d=el('details','refs');d.append(el('summary','','Archive references ('+r.references.length+')'));const ul=el('ul');for(const ref of r.references)ul.append(el('li','',ref));d.append(ul);node.append(d);}
 return node;
}
