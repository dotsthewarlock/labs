import {O,T,id,rev,gap,normalize,states,outcomes,FEED_CAP} from './evidence.mjs?v=061';
export const ORIGIN='https://nexus-collector-n1.dotsthewarlock.workers.dev';
export const NATIVE_CAP=1120, PAGE_LIMIT=4, PAGES=8;
const mins={cbp:9,cbsa:9,dwt:9,cbsa_hours:1440,ontario511:10,ontario511_alerts:10,ontario511_construction:60,ontario511_road_conditions:30};
const ports=['ambassador','tunnel','gordie'], categories={cbp:['standard','nexus','ready','commercial','fast'],cbsa:['standard','commercial']};
const finite=n=>Number.isFinite(n)&&n>=0;
const age=(a,b)=>{const n=gap(T(a),T(b));return finite(n)?n:null};
function observations(s,k){
 const m=s.sources[k],out={};
 if(k==='dwt'){for(const [dir,r] of Object.entries(s.supplemental?.dwt||{})){if(!['us','ca'].includes(dir)||!O(r))continue;for(const [c,v] of Object.entries({...r.lane_counts,operator:r.travel_time_category})){if(v!=null&&['car','nexus','truck','operator'].includes(c))out[dir+'.'+c]={at:T(r.observation_at),value:typeof v==='number'&&Number.isFinite(v)?v:typeof v==='string'&&v.length<=80?v:null,status:'reported',cat:c}}}return out}
 const data=s.directions?.[k==='cbp'?'us':'ca'];if(!O(data))return null;
 for(const p of ports)for(const cat of categories[k]){const r=data?.[p]?.[cat];if(!O(r))continue;out[p+'.'+cat]={at:T(r.observation_at),value:Number.isInteger(r.minutes)&&r.minutes>=0&&r.minutes<=720?r.minutes:null,status:/^\s*(temporarily\s+)?closed\b/i.test(data?.[p]?.port_status||'')?'closed':['reported','closed','unavailable','not_applicable','missing','invalid','unpublished'].includes(r.status)?r.status:'missing',cat,lanes:Number.isInteger(r.lanes_open)&&r.lanes_open>=0?r.lanes_open:null}}
 return out;
}
function source(s,d,k){
 const m=s.sources[k];if(!O(m))return null;
 const a=d.attempts.filter(x=>x.source===k);
 const state=m.retained_previous?'retained':m.status==='ok'?m.cache_reused?'cached':'fetched':m.status==='error'?'failed':m.status==='not_configured'?'not_configured':m.status==='not_collected'?'not_collected':'missing';
 const valid=a.length<=(k==='cbsa'?2:1)&&a.every(x=>outcomes.includes(x.outcome)&&T(x.at));
 const x={state,retrieved_at:T(m.retrieved_at),last_success_at:T(m.last_success_at),min_check_minutes:mins[k],request_count:valid?a.length:null,attempts:valid?a.map(x=>({outcome:x.outcome,duration_ms:null})):[],change:'unknown'};
 if(!['cbp','cbsa','dwt'].includes(k))return {x,observations:null};
 const obs=observations(s,k);if(!obs)return {x,observations:null};const all=Object.values(obs),rs=all.filter(r=>r.status==='reported'&&r.value!==null),known=rs.map(r=>age(r.at,s.generated_at)).filter(v=>v!==null);
 const currentSource=['fetched','cached'].includes(state)&&age(m.retrieved_at,s.generated_at)!==null&&age(m.retrieved_at,s.generated_at)<=20;
 x.observation_age_minutes={n:known.length,min:known.length?Math.min(...known):null,max:known.length?Math.max(...known):null};
 x.timestamped_recent=rs.filter(r=>{const n=age(r.at,s.generated_at);return n!==null&&n<=20}).length;
 x.timestamped_historical=known.length-x.timestamped_recent;x.timestamped_unavailable=all.length-known.length;
 if(k!=='dwt'){x.inspection_coverage={};for(const cat of categories[k]){const current=rs.filter(r=>r.cat===cat&&r.status==='reported'&&r.value!==null&&currentSource&&age(r.at,s.generated_at)!==null&&age(r.at,s.generated_at)<=20).length;x.inspection_coverage[cat]={current,comparable:current>=2}}}
 return {x,observations:obs};
}
export function nativeRecord(e){
 const s=e?.snapshot,d=e?.diagnostics,c=s?.collection;
 if(!Number.isSafeInteger(e?.id)||e.id<1||s?.schema!=='nexus-live-v2'||d?.schema!=='nexus-n1-diagnostics-v1'||c?.engine!=='nexus-n1'||!id(d.run_id)||d.run_id!==c.run_id||!rev(d.revision)||d.revision!==c.revision||!T(s.generated_at)||!T(d.started_at)||!T(d.completed_at)||String(Date.parse(d.started_at))!==d.run_id||(e.at!=null&&e.at!==Date.parse(d.completed_at))||gap(T(d.started_at),T(s.generated_at))<0||gap(T(s.generated_at),T(d.completed_at))<0||!O(s.sources)||!Array.isArray(d.attempts)||d.attempts.length>10)throw Error('native identity');
 const collection={schema:'nexus-capture-diagnostics-v1',run_id:d.run_id,revision:d.revision,trigger:d.trigger==='schedule'?'schedule':'other',started_at:T(d.started_at),assembled_at:T(s.generated_at),previous_snapshot_at:T(c.previous_snapshot_at),configured_interval_minutes:c.configured_interval_minutes,duration_ms:d.duration_ms,sources:{}},observed={};
 for(const k of Object.keys(mins)){const z=source(s,d,k);if(z){collection.sources[k]=z.x;observed[k]=z.observations}}
 return {id:e.id,collection,observed,completed:T(d.completed_at)};
}
function compare(a,b,k){
 const p=a?.collection,q=b.collection,x=q.sources[k],y=p?.sources[k],u=a?.observed[k],v=b.observed[k];
 if(!a)return 'initial_baseline';if(b.id!==a.id+1||p.revision!==q.revision||q.previous_snapshot_at!==p.assembled_at)return 'continuity_gap';if(!x||!y||!u||!v||x.state!=='fetched'||!['fetched','cached'].includes(y.state)||!x.attempts.some(a=>a.outcome==='ok'))return 'source_unavailable';
 const g=gap(y.retrieved_at,x.retrieved_at);if(!(g>0&&g<=40))return 'comparison_ineligible';
 const eligible=r=>r.status==='reported'&&r.value!==null&&!!r.at;
 const keys=Object.keys(u).filter(k=>eligible(u[k])),now=Object.keys(v).filter(k=>eligible(v[k]));
 const common=keys.filter(k=>Object.hasOwn(v,k)&&eligible(v[k]));
 if(!common.length||common.length!==keys.length||common.length!==now.length){const missing=[...Object.values(u),...Object.values(v)].some(o=>o.status==='reported'&&o.value!==null&&!o.at);return !common.length&&missing?'clock_invalid':'coverage_changed'}
 const advanced=common.filter(k=>v[k].at>u[k].at).length,regressed=common.filter(k=>v[k].at<u[k].at).length,changed=common.some(k=>v[k].value!==u[k].value||v[k].lanes!==u[k].lanes);
 x.comparison={previous_successful_check_at:y.retrieved_at,gap_minutes:g,matched:common.length,advanced,regressed,missing:0,new:0};
 x.change=regressed?'regressed':advanced?'advanced':changed?'value_only':'unchanged';return regressed?'clock_regressed':advanced?'advanced':changed?'value_only':'unchanged';
}
export function projectNative(records){
 const ordered=[...records.values()].sort((a,b)=>a.id-b.id);
 return ordered.map((r,i)=>{const z={...r,collection:JSON.parse(JSON.stringify(r.collection))};const reasons={};for(const k of ['cbp','cbsa','dwt'])reasons[k]=compare(ordered[i-1],z,k);
 const c=normalize(z.collection,new TextEncoder().encode(JSON.stringify(z.collection)).length);
 for(const k of ['cbp','cbsa','dwt']){const x=c.sources[k],observed=r.observed[k];if(!x)continue;x.native_comparison_reason=reasons[k];if(!observed)continue;x.native_comparison_flags=[...(Object.values(observed).some(o=>o.status==='reported'&&o.value!==null&&!o.at)?['missing_clock']:[]),...(Object.values(observed).some(o=>o.at&&gap(c.assembled,o.at)>0)?['future_clock']:[])];const cats=k==='dwt'?['operator']:categories[k];x.native_clocks={};for(const cat of cats){const entries=Object.values(observed).filter(o=>k==='dwt'||o.cat===cat),valid=entries.filter(o=>o.status==='reported'&&o.value!==null&&o.at&&gap(o.at,c.assembled)>=0);x.native_clocks[cat]={timestamps:valid.map(o=>o.at),uncertain:entries.filter(o=>['invalid','missing'].includes(o.status)||o.status==='reported'&&!valid.includes(o)).length}}}
 return {attempt:1,collection:{...c,origin:'nexus-n1',evidence_sequence:r.id,commit_completed:r.completed},publication:null}});
}
export function mergeNative(legacy,native){
 const seen=new Set(legacy.map(e=>e.collection.id+':'+e.attempt)),bad=new Set(),rows=[...legacy];let conflicts=0;
 for(const e of projectNative(native)){const k=e.collection.id+':'+e.attempt;if(seen.has(k)){conflicts++;bad.add(k);continue}rows.push(e)}
 return {rows:rows.filter(e=>!bad.has(e.collection.id+':'+e.attempt)).sort((a,b)=>a.collection.assembled.localeCompare(b.collection.assembled)||a.collection.id.localeCompare(b.collection.id)),conflicts};
}
async function get(fetcher,path,signal,cap){
 const response=await fetcher(ORIGIN+path,{cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal});
 if(response.status===429){const h=response.headers.get('Retry-After'),n=Number(h),wait=h&&Number.isFinite(n)?n*1000:Date.parse(h)-Date.now();const e=Error('rate limited');e.retry=Date.now()+Math.max(3600000,Number.isFinite(wait)?wait:0);throw e}
 if(!response.ok||!response.body)throw Error('native unavailable');
 if(Number(response.headers.get('content-length'))>cap)throw Error('native size');
 const reader=response.body.getReader();let n=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>cap){await reader.cancel();throw Error('native size')}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(n);let at=0;for(const c of chunks){bytes.set(c,at);at+=c.length}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export async function readNative(fetcher,prior,{signal,older=false,now=Date.now()}={}){
 if(prior.retry>now)return {...prior,health:'backoff',message:'Native evidence cooling down; retained records.'};
 let retry=prior.retry||0,records=new Map(prior.records),bad=new Set(prior.bad),pages=0,status=prior.status||null;
 try{
  const st=await get(fetcher,'/status',signal,16384);
  if(st.schema!=='nexus-cold-status-v1'||!Number.isSafeInteger(st.sequence)||st.sequence<0||!rev(st.runtime_revision))throw Error('native status identity');
  status={sequence:st.sequence,revision:st.runtime_revision,mode:typeof st.mode==='string'?st.mode:'unknown',at:Number.isFinite(st.at)?new Date(st.at).toISOString():null,snapshot:T(st.snapshot_at)};
  const ids=[...records.keys(),...bad],first=ids.length?Math.min(...ids):null,last=ids.length?Math.max(...ids):null;
  let cursor=older&&first!==null?Math.max(0,first-PAGES*PAGE_LIMIT-1):last??Math.max(0,st.sequence-PAGES*PAGE_LIMIT);
  const stop=older&&first!==null?first:Infinity;
  for(;pages<PAGES&&records.size+bad.size<NATIVE_CAP;pages++){
   const page=await get(fetcher,'/evidence?after='+cursor+'&limit=4',signal,1200000);
   if(page.schema!=='nexus-n1-evidence-v1'||!Array.isArray(page.entries)||page.entries.length>4)throw Error('native page');
   if(!page.entries.length){if(page.next_after!==null)throw Error('native cursor');break}
   let next=cursor;const batch=[];
   for(const e of page.entries){if(!Number.isSafeInteger(e.id)||e.id<=next)throw Error('native cursor');next=e.id;batch.push(nativeRecord(e))}
   if(page.next_after!==next)throw Error('native cursor');
   for(const r of batch){if(r.id>=stop||bad.has(r.id))continue;if(records.has(r.id)&&JSON.stringify(records.get(r.id))!==JSON.stringify(r)){records.delete(r.id);bad.add(r.id)}else if(records.size+bad.size<NATIVE_CAP)records.set(r.id,r)}
   cursor=next;if(cursor>=stop||page.entries.length<4)break;
  }
  return {records,bad,status,retry,health:'ok',message:records.size+bad.size>=NATIVE_CAP?'Native session cap reached; export or clear before loading more.':'Native evidence loaded; bounded window, gaps may remain.'};
 }catch(e){if(signal?.aborted)throw e;retry=e.retry||retry;return {records,bad,status,retry,health:'incomplete',message:'Native evidence incomplete; retained accepted records.'}}
}
export const newNative=()=>({records:new Map(),bad:new Set(),status:null,retry:0,health:'unknown',message:'Native evidence not loaded.'});
