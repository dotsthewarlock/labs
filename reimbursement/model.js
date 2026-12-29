import {validFX,assessmentDate} from './fx.js?v=20261228-r241';
import {fileFields} from './files.js?v=20261228-r241';
import {PROVIDERS,ID_KINDS,providerFor,normalizeProvider,typedIdentifiers,identifierKey,primaryConfirmation} from './merchants.js?v=20261228-r241';
export const KEY='labs.reimbursement.v1';
export const MAX_BYTES=1024*1024;
export const DOC=['missing','placeholder','available','not_applicable'];
export const ORIGIN=['source','user','legacy'];
export const needsLegacyReview=r=>r.status_origin==='legacy'&&r.document_status!==r.evidence_status;
export function effectiveStatus(r){return needsLegacyReview(r)?r.evidence_status:r.document_status;}
export const isOutstanding=r=>['missing','placeholder'].includes(effectiveStatus(r));
export const CLAIM=['unverified','not_submitted','submitted','reimbursed','not_applicable'];
const fields=['fx','files','event_folder_url','id','confirmation','merchant','event','location','category','route','purchase_date','travel_start','travel_end','date_precision','amount','currency','amount_basis','document_status','claim_status','references','identifiers','details','notes','evidence_status','status_origin','provider_id','booking_agency','booking_identifiers','booking_overrides','identifier_removals'];
const sourceFields=fields.filter(k=>!['id','document_status','claim_status','notes','status_origin','booking_overrides','identifier_removals'].includes(k));
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fail=m=>{throw new Error(m)};
function allowed(x,keys,label){if(!object(x)||Object.keys(x).some(k=>!keys.includes(k)))fail('Invalid or unsupported '+label+' fields');}
function str(x,label,max=240,nullable=false){if(x==null&&nullable)return null;if(typeof x!=='string'||x.length>max||(!nullable&&!x.trim()))fail('Invalid '+label);return x;}
function optional(x,label,max=2000){if(x===undefined||x===null)return '';if(typeof x!=='string'||x.length>max)fail('Invalid '+label);return x;}
function date(x,label){if(x===null||x===undefined)return null;if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x)fail('Invalid '+label);return x;}
function member(x,list,label){if(!list.includes(x))fail('Invalid '+label);return x;}
function strings(x,label,max=120){if(x===undefined)return [];if(!Array.isArray(x)||x.length>max)fail('Invalid '+label);return x.map(v=>str(v,label,500));}
const bookingFields=['merchant','provider_id','booking_agency','confirmation','booking_identifiers','purchase_date','travel_start','travel_end','date_precision','amount','currency','amount_basis'];
function typed(x){
 if(!Array.isArray(x)||x.length>120)fail('Invalid typed identifiers');
 const seen=new Set();return x.map(y=>{allowed(y,['kind','value'],'identifier');const v={kind:member(y.kind,ID_KINDS,'identifier kind'),value:str(y.value,'identifier value',120).trim()};if(!v.value)fail('Empty identifier');const key=v.kind+'|'+identifierKey(v);if(seen.has(key))fail('Duplicate identifier');seen.add(key);return v;});
}
function booking(r,x){
 const normalized=normalizeProvider(str(x.merchant,'merchant',240,true),str(x.booking_agency,'agency',120,true));
 const provider_id=x.provider_id===undefined?providerFor(normalized.merchant):x.provider_id;
 if(provider_id!==null&&!Object.hasOwn(PROVIDERS,provider_id))fail('Invalid provider ID');
 return {...r,...normalized,provider_id,booking_identifiers:x.booking_identifiers===undefined?typedIdentifiers(r.confirmation,r.identifiers,normalized.booking_agency):typed(x.booking_identifiers)};
}
function overrides(base,x){
 if(x===undefined)return {};
 allowed(x,bookingFields,'booking overrides');
 if(!Object.keys(x).length)return {};
 const merged={...base,...x,booking_overrides:{}};
 // Reuse the authoritative record validator for the effective booking.
 const checked=validate({schema_version:1,dataset_id:'validation',records:[merged]}).records[0];
 return Object.fromEntries(Object.keys(x).map(k=>[k,checked[k]]));
}
export function effectiveRecord(r){const e={...r,...(r.booking_overrides||{})};if(Object.hasOwn(r.booking_overrides||{},'booking_identifiers'))e.confirmation=primaryConfirmation(e.booking_identifiers);if(e.fx&&(assessmentDate(e)!==assessmentDate(r)||!validFX(e)))delete e.fx;return e;}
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
  const base={...fileFields(x),id,confirmation:str(x.confirmation,'confirmation',120,true),merchant:str(x.merchant,'merchant',240,true),event:str(x.event,'event'),location:str(x.location,'location'),category:member(x.category,['airfare','hotel'],'category'),route:optional(x.route,'route',240),purchase_date:date(x.purchase_date,'purchase date'),travel_start:start,travel_end:end,date_precision:member(x.date_precision,['confirmed','search_window'],'date precision'),amount,currency,amount_basis:basis,document_status,evidence_status,status_origin,claim_status:member(x.claim_status,CLAIM,'claim status'),references,identifiers:strings(x.identifiers,'identifiers'),details:optional(x.details,'details'),notes:optional(x.notes,'notes',4000)};
  if(x.fx!==undefined){
   allowed(x.fx,['source','rate','rate_date','usd_amount'],'FX');
   if(!validFX({...base,fx:x.fx}))fail('Check purchase or checkout date, rate and USD amount');
   base.fx={...x.fx};
  }
  const normalized=booking(base,x);return {...normalized,booking_overrides:overrides(normalized,x.booking_overrides),identifier_removals:strings(x.identifier_removals,'identifier removals',240)};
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
  // Older imports cannot describe attachments. Omission is not deletion.
  for(const key of ['files','event_folder_url'])if(n[key]===undefined&&r[key]!==undefined)n[key]=r[key];
  if(!n.fx&&r.fx&&assessmentDate(n)===assessmentDate(r)&&validFX({...n,fx:r.fx}))n.fx=r.fx;
  for(const key of sourceFields)if(JSON.stringify(r[key])!==JSON.stringify(n[key]))conflicts.push({id:r.id,key,before:r[key],after:n[key]});
  const oldOverrides=r.booking_overrides||{},newOverrides=n.booking_overrides||{};
  for(const key of Object.keys(newOverrides))if(Object.hasOwn(oldOverrides,key)&&JSON.stringify(oldOverrides[key])!==JSON.stringify(newOverrides[key]))conflicts.push({id:r.id,key:'local '+key,before:oldOverrides[key],after:newOverrides[key],preserveLocal:true});
  const reconciled=reconcileIdentifiers(r,n,conflicts);
  const booking_overrides={...newOverrides,...oldOverrides};
  if(reconciled.identifiers){booking_overrides.booking_identifiers=reconciled.identifiers;booking_overrides.confirmation=primaryConfirmation(reconciled.identifiers);}
  return {...n,...resolveLegacy(r,n.evidence_status),claim_status:r.claim_status,notes:r.notes,booking_overrides,identifier_removals:reconciled.removals};
 });
 return {state:validate({...old,records:[...records,...Array.from(byId.values(),add)]}),conflicts};
}
export function visible(records,{outstanding=true,query='',sort='asc'}={}){
 const q=query.trim().toLowerCase();
 return records.map(effectiveRecord).filter(r=>(!outstanding||isOutstanding(r))&&(!q||[r.id,r.confirmation,r.merchant,r.booking_agency,...(r.booking_identifiers||[]).map(x=>x.value),r.event,r.location,r.category,r.route,r.travel_start,r.travel_end,r.purchase_date,r.amount,r.currency,...(r.files||[]).map(f=>f.name),...r.identifiers,...r.references,r.details,r.notes].join(' ').toLowerCase().includes(q))).sort((a,b)=>(sort==='desc'?-1:1)*(a.travel_start.localeCompare(b.travel_start)||a.id.localeCompare(b.id)));
}
export function counts(records){return {events:new Set(records.map(r=>r.event+'|'+r.location)).size,missing:records.filter(r=>effectiveStatus(r)==='missing').length,placeholder:records.filter(r=>effectiveStatus(r)==='placeholder').length,available:records.filter(r=>effectiveStatus(r)==='available').length,outstanding:records.filter(isOutstanding).length,reimbursed:records.filter(r=>r.claim_status==='reimbursed').length};}
export const money=r=>r.amount===null?'TBD':r.currency+' '+r.amount.toLocaleString('en-CA',{minimumFractionDigits:2,maximumFractionDigits:2})+(r.amount_basis==='estimated'?' (est.)':'');
const displayDate=d=>new Intl.DateTimeFormat('en-CA',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
export const travel=r=>displayDate(r.travel_start)+(r.travel_start===r.travel_end?'':' – '+displayDate(r.travel_end))+(r.date_precision==='search_window'?' · search window':'');
export const purchase=r=>r.purchase_date?displayDate(r.purchase_date):'Unknown';

// Source data remains immutable when the user resolves a booking.
export function resolveBooking(r,patch){
 const removals=new Set(r.identifier_removals||[]);
 if(patch.booking_identifiers){const present=new Set(patch.booking_identifiers.map(identifierKey));for(const x of effectiveRecord(r).booking_identifiers)if(!present.has(identifierKey(x)))removals.add(identifierKey(x));for(const k of present)removals.delete(k);}
 const data={...r,identifier_removals:[...removals],booking_overrides:{...r.booking_overrides,...patch}};
 return validate({schema_version:1,dataset_id:'validation',records:[data]}).records[0];
}
export function outstandingValues(records){
 const sums={};let unknown=0;
 for(const r of records.map(effectiveRecord).filter(isOutstanding)){if(r.amount===null)unknown++;else sums[r.currency]=(sums[r.currency]||0)+Math.round(r.amount*100);}
 return {sums:Object.fromEntries(Object.entries(sums).map(([c,n])=>[c,n/100])),unknown};
}

// Three-way reconciliation: refresh unchanged source copies, retain local edits,
// and persist explicit deletions across absent/reappearing source values.
export function reconcileIdentifiers(old,incoming,conflicts=[]){
 const o=old.booking_overrides||{},n=incoming.booking_overrides||{};
 const removals=new Set([...(old.identifier_removals||[]),...(incoming.identifier_removals||[])]);
 const base=old.booking_identifiers||[],source=incoming.booking_identifiers||[];
 if(!Object.hasOwn(o,'booking_identifiers')&&!Object.hasOwn(n,'booking_identifiers')&&!removals.size)return {identifiers:null,removals:[]};
 const local=o.booking_identifiers||base,remote=n.booking_identifiers||source;
 const baseMap=new Map(base.map(x=>[identifierKey(x),x])),localMap=new Map(local.map(x=>[identifierKey(x),x]));
 for(const x of base)if(!localMap.has(identifierKey(x)))removals.add(identifierKey(x));
 const out=[],used=new Set();
 function add(x){const k=x.kind+'|'+identifierKey(x);if(!removals.has(identifierKey(x))&&!used.has(k)){used.add(k);out.push(x);}}
 for(const x of remote){
  const key=identifierKey(x),prior=baseMap.get(key),edited=localMap.get(key);
  if(removals.has(key))continue;
  if(edited&&(!prior||edited.kind!==prior.kind||edited.value!==prior.value)){
   if(edited.kind!==x.kind||edited.value!==x.value)conflicts.push({id:old.id,key:'identifier '+key,before:edited,after:x,preserveLocal:true});
   add(edited);
  }else add(x);
 }
 for(const x of local){
  const prior=baseMap.get(identifierKey(x));
  if(!prior||prior.kind!==x.kind||prior.value!==x.value)add(x);
 }
 return {identifiers:out,removals:[...removals]};
}

// Missing private metadata in a dashboard snapshot is not a deletion.
// Only fill absent values. Let validation reject malformed fields.
export function retainPrivate(workspace,current,publicSnapshot=false){
 if(!current||workspace.dataset_id!==current.dataset_id||!Array.isArray(workspace.records))return workspace;
 const local=new Map(current.records.map(r=>[r.id,r]));
 const empty=v=>v===undefined||v===null||v===''||(Array.isArray(v)&&!v.length);
 return {...workspace,records:workspace.records.map(r=>{
  const old=local.get(r?.id);
  if(!old)return r;
  const next={...r};
  const reduced=publicSnapshot||['confirmation','identifiers','booking_identifiers','references'].every(k=>empty(r[k]));
  if(reduced){
   for(const key of ['confirmation','booking_identifiers','identifiers','references','details','purchase_date','route','booking_agency','provider_id']){
    if(empty(r[key])&&old[key]!==undefined)next[key]=old[key];
   }
  }
  for(const key of ['files','references']){
   if(old[key]?.length&&(r[key]===undefined||(Array.isArray(r[key])&&!r[key].length)))next[key]=old[key];
  }
  if(old.event_folder_url&&r.event_folder_url===undefined)next.event_folder_url=old.event_folder_url;
  return next;
 })};
}
