export const KEY='labs.reimbursement.v1';
export const MAX_BYTES=1024*1024;
export const DOC=['missing','placeholder','available','not_applicable'];
export const ORIGIN=['source','user','legacy'];
export const needsLegacyReview=r=>r.status_origin==='legacy'&&r.document_status!==r.evidence_status;
export function effectiveStatus(r){return needsLegacyReview(r)?r.evidence_status:r.document_status;}
export const isOutstanding=r=>['missing','placeholder'].includes(effectiveStatus(r));
export const CLAIM=['unverified','not_submitted','submitted','reimbursed','not_applicable'];
const fields=['id','confirmation','merchant','event','location','category','route','purchase_date','travel_start','travel_end','date_precision','amount','currency','amount_basis','document_status','claim_status','references','identifiers','details','notes','evidence_status','status_origin'];
const sourceFields=fields.filter(k=>!['id','document_status','claim_status','notes','status_origin'].includes(k));
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fail=m=>{throw new Error(m)};
function allowed(x,keys,label){if(!object(x)||Object.keys(x).some(k=>!keys.includes(k)))fail('Invalid or unsupported '+label+' fields');}
function str(x,label,max=240,nullable=false){if(x==null&&nullable)return null;if(typeof x!=='string'||x.length>max||(!nullable&&!x.trim()))fail('Invalid '+label);return x;}
function optional(x,label,max=2000){if(x===undefined||x===null)return '';if(typeof x!=='string'||x.length>max)fail('Invalid '+label);return x;}
function date(x,label){if(x===null||x===undefined)return null;if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x)fail('Invalid '+label);return x;}
function member(x,list,label){if(!list.includes(x))fail('Invalid '+label);return x;}
function strings(x,label,max=120){if(x===undefined)return [];if(!Array.isArray(x)||x.length>max)fail('Invalid '+label);return x.map(v=>str(v,label,500));}
export function validate(input){
 allowed(input,['schema_version','dataset_id','records'],'workspace');
 if(input.schema_version!==1)fail('Unsupported schema version');
 const dataset_id=str(input.dataset_id,'dataset ID',100);
 if(!/^[A-Za-z0-9_-]+$/.test(dataset_id))fail('Invalid dataset ID');
 if(!Array.isArray(input.records)||input.records.length>500)fail('Invalid record count');
 const seen=new Set();
 const records=input.records.map(x=>{
  allowed(x,fields,'record');
  const id=str(x.id,'record ID',100);
  if(!/^[A-Za-z0-9_-]+$/.test(id)||seen.has(id))fail('Invalid or duplicate record ID');seen.add(id);
  const start=date(x.travel_start,'travel start'),end=date(x.travel_end,'travel end');
  if(!start||!end||end<start)fail('Invalid travel date range');
  const amount=x.amount===null?null:x.amount;
  if(amount!==null&&(typeof amount!=='number'||!Number.isFinite(amount)||amount<0||amount>1e9))fail('Invalid amount');
  const currency=x.currency===null?null:x.currency;
  if(amount===null?currency!==null:typeof currency!=='string'||!['USD','CAD'].includes(currency))fail('Amount/currency mismatch (USD or CAD supported)');
  const basis=member(x.amount_basis,['documented','estimated','unknown'],'amount basis');
  if((amount===null)!==(basis==='unknown'))fail('Amount basis mismatch');
  const document_status=member(x.document_status,DOC,'document status');
  const references=strings(x.references,'references');
  if((x.evidence_status===undefined)!==(x.status_origin===undefined))fail('Incomplete evidence/status provenance');
  const status_origin=x.status_origin===undefined?'legacy':member(x.status_origin,ORIGIN,'status origin');
  const inferred=document_status==='available'&&references.length&&references.every(r=>/Email(?:Receipt|Record)/i.test(r))?'placeholder':document_status;
  const evidence_status=x.evidence_status===undefined?inferred:member(x.evidence_status,DOC,'evidence status');
  if(status_origin==='source'&&document_status!==evidence_status)fail('Source status must match evidence');
  return {id,confirmation:str(x.confirmation,'confirmation',120,true),merchant:str(x.merchant,'merchant',240,true),event:str(x.event,'event'),location:str(x.location,'location'),category:member(x.category,['airfare','hotel'],'category'),route:optional(x.route,'route',240),purchase_date:date(x.purchase_date,'purchase date'),travel_start:start,travel_end:end,date_precision:member(x.date_precision,['confirmed','search_window'],'date precision'),amount,currency,amount_basis:basis,document_status,evidence_status,status_origin,claim_status:member(x.claim_status,CLAIM,'claim status'),references,identifiers:strings(x.identifiers,'identifiers'),details:optional(x.details,'details'),notes:optional(x.notes,'notes',4000)};
 });
 return {schema_version:1,dataset_id,records};
}
export function parse(text){if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)fail('File exceeds 1 MB limit');return validate(JSON.parse(text));}
export function merge(current,incoming,{keepLegacyIds=[]}={}){
 const next=validate(incoming),conflicts=[],keep=new Set(keepLegacyIds);
 function resolveLegacy(r,source){
  if(r.status_origin==='user')return {document_status:r.document_status,status_origin:'user'};
  if(r.status_origin==='legacy'&&r.document_status!==source){
   conflicts.push({id:r.id,key:'document_status',before:r.document_status,after:source,ambiguous:true});
   if(keep.has(r.id))return {document_status:r.document_status,status_origin:'user'};
  }
  return {document_status:source,status_origin:r.status_origin==='legacy'&&r.document_status===source?'legacy':'source'};
 }
 function add(r){return r.status_origin==='legacy'?{...r,...resolveLegacy(r,r.evidence_status)}:r;}
 if(!current)return {state:validate({...next,records:next.records.map(add)}),conflicts};
 const old=validate(current);if(old.dataset_id!==next.dataset_id)fail('Dataset ID differs. Export your backup, then clear local data before importing a different dataset.');
 const byId=new Map(next.records.map(r=>[r.id,r]));
 const records=old.records.map(r=>{
  const n=byId.get(r.id);if(!n)return add(r);byId.delete(r.id);
  for(const key of sourceFields)if(JSON.stringify(r[key])!==JSON.stringify(n[key]))conflicts.push({id:r.id,key,before:r[key],after:n[key]});
  return {...n,...resolveLegacy(r,n.evidence_status),claim_status:r.claim_status,notes:r.notes};
 });
 return {state:validate({...old,records:[...records,...Array.from(byId.values(),add)]}),conflicts};
}
export function visible(records,{outstanding=true,query='',sort='asc'}={}){
 const q=query.trim().toLowerCase();
 return records.filter(r=>(!outstanding||isOutstanding(r))&&(!q||[r.id,r.confirmation,r.merchant,r.event,r.location,r.category,r.route,r.travel_start,r.travel_end,r.purchase_date,r.amount,r.currency,...r.identifiers,...r.references,r.details,r.notes].join(' ').toLowerCase().includes(q))).sort((a,b)=>(sort==='desc'?-1:1)*(a.travel_start.localeCompare(b.travel_start)||a.id.localeCompare(b.id)));
}
export function counts(records){return {events:new Set(records.map(r=>r.event+'|'+r.location)).size,missing:records.filter(r=>effectiveStatus(r)==='missing').length,placeholder:records.filter(r=>effectiveStatus(r)==='placeholder').length,available:records.filter(r=>effectiveStatus(r)==='available').length,outstanding:records.filter(isOutstanding).length,reimbursed:records.filter(r=>r.claim_status==='reimbursed').length};}
export const money=r=>r.amount===null?'TBD':r.currency+' '+r.amount.toLocaleString('en-CA',{minimumFractionDigits:2,maximumFractionDigits:2})+(r.amount_basis==='estimated'?' (est.)':'');
const displayDate=d=>new Intl.DateTimeFormat('en-CA',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
export const travel=r=>displayDate(r.travel_start)+(r.travel_start===r.travel_end?'':' – '+displayDate(r.travel_end))+(r.date_precision==='search_window'?' · search window':'');
export const purchase=r=>r.purchase_date?displayDate(r.purchase_date):'Unknown';

// Public official support destinations only. Never append private identifiers.
export function receiptHelp(merchant){
 const name=(merchant||'').trim().toLowerCase();
 if(name.includes('capital one'))return {label:'Capital One Travel support',url:'https://www.capitalone.com/help-center/capital-one-travel/'};
 if(name.includes('palazzo')||name.includes('venetian'))return {label:'Venetian / Palazzo billing',url:'https://www.venetianlasvegas.com/resort/contact.html'};
 if(name==='delta'||name==='delta air lines')return {label:'Delta receipt help',url:'https://www.delta.com/us/en/need-help/support-other-information'};
 if(name==='southwest'||name==='southwest airlines')return {label:'Southwest past receipts',url:'https://support.southwest.com/helpcenter/article/past-flight-receipt'};
 if(name==='american airlines')return {label:'American Airlines receipt help',url:'https://www.aa.com/your-receipts/'};
 return null;
}
