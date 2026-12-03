export const KEY='labs.reimbursement.v1';
export const MAX_BYTES=1024*1024;
export const DOC=['missing','available','not_applicable'];
export const CLAIM=['unverified','not_submitted','submitted','reimbursed','not_applicable'];
const fields=['id','confirmation','merchant','event','location','category','route','purchase_date','travel_start','travel_end','date_precision','amount','currency','amount_basis','document_status','claim_status','references','identifiers','details','notes'];
const sourceFields=fields.filter(k=>!['id','document_status','claim_status','notes'].includes(k));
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
  return {id,confirmation:str(x.confirmation,'confirmation',120,true),merchant:str(x.merchant,'merchant',240,true),event:str(x.event,'event'),location:str(x.location,'location'),category:member(x.category,['airfare','hotel'],'category'),route:optional(x.route,'route',240),purchase_date:date(x.purchase_date,'purchase date'),travel_start:start,travel_end:end,date_precision:member(x.date_precision,['confirmed','search_window'],'date precision'),amount,currency,amount_basis:basis,document_status:member(x.document_status,DOC,'document status'),claim_status:member(x.claim_status,CLAIM,'claim status'),references:strings(x.references,'references'),identifiers:strings(x.identifiers,'identifiers'),details:optional(x.details,'details'),notes:optional(x.notes,'notes',4000)};
 });
 return {schema_version:1,dataset_id,records};
}
export function parse(text){if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)fail('File exceeds 1 MB limit');return validate(JSON.parse(text));}
export function merge(current,incoming){
 const next=validate(incoming);if(!current)return {state:next,conflicts:[]};
 const old=validate(current);if(old.dataset_id!==next.dataset_id)fail('Dataset ID differs. Export your backup, then clear local data before importing a different dataset.');
 const byId=new Map(next.records.map(r=>[r.id,r])),conflicts=[];
 const records=old.records.map(r=>{
  const n=byId.get(r.id);if(!n)return r;byId.delete(r.id);
  for(const key of sourceFields)if(JSON.stringify(r[key])!==JSON.stringify(n[key]))conflicts.push({id:r.id,key,before:r[key],after:n[key]});
  return {...n,document_status:r.document_status,claim_status:r.claim_status,notes:r.notes};
 });
 return {state:validate({...old,records:[...records,...byId.values()]}),conflicts};
}
export function visible(records,{outstanding=true,query='',sort='asc'}={}){
 const q=query.trim().toLowerCase();
 return records.filter(r=>(!outstanding||r.document_status==='missing')&&(!q||[r.id,r.confirmation,r.merchant,r.event,r.location,r.category,r.route,r.travel_start,r.travel_end,r.purchase_date,r.amount,r.currency,...r.identifiers,...r.references,r.details,r.notes].join(' ').toLowerCase().includes(q))).sort((a,b)=>(sort==='desc'?-1:1)*(a.travel_start.localeCompare(b.travel_start)||a.id.localeCompare(b.id)));
}
export function counts(records){return {events:new Set(records.map(r=>r.event+'|'+r.location)).size,missing:records.filter(r=>r.document_status==='missing').length,available:records.filter(r=>r.document_status==='available').length,reimbursed:records.filter(r=>r.claim_status==='reimbursed').length};}
export const money=r=>r.amount===null?'TBD':r.currency+' '+r.amount.toLocaleString('en-CA',{minimumFractionDigits:2,maximumFractionDigits:2})+(r.amount_basis==='estimated'?' (est.)':'');
const displayDate=d=>new Intl.DateTimeFormat('en-CA',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
export const travel=r=>displayDate(r.travel_start)+(r.travel_start===r.travel_end?'':' – '+displayDate(r.travel_end))+(r.date_precision==='search_window'?' · search window':'');
export const purchase=r=>r.purchase_date?displayDate(r.purchase_date):'Unknown';
