import {P,stats,pct} from './evidence.mjs?v=061';
import {epochOf} from './epochs.mjs?v=080';
export function intelligence(a,rows){
 const cohorts=new Map();
 for(const r of rows){const k=(r.revision||'unknown')+'@'+epochOf(r)+'@'+(r.origin||'legacy');if(!cohorts.has(k))cohorts.set(k,[]);cohorts.get(k).push(r)}
 const profiles=[];
 for(const s of P.filter(s=>a.sources[s])){
  const x=a.sources[s],t=a.timing[s],l=a.learn.sources.find(r=>r.source===s),rs=rows.filter(r=>r.sources[s]),known=rs.filter(r=>r.sources[s].count!==null),attempts=known.reduce((n,r)=>n+r.sources[s].count,0);
  const bad=known.filter(r=>r.sources[s].attempts.some(x=>['rate_limited','http_4xx'].includes(x.outcome))),failed=rs.filter(r=>['failed','retained'].includes(r.sources[s].state));
  const cov=Object.entries(x.comparable).map(([category,v])=>({category,comparable:v.comparable,known:v.n,percent:pct(v.comparable,v.n)}));
  const phase=t?.phase||[],eligible=phase.reduce((n,v)=>n+v.eligible,0),advances=phase.reduce((n,v)=>n+v.advanced,0);
  const model=a.research.partitions.length===1?a.research.partitions[0].sources[s]?.models:null;
  const strength=cohorts.size!==1||!rows[0]?.revision?'mixed / unknown':eligible>=12&&a.linked_intervals>=6?'descriptive':'limited';
  const action=!rs.length?'Insufficient evidence':bad.length?'Investigate provider protection':failed.length?'Investigate source reliability':l?.freshness.action||'Retain; collect evidence';
  profiles.push({source:s,samples:rs.length,known_request_rows:known.length,attempts,failed:failed.length,protection_events:bad.length,age:x.age_max,coverage:cov,eligible,advances,advances_per_eligible_request:pct(advances,t?.eligible_attempts),detection:t?.detection_intervals,phase,model:model?{train:model.train,holdout:model.holdout,scored:model.holdout_scored,brier_phase:model.brier_phase,brier_constant:model.brier_constant}:null,availability:a.research.partitions.length===1?a.research.partitions[0].sources[s]?.availability??null:null,strength,action,reason:!rs.length?'No captures for this source in selected scope.':bad.length?'Recorded provider protection outcomes take precedence.':failed.length?'Failed or retained source rows require review.':l?.freshness.next||'No qualified change.',priority:bad.length?100:failed.length?80:l?.freshness.priority||0,evidence:(bad.length?bad:failed.length?failed:rs).slice(-8).map(r=>({origin:r.origin||'legacy / imported',run:r.run,attempt:r.attempt,revision:r.revision,assembled:r.assembled})),limitations:'Captured sample statistics; not agency update SLA or counterfactual availability.'});
 }
 profiles.sort((a,b)=>b.priority-a.priority||a.source.localeCompare(b.source));
 return {schema:'nexus-intelligence-v1',profiles,scope_cohorts:cohorts.size,decision:a.learn.combined,limitations:'Advisory only. Unknown intervals and unobserved opportunities remain unknown; G8 HOLD.'};
}
