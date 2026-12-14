import {publicationSummary} from './evidence-clock.mjs?v=081';
import {epochOf} from './epochs.mjs?v=080';
import {linked} from './analysis.mjs?v=082';
import {T,rev,id,stats,gap} from './evidence.mjs?v=061';

export function latestObserved(feed){
 return feed.map(e=>e.collection).filter(r=>r.revision).sort((a,b)=>b.assembled.localeCompare(a.assembled)||b.revision.localeCompare(a.revision))[0]||null;
}
const opStages=['admission','metadata','reservation','journal','publication'];
const opNumbers=['page','reported_total','expected_rows','received_rows','duplicate_count','scan','page_size','elapsed_ms','attempts','reservation_count','discrepancy_count'];
const opTimes=['expected_snapshot_at','observed_snapshot_at','coverage_since'];
const skips=new Set(['minimum_interval','reservation_pending','reservation_already_exists','no_eligible_sources','phase_inactive','native_fallback_not_due','phase_rerun_blocked','phase_stop_latched','phase_ledger_not_ready','invalid_phase_request']);
const reasons=new Set([...skips,'admitted','history_unknown','reservation_page_count_mismatch','reservation_identity_invalid','reservation_history_complete','metadata_timeout','metadata_scan_inconsistent','metadata_api_failure','reservation_history_bound','reservation_history_incomplete','journal_unavailable','journal_incomplete','publisher_identity_invalid','publisher_scope_invalid','admission_invalid_evidence','admission_unexpected_error','journal_reconciled','journal_conservative_fallback','reservation_verified','reservation_unconfirmed','public_identity_matched','public_fetch_failed','snapshot_generation_mismatch','snapshot_content_mismatch','public_identity_mismatch']);
export function parseOperations(raw,size){
 if(!size||size>32768||typeof raw!=='string')throw Error('operations size');
 const lines=raw.trim().split(/\r?\n/);if(lines.length>256)throw Error('operations bound');
 let identity=null,previous='';
 const events=lines.map(line=>{
  const d=JSON.parse(line),at=T(d.at),revision=rev(d.revision),run=id(d.run_id),attempt=typeof d.attempt==='string'&&/^[1-9]\d{0,8}$/.test(d.attempt)?Number(d.attempt):null;
  if(d.schema!=='nexus-operations-v1'||!run||!attempt||!revision||!at||at<previous||!opStages.includes(d.stage)||typeof d.reason!=='string'||! /^[a-z][a-z0-9_]{0,79}$/.test(d.reason))throw Error('operations identity');
  const k=run+':'+attempt;if(identity&&identity!==k+':'+revision)throw Error('mixed operations');identity=k+':'+revision;previous=at;
  const e={run,attempt,revision,at,stage:d.stage,reason:reasons.has(d.reason)?d.reason:'other',trigger:['push','schedule','workflow_dispatch'].includes(d.trigger)?d.trigger:null};
  for(const n of opNumbers)if(Number.isInteger(d[n])&&d[n]>=0&&d[n]<=1000000)e[n]=d[n];
  for(const n of opTimes)if(T(d[n]))e[n]=T(d[n]);
  for(const n of ['provider_eligible','verified'])if(typeof d[n]==='boolean')e[n]=d[n];
  if(id(d.artifact_id))e.artifact_id=id(d.artifact_id);
  return e;
 });
 return {key:events[0].run+':'+events[0].attempt,events:[...new Map(events.map(e=>[JSON.stringify(e),e])).values()]};
}
export function operationsOutcome(events){
 const a=events.filter(e=>e.stage==='admission').at(-1),r=events.filter(e=>e.stage==='reservation').at(-1),p=events.filter(e=>e.stage==='publication').at(-1);
 const failed=!!((a?.provider_eligible===false&&!skips.has(a.reason))||(r?.provider_eligible===false));
 const recovered=a?.reason==='admitted'&&events.some(e=>e.stage==='metadata'&&['metadata_scan_inconsistent','metadata_timeout','reservation_page_count_mismatch'].includes(e.reason));
 return {admission:failed?'failed':skips.has(a?.reason)?'skip':r?.verified===true?'verified':'unknown',recovered:!!recovered,publication:p?.verified===true?'verified':p?.verified===false?'unconfirmed':'unknown'};
}
export function cohortSummary(rows,publication,operations,conflicts){
 const groups=new Map(),get=(revision,epoch)=>{const key=(revision||'unknown')+'@'+epoch;if(!groups.has(key))groups.set(key,{revision,epoch,rows:[],ops:[],intervals:[]});return groups.get(key)};
 const ordered=[...rows].sort((a,b)=>a.assembled.localeCompare(b.assembled)||a.id.localeCompare(b.id));
 for(const [i,r] of ordered.entries()){const g=get(r.revision,epochOf(r));g.rows.push(r);if(linked(ordered[i-1],r))g.intervals.push(gap(ordered[i-1].assembled,r.assembled))}
 for(const x of operations.values()){const e=x.events[0];get(e.revision,epochOf({revision:e.revision,assembled:e.at})).ops.push(x)}
 return {schema:'nexus-statistical-cohorts-v1',coverage:'Loaded evidence only; operational imports are not a complete workflow census.',conflicts:conflicts.size,cohorts:[...groups.values()].map(g=>{
  const rs=g.rows.sort((a,b)=>a.assembled.localeCompare(b.assembled)),intervals=g.intervals,pub=rs.flatMap(r=>{const p=publication.get(r.id);return p&&gap(r.assembled,p.checked)>=0?[p]:[]}),op=g.ops.map(x=>operationsOutcome(x.events));
  const sources={};for(const r of rs)for(const [s,v] of Object.entries(r.sources)){const z=sources[s]??={samples:0,attempts:0,known:0,ages:[]};z.samples++;if(v.count!==null&&v.count!==undefined){z.known++;z.attempts+=v.count}z.ages.push(v.age?.max??null)}
  const p=publicationSummary(rs,publication);
  const times=[...rs.map(r=>r.assembled),...g.ops.flatMap(x=>[x.events[0].at,x.events.at(-1).at])].sort();
  return {revision:g.revision,epoch:g.epoch,first:times[0]??null,last:times.at(-1)??null,captures:rs.length,capture_ids:rs.map(r=>({run:r.run,attempt:r.attempt,assembled:r.assembled})),operation_runs:g.ops.map(x=>({run:x.events[0].run,attempt:x.events[0].attempt,first:x.events[0].at,last:x.events.at(-1).at,...operationsOutcome(x.events)})),cadence:stats(intervals),publication:{verified:p.verified,unconfirmed:p.paired-p.verified,missing:p.missing,...(p.native_captures?{legacy_captures:p.legacy_captures,native_captures:p.native_captures,native_commits:p.native_commits,native_commit_unknown:p.native_commit_unknown,native_delivery:p.native_delivery}:{})},operations:{observed:op.length,failed:op.filter(x=>x.admission==='failed').length,skipped:op.filter(x=>x.admission==='skip').length,recovered:op.filter(x=>x.recovered).length,unknown:op.filter(x=>x.admission==='unknown').length,publication_verified:op.filter(x=>x.publication==='verified').length,publication_unconfirmed:op.filter(x=>x.publication==='unconfirmed').length,publication_unknown:op.filter(x=>x.publication==='unknown').length},sources:Object.fromEntries(Object.entries(sources).map(([s,z])=>[s,{samples:z.samples,attempts:z.attempts,known:z.known,age:stats(z.ages)}]))};
 }).sort((a,b)=>(b.last||'').localeCompare(a.last||''))};
}

const easternClock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Toronto',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
export const easternStamp=at=>T(at)?easternClock.format(new Date(at)):null;
export function revisionEntries(collections,archives,operations){
 const items=new Map(),record=(revision,at,kind)=>{
  if(!rev(revision)||!T(at))return;
  const a=items.get(revision)??{revision,capture:null,snapshot:null,diagnostic:null};
  if(!a[kind]||at<a[kind])a[kind]=at;
  items.set(revision,a);
 };
 for(const r of collections)record(r.revision,r.assembled,'capture');
 for(const r of archives)if(r.snapshot)record(r.revision,r.assembled,'snapshot');
 for(const x of operations.values()){const e=x.events[0];record(e.revision,e.at,'diagnostic')}
 return [...items.values()].map(a=>{
  const kind=a.capture?'capture':a.snapshot?'snapshot':'diagnostic';
  return {revision:a.revision,at:a[kind],kind};
 }).sort((a,b)=>b.at.localeCompare(a.at)||a.revision.localeCompare(b.revision));
}
