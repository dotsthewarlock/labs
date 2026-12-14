import {gap} from './evidence.mjs?v=061';
export const codes=['initial_baseline','advanced','value_only','unchanged','coverage_changed','clock_regressed','clock_invalid','continuity_gap','cache_reused','source_unavailable','comparison_ineligible'];
const qualified=new Set(['advanced','value_only','unchanged']);
export const label=s=>s.replaceAll('_',' ');
export function comparisonAudit(){
 const sources={},byId=new Map();
 function record(s,r,code,flags=[]){
  const a=sources[s]??={captures:0,qualified:0,excluded:0,cached:0,dispositions:{},flags:{},rows:[]};
  const entry={id:r.id,run:r.run,attempt:r.attempt,revision:r.revision,assembled:r.assembled,origin:r.origin||'legacy',...(r.evidence_sequence?{sequence:r.evidence_sequence}:{}),code,flags:[...new Set(flags)]};
  a.captures++;if(qualified.has(code))a.qualified++;else if(code==='cache_reused')a.cached++;else a.excluded++;
  a.dispositions[code]=(a.dispositions[code]||0)+1;for(const flag of entry.flags)a.flags[flag]=(a.flags[flag]||0)+1;
  a.rows.push(entry);const row=byId.get(r.id)??{};row[s]=entry;byId.set(r.id,row);
 }
 function summary(){return Object.fromEntries(Object.entries(sources).map(([s,{rows,...a}])=>[s,{...a,advanced:a.dispositions.advanced||0,value_only:a.dispositions.value_only||0,unchanged:a.dispositions.unchanged||0,reconciled:a.captures===a.qualified+a.excluded+a.cached&&a.qualified===['advanced','value_only','unchanged'].reduce((n,k)=>n+(a.dispositions[k]||0),0)&&a.excluded===Object.entries(a.dispositions).filter(([k])=>!qualified.has(k)&&k!=='cache_reused').reduce((n,[,v])=>n+v,0)}]))}
 return {record,summary,sources,byId};
}
export function diagnosticText(s,a){
 const excluded=Object.entries(a.dispositions).filter(([k])=>!qualified.has(k)&&k!=='cache_reused').sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 return s.toUpperCase()+': '+a.advanced+'/'+a.qualified+' qualified advances · '+a.unchanged+' unchanged · '+a.value_only+' value-only · '+a.excluded+' excluded'+(excluded.length?' ('+excluded.map(([k,n])=>n+' '+label(k)).join('; ')+')':'')+' · '+a.cached+' cache skips · '+a.captures+' captures.';
}
export function traceNative(records,sequence,sources){
 const r=records.get(sequence);if(!r)return null;
 const previous=records.get(sequence-1)??null;
 const out={sequence,run:r.collection.run_id,revision:r.collection.revision,assembled:r.collection.assembled_at,previous_sequence:previous?.id??null,continuous:!!previous&&previous.collection.revision===r.collection.revision&&r.collection.previous_snapshot_at===previous.collection.assembled_at,sources:{}};
 for(const s of sources){const x=r.observed[s],y=previous?.observed[s];if(!x&&!y)continue;
  const keys=[...new Set([...Object.keys(x||{}),...Object.keys(y||{})])].sort();
  const normalize=(o,at)=>o?{at:o.at??null,value:o.value??null,lanes:o.lanes??null,status:o.status,flags:[...(o.status==='reported'&&o.value!==null&&!o.at?['missing_clock']:[]),...(o.at&&gap(at,o.at)>0?['future_clock']:[])]}:null;
  out.sources[s]={retrieved:r.collection.sources[s]?.retrieved_at??null,previous_retrieved:previous?.collection.sources[s]?.retrieved_at??null,observations:keys.map(key=>{const a=y?.[key],b=x?.[key],p=normalize(a,previous?.collection.assembled_at),q=normalize(b,r.collection.assembled_at);return {key,previous:p,current:q,flags:[...(!p||!q?['coverage_changed']:[]),...(p?.at&&q?.at?(q.at>p.at?['timestamp_advanced']:q.at<p.at?['clock_regressed']:['clock_unchanged']):[]),...(p&&q&&(p.value!==q.value||p.lanes!==q.lanes)?['value_changed']:[]),...(p&&q&&p.status!==q.status?['status_changed']:[])]}})};
 }
 return out;
}
export function exportAudit(audit,records,rows,srcs){
 const sources=audit.summary(),details={};for(const [s,a] of Object.entries(audit.sources)){const tail=a.rows.slice(-256);details[s]={included:tail.length,omitted:a.rows.length-tail.length,rows:tail}}
 const traces=[];let bytes=0,eligible=0;const enc=new TextEncoder();
 for(const r of rows){if(r.origin==='nexus-n1'&&records.has(r.evidence_sequence))eligible++}
 for(let i=rows.length-1;i>=0&&traces.length<128;i--){const r=rows[i];if(r.origin!=='nexus-n1')continue;const t=traceNative(records,r.evidence_sequence,srcs);if(!t)continue;const size=enc.encode(JSON.stringify(t)).length;if(bytes+size>2*1048576)break;bytes+=size;traces.push(t)}
 return {schema:'nexus-comparison-diagnostics-v1',sources,details,native_traces:{included:traces.length,omitted:eligible-traces.length,unavailable:rows.filter(r=>r.origin!=='nexus-n1'||!records.has(r.evidence_sequence)).length,bytes,traces:traces.reverse()},method:'Primary dispositions are recorded in existing timing eligibility branches. Flags are nonexclusive. Native observations are normalized evidence, not original provider fields; scoped/filter discontinuities may differ from producer adjacency.'};
}
