export const S=['cbp','cbsa','dwt','ontario511','ontario511_alerts','ontario511_road_conditions','ontario511_construction','cbsa_hours'], P=S.slice(0,3), $=id=>document.getElementById(id), O=v=>v!==null&&typeof v==='object'&&!Array.isArray(v), N=(v,max=1e9)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max?v:null, I=(v,max=1e9)=>Number.isInteger(v)?N(v,max):null, E=(v,a)=>a.includes(v)?v:null, id=v=>typeof v==='string'&&/^\d{1,20}$/.test(v)?v:null, rev=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v)?v:null, T=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(v)&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null, gap=(a,b)=>a&&b?(Date.parse(b)-Date.parse(a))/60000:null, sum=a=>a.reduce((x,y)=>x+y,0), round=v=>v===null?null:Math.round(v*100)/100, fmt=v=>v===null||v===undefined?'—':String(v), pct=(a,b)=>b?round(100*a/b):null, stats=a=>{a=a.filter(x=>x!==null).sort((a,b)=>a-b);const q=p=>{if(!a.length)return null;const k=(a.length-1)*p,i=Math.floor(k);return round(a[i]+(a[Math.ceil(k)]-a[i])*(k-i))};return{n:a.length,median:q(.5),p95:q(.95),max:a.length?round(a.at(-1)):null}}, states=['fetched','cached','retained','failed','not_collected','not_configured','missing'], changes=['advanced','unchanged','regressed','coverage_changed','value_only','unknown'], outcomes=['ok','rate_limited','http_4xx','http_5xx','http_other','timeout','transport','invalid_payload','other'], cats=['standard','nexus','ready','commercial','fast'];

export const LIMIT=4096,BYTES=128*1024*1024, FEED_BYTES=8*1024*1024, FEED_CAP=1536, FEED_PATH='/nexus/data/capture-history.json';

function reportDetails(d){
 const result={run_ids:Array.isArray(d.run_ids)&&d.run_ids.length<=LIMIT&&d.run_ids.every(x=>id(x))?[...new Set(d.run_ids)]:null,sources:{}};
 for(const s of P){const x=d.sources?.[s];if(!O(x))continue;const categories={};
 for(const k of [...cats,'car','operator','ca','us','cars','lane_counts','observation']){const a=x.category_observation_intervals_minutes?.[k];if(!O(a)||I(a.n,1000000)===null)continue;const v={n:a.n,min:N(a.min),p10:N(a.p10),median:N(a.median),p90:N(a.p90),p95:N(a.p95),max:N(a.max)};const ns=Object.entries(v).filter(([k,n])=>k!=='n'&&n!==null).map(([,n])=>n);if(!ns.some((n,i)=>i&&n<ns[i-1])&&(v.n||!ns.length))categories[k]=v;}
 const models={};for(const k of ['fixed_20','rolling_median','hour_phase','conditioned','empirical_hazard']){const m=x.forecast?.metrics?.[k];if(O(m))models[k]={evaluated:I(m.evaluated,LIMIT),holdout:I(m.holdout,LIMIT),certain_coverage:N(m.certain_coverage,1),possible_coverage:N(m.possible_coverage,1),median_width_minutes:N(m.median_width_minutes,1440)};}
 result.sources[s]={categories,transitions:I(x.observed_transitions,LIMIT),interval_samples:I(x.interval_samples,LIMIT),forecast:{train:I(x.forecast?.train,LIMIT),holdout:I(x.forecast?.holdout,LIMIT),selected:E(x.forecast?.selected,['fixed_20','rolling_median','hour_phase','conditioned','empirical_hazard']),models}};
 }return result;
}

export function normalize(d,size){if(!O(d))throw Error();const kind=d.schema;if(kind==='nexus-capture-diagnostics-v1'){if(size>16384||!id(d.run_id)||!T(d.assembled_at)||!O(d.sources))throw Error();const r={kind:'collection',id:id(d.run_id),revision:rev(d.revision),trigger:E(d.trigger,['schedule','workflow_dispatch','push','pull_request','local','other'])||'other',assembled:T(d.assembled_at),started:T(d.started_at),previous:T(d.previous_snapshot_at),target:I(d.configured_interval_minutes,1440),duration:I(d.duration_ms,600000),sources:{}};if(r.previous&&gap(r.previous,r.assembled)<=0||r.started&&gap(r.started,r.assembled)<0)throw Error();for(const s of S){const x=d.sources[s];if(!O(x))continue;const attempts=Array.isArray(x.attempts)&&x.attempts.length<=3?x.attempts.map(a=>({outcome:E(a?.outcome,outcomes),duration:I(a?.duration_ms,600000)})):null;let count=I(x.request_count,3);if(!attempts||attempts.length!==count||attempts.some(a=>!a.outcome))count=null;const age=x.observation_age_minutes||{},comparison=x.comparison||{},coverage={};for(const k of cats){const c=x.inspection_coverage?.[k];if(O(c)&&typeof c.comparable==='boolean'&&I(c.current,3)!==null&&c.comparable===(c.current>=2))coverage[k]={current:c.current,comparable:c.comparable}}const path=Array.isArray(x.retrieval_path)&&x.retrieval_path.length<=2?x.retrieval_path.map(a=>({endpoint:E(a?.endpoint,['csv','html']),transport:E(a?.transport,outcomes),normalization:E(a?.normalization,['not_attempted','ok','invalid_payload','other']),duration:I(a?.duration_ms,600000),fallback:E(a?.fallback_reason,['transport_failure','normalization_failure']),...(a?.transport==='ok'&&['invalid_payload','other'].includes(a.normalization)&&['csv','html'].includes(a.endpoint)&&['insufficient_structure','no_matching_crossing','invalid_timestamp','duplicate_conflict','mixed_rejections','other'].includes(a.normalization_reason)?{reason:a.normalization_reason}:{})})):[];r.sources[s]={state:E(x.state,states),retrieved:T(x.retrieved_at),lastSuccess:T(x.last_success_at),minimum:I(x.min_check_minutes,1440),count,attempts:count===null?[]:attempts,change:E(x.change,changes)||'unknown',comparisonGap:N(comparison.gap_minutes,40),comparison:{previous:T(comparison.previous_successful_check_at),matched:I(comparison.matched,10000),advanced:I(comparison.advanced,10000),regressed:I(comparison.regressed,10000),missing:I(comparison.missing,10000),new:I(comparison.new,10000)},age:{n:I(age.n,10000),min:N(age.min),max:N(age.max)},recent:I(x.timestamped_recent,10000),historical:I(x.timestamped_historical,10000),unavailable:I(x.timestamped_unavailable,10000),coverage,path};const a=r.sources[s].age;if(a.n===0||a.min===null||a.max===null||a.min>a.max)r.sources[s].age={n:null,min:null,max:null};}return r}
if(kind==='nexus-publication-diagnostics-v1'){if(size>16384||!id(d.run_id)||!T(d.checked_at)||typeof d.verified!=='boolean')throw Error();return{kind:'publication',id:id(d.run_id),revision:rev(d.revision),snapshot:T(d.snapshot_at),checked:T(d.checked_at),verified:d.verified,attempts:I(d.attempts,10000),latency:d.verified?N(d.assembly_to_verified_minutes):null}}
if(kind==='nexus-live-v2'){if(!id(d.collection?.run_id)||!T(d.generated_at)||!O(d.sources))throw Error();return{kind:'snapshot',id:id(d.collection.run_id),assembled:T(d.generated_at),previous:T(d.collection.previous_snapshot_at)}}
if(['nexus-capture-analysis-v1','nexus-capture-replay-v1'].includes(kind)){const n=I(d.snapshots,LIMIT);if(n===null)throw Error();const r={kind:'report',schema:kind,snapshots:n,linked:I(d.linked_intervals,LIMIT),minutes:N(d.linked_minutes??d.assembly_proxy_minutes),first:T(d.first),last:T(d.last),availability:{}};for(const k of ['ca.passenger.regular','us.passenger.regular','us.passenger.nexus','us.passenger.ready','ca.commercial.regular','us.commercial.regular','us.commercial.fast']){const a=d.availability?.[k];if(O(a))r.availability[k]=N(a.comparable_percent,100)}if(r.first&&r.last&&r.first>r.last)throw Error();r.details=reportDetails(d);r.id=JSON.stringify(r);return r}throw Error()}

export function add(r,manual,conflicts){const m=manual[r.kind],k=r.kind+':'+r.id;if(conflicts.has(k))return 0;if(m.has(r.id)){if(JSON.stringify(m.get(r.id))===JSON.stringify(r))return 1;else{m.delete(r.id);conflicts.add(k)}}else m.set(r.id,r);return 0}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function paired(c,p,strict){return !!p&&p.id===c.id&&gap(c.assembled,p.checked)>=0&&(strict? p.revision===c.revision&&p.snapshot===c.assembled:(!p.revision||p.revision===c.revision)&&(!p.snapshot||p.snapshot===c.assembled))}
export function rebuild({stores,manual,serverRows}){
 for(const m of Object.values(stores))m.clear();let mergeWarnings=0;
 for(const r of manual.snapshot.values())stores.snapshot.set(r.id,r);
 for(const r of manual.report.values())stores.report.set(r.id,r);
 const groups=new Map();
 for(const e of serverRows){
  const c=e.collection,k=c.id+':'+e.attempt;
  if(!groups.has(c.id))groups.set(c.id,[]);groups.get(c.id).push(e);
  stores.collection.set(k,{...c,id:k,run:c.id,attempt:e.attempt});
  if(e.publication)stores.publication.set(k,e.publication);
 }
 for(const c of manual.collection.values()){
  const candidates=groups.get(c.id)||[];
  if(candidates.length){
   const matches=candidates.filter(e=>same(e.collection,c));
   if(matches.length!==1)mergeWarnings++;
   continue; // never double-count or overwrite a server attempt with an unidentified manual attempt
  }
  const k=c.id+':manual';
  stores.collection.set(k,{...c,id:k,run:c.id,attempt:null});
 }
 for(const p of manual.publication.values()){
  const candidates=groups.get(p.id)||[];
  if(candidates.length){
   const matches=candidates.filter(e=>paired(e.collection,p,true));
   if(matches.length!==1){mergeWarnings++;continue}
   const k=p.id+':'+matches[0].attempt,existing=stores.publication.get(k);
   if(existing&&!same(existing,p))mergeWarnings++;
   else if(!existing)stores.publication.set(k,p);
  }else{
   const k=p.id+':manual',c=manual.collection.get(p.id);
   if(c&&paired(c,p,false))stores.publication.set(k,p);
  }
 }
 return mergeWarnings;
}

export async function boundedJSON(response,onChunk=()=>{}){
 if(!response.ok||response.type==='opaqueredirect')throw Error('feed unavailable');
 const declared=Number(response.headers.get('content-length'));if(declared>FEED_BYTES)throw Error('feed exceeds limit');
 if(!response.body)throw Error('stream unavailable');
 const reader=response.body.getReader(),chunks=[];let n=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;onChunk(value.byteLength);if(n>FEED_BYTES){await reader.cancel();throw Error('feed exceeds limit')}chunks.push(value)}}
 finally{reader.releaseLock()}
 const bytes=new Uint8Array(n);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
}
export function parseFeed(d,serverMeta){
 const updated=T(d?.updated_at);
 if(!O(d)||d.schema!=='nexus-capture-history-v1'||!updated||d.retention_days!==7||!Array.isArray(d.entries)||d.entries.length>FEED_CAP)throw Error('invalid feed');
 if(serverMeta&&updated<serverMeta.updated)throw Error('older feed');
 const rows=[],seen=new Set(),end=Date.parse(updated),start=end-7*86400000;let prior='';
 for(const e of d.entries){
  if(!O(e)||!I(e.attempt,999999))throw Error('attempt');
  const c=normalize(e.collection,new TextEncoder().encode(JSON.stringify(e.collection)).length);
  if(c.kind!=='collection'||!c.revision||Date.parse(c.assembled)<start||Date.parse(c.assembled)>end||c.assembled<prior)throw Error('chronology');
  prior=c.assembled;const k=c.id+':'+e.attempt;if(seen.has(k))throw Error('duplicate attempt');seen.add(k);
  const p=e.publication===null?null:normalize(e.publication,new TextEncoder().encode(JSON.stringify(e.publication)).length);
  if(p&&(p.kind!=='publication'||!paired(c,p,true)))throw Error('publication pairing');
  rows.push({attempt:e.attempt,collection:c,publication:p});
 }
 return {rows,meta:{updated,recovery:E(d.recovery,['ok','previous_unavailable','partial','bounded_recovery'])||'unknown',truncated:I(d.truncated,1000000),conflicts:I(d.conflicts,1000000)}}
}

export function recoveryReport(d,size){
 const v={schema:'nexus-recovery-summary-v1',from:T(d.from),to:T(d.to)};
 if(size>16384||!v.from||!v.to||gap(v.from,v.to)<0||gap(v.from,v.to)>43200)throw Error('scope');
 for(const k of ['matched','native','unattributed','ambiguous','unmatched','cpu_n','cpu_failures']){v[k]=I(d[k],4096);if(v[k]===null)throw Error('count')}
 for(const k of ['median','p95','max']){v[k]=N(d[k],600000);if(d[k]!=null&&v[k]===null)throw Error('CPU')}
 if(v.cpu_n?[v.median,v.p95,v.max].includes(null)||v.median>v.p95||v.p95>v.max:[v.median,v.p95,v.max].some(x=>x!==null))throw Error('CPU');
 return v;
}
