import {P,pct,gap} from './evidence.mjs?v=031p1';
import {linked} from './analysis.mjs?v=031p1';
// Only independently validated comparisons can qualify. v1 imports cannot.
export function resolvePolicy({risk=false,qualified=false,freshness='unknown',requests='unknown',delayPreserved=false}={}){
 if(risk)return 'BLOCK: review provider protection';
 if(freshness==='degraded')return 'REJECT: useful category availability degrades';
 if(!qualified||freshness==='unknown'||requests==='unknown'||!delayPreserved)return 'HOLD: validate availability, delay and request budget';
 if(freshness==='improved'&&requests==='more')return 'REVIEW: explicit budget trade-off required';
 if(freshness==='improved'||(freshness==='unchanged'&&requests==='fewer'))return 'REVIEW: evidence-supported candidate; separate activation gates apply';
 return 'RETAIN: no demonstrated improvement';
}
export function recommend(a,rows){
 const revs=[...new Set(rows.map(r=>r.revision))],scope=a.scope,ids=new Set(rows.map(r=>r.run));
 const filtered=!!(scope.trigger||scope.outcome||scope.from||scope.to),mixed=revs.length!==1||!revs[0],bad=!!(a.integrity.conflicts||a.integrity.manual_merge_warnings),sparse=a.captures<12||a.linked_intervals<6;
 const gate=!a.captures?'No selected evidence':mixed?'Single known revision required':filtered?'Filtered history: exploratory only':bad?'Reconcile conflicting evidence':sparse?'Fewer than 12 captures or 6 linked intervals':'Descriptive scope; independent policy evaluation required';
 const sources=[];
 for(const [source,x] of Object.entries(a.sources)){
  const t=a.timing[source],q=a.scenarios[source],bins=t?.phase||[],eligible=bins.reduce((n,b)=>n+b.eligible,0),advances=bins.reduce((n,b)=>n+b.advanced,0),attempts=t?.eligible_attempts??null;
  const risk=rows.some(r=>r.sources[source]?.attempts.some(v=>v.outcome==='rate_limited'||v.outcome==='http_4xx'));
  const bs=bins.filter(b=>b.eligible>0).sort((a,b)=>b.advanced/b.eligible-a.advanced/a.eligible||b.eligible-a.eligible||a.minute-b.minute),b=bs[0],phase=b&&b.advanced>0&&bs.some(v=>v.advanced/v.eligible<b.advanced/b.eligible)?b:null;
  const reports=a.imported_reports.filter(r=>r.details?.sources?.[source]),matches=reports.filter(r=>r.details.run_ids?.length===ids.size&&r.details.run_ids.every(id=>ids.has(id))&&r.first===rows[0]?.assembled&&r.last===rows.at(-1)?.assembled);
  const model=matches.length===1?matches[0].details.sources[source].forecast:null,m=model?.models?.[model.selected],met=!!(m&&model.train>=12&&model.holdout>=6&&m.evaluated===model.holdout&&m.holdout===model.holdout&&m.certain_coverage!==null&&m.certain_coverage>=.6&&m.median_width_minutes!==null&&m.median_width_minutes<=60);
  let repeat=0;for(let i=1;i<rows.length;i++){const v=rows[i].sources[source],p=rows[i-1].sources[source];if(linked(rows[i-1],rows[i])&&v?.state==='fetched'&&p?.state==='fetched'&&v.count>0&&p.count>0&&v.change==='unchanged'&&v.minimum>0&&gap(p.retrieved,v.retrieved)>0&&gap(p.retrieved,v.retrieved)<v.minimum)repeat++}
  const result=(code,action,next,priority)=>({code,action,next,priority});
  const retain=result('retain','Retain policy','Continue ordinary collection.',0);
  let f=retain,e=retain;
  if(risk)f=e=result('provider','Investigate provider protection','Review rate-limit / 4xx outcomes and cooldowns; status detail may be incomplete. Do not increase requests.',100);
  else if(x.normalization_failures)f=e=result('parser','Investigate normalization','Review recorded normalization reasons and representative fixtures; missing reasons are unknown. Verify successful fallback before changing timing or claiming savings.',90);
  else {
   if(P.includes(source)&&x.samples){
    f=mixed||bad||sparse||eligible<12?result('sparse','Retain timing; gather evidence','Use linked comparable transitions and the maintained offline analyzer.',30):phase?result('phase','Evaluate phase alignment','Test observed phase opportunities with held-out evidence and an achievable budget-neutral schedule.',60):result('timing','Evaluate source-specific timing','Compare interval and uncertainty with the fixed 20-minute research reference.',40);
    e=repeat?result('cache','Investigate repeated retrievals','Check cache guard and clock continuity.',75):x.fallbacks?result('fallback','Review fallback cost','Distinguish transport and normalization; preserve useful fallback.',70):q?.hypothetical_removed_attempts>0?result('scenario','Evaluate bounded interval scenario',q.skipped_non_unchanged_or_unknown?'Skipped changes/unknowns: no non-degradation claim; replay full snapshots.':'Apparent savings only; replay full snapshots for coverage and delay.',60):t?.unchanged>=2?result('redundancy','Evaluate redundant checks','Compare phase alignment, cache reuse and bounded backoff; unchanged does not mean waste.',50):result('sparse','Retain request budget','Gather comparable request and availability evidence.',30);
   }else if(x.fallbacks)e=result('fallback','Review fallback cost','Check stage outcomes before changing eligibility.',70);
  }
  const d=t?.detection_intervals;
  sources.push({source,freshness:f,efficiency:e,metrics:{eligible,advances,eligible_attempts:attempts,productivity:attempts?pct(advances,attempts):null,recorded_attempts:x.attempts,unknown_rows:Math.max(0,a.captures-x.known_request_samples),unchanged:t?.unchanged??null,cache:x.states.cached||0,normalization_failures:x.normalization_failures,...(x.normalization_reasons?{normalization_reasons:x.normalization_reasons}:{}),fallbacks:x.fallbacks,stage_samples:x.stage_samples,repeat,detection:d??null,phase,removed:q?.hypothetical_removed_attempts??null,scenario_attempts:q?.recorded_attempts??null,scenario_floor:q?.minimum??null,skipped_changes:q?.skipped_non_unchanged_or_unknown??null,reports:reports.length,matches:matches.length,model:model?{train:model.train,holdout:model.holdout,thresholds:met}:null}});
 }
 const lead=key=>{const b=sources.slice().sort((a,b)=>b[key].priority-a[key].priority||a.source.localeCompare(b.source))[0];return b?.[key].priority?{source:b.source,...b[key]}:{source:null,code:'retain',action:key==='freshness'?'Retain current timing':'Retain request budget',next:'No supported change in scope.',priority:0}};
 return {schema:'nexus-learn-v1',scope:{...scope,revision:revs.length===1?revs[0]:null,first:rows[0]?.assembled??null,last:rows.at(-1)?.assembled??null,captures:a.captures,linked:a.linked_intervals},scope_gate:gate,freshness:lead('freshness'),efficiency:lead('efficiency'),combined:resolvePolicy({risk:sources.some(s=>s.freshness.code==='provider')}),sources,limitations:'Advisory only. Supplied v1 reports lack decision-grade provenance; counterfactual availability and delay unverified. No collection changes authorized.'};
}
