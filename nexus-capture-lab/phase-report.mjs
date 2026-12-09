// Supplied reports only; no executable or unbounded metadata accepted.
const XP=['cbp','cbsa','dwt'],XM=['M0','M1_20','M1_30','M1_60','M2','M3','M4','M5'];
const xi=n=>Number.isInteger(n)&&n>=0&&n<=100000;
const xf=(n,max=1000000)=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=max;
const xo=x=>x&&typeof x==='object'&&!Array.isArray(x);
const xc=x=>{if(!x)throw Error('Invalid supplied experiment report')};
const xt=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(s)&&Number.isFinite(Date.parse(s));
const xs=a=>a.reduce((s,n)=>s+n,0);
export function parsePhaseReport(x,size){
 xc(size<=1024*1024&&xo(x)&&x.schema==='nexus-phase-experiment-v1'&&x.decision==='HOLD'&&typeof x.revision==='string'&&/^[a-f0-9]{40}$/.test(x.revision)&&[x.start,x.freeze,x.end].every(xt));
 const start=Date.parse(x.start),freeze=Date.parse(x.freeze),end=Date.parse(x.end);
 xc(freeze-start===5*86400000&&[7,14].includes((end-start)/86400000)&&xo(x.sources)&&Object.keys(x.sources).length===3);
 const out={schema:x.schema,revision:x.revision,start:x.start,freeze:x.freeze,end:x.end,decision:'HOLD',sources:{}};
 for(const s of XP){const a=x.sources[s],m=a?.model;
 xc(xo(a)&&xo(m)&&m.revision===x.revision&&xt(m.frozen_through)&&Date.parse(m.frozen_through)===freeze&&xi(m.training_n)&&typeof m.training_sha256==='string'&&/^[a-f0-9]{64}$/.test(m.training_sha256)&&xf(m.baseline,1)&&xi(a.experimental_train)&&xi(a.holdout)&&a.experimental_train<=m.training_n&&m.training_n+a.holdout<=6144);
 const t=a.training_phase_counts,h=a.holdout_phase_counts;
 xc([t,h].every(v=>Array.isArray(v)&&v.length===6&&v.every(xi))&&xs(t)===a.experimental_train&&xs(h)===a.holdout&&a.coverage_pass===(t.every(n=>n>=20)&&h.every(n=>n>=5)));
 const models={};xc(xo(a.models)&&Object.keys(a.models).length===XM.length);
 const keys=['opportunities','requests','skipped_requests','advances','skipped_advances','known_utility','unknown_utility','unknown_skipped_utility','probability_scored'];
 const b=a.models.M0;xc(xo(b)&&b.opportunities===a.holdout&&b.skipped_requests===0&&b.skipped_advances===0&&b.unknown_skipped_utility===0&&b.skipped_observed_utility===0);
 for(const k of XM){const v=a.models[k];xc(xo(v)&&keys.every(n=>xi(v[n]))&&v.opportunities<=a.holdout&&v.advances<=v.opportunities&&v.skipped_advances<=a.holdout-v.opportunities&&v.known_utility+v.unknown_utility===v.opportunities&&v.unknown_skipped_utility<=a.holdout-v.opportunities&&v.requests>=v.opportunities&&v.requests<=3*v.opportunities&&v.skipped_requests>=a.holdout-v.opportunities&&v.skipped_requests<=3*(a.holdout-v.opportunities)&&v.unknown_utility+v.unknown_skipped_utility===b.unknown_utility&&v.requests+v.skipped_requests===b.requests&&v.advances+v.skipped_advances===b.advances&&v.probability_scored<=a.holdout&&xf(v.observed_utility,20*v.known_utility+.005)&&xf(v.skipped_observed_utility,20*(a.holdout-v.opportunities-v.unknown_skipped_utility)+.005)&&Math.abs(v.observed_utility+v.skipped_observed_utility-b.observed_utility)<=.001&&v.counterfactual_availability===null&&v.counterfactual_detection_delay===null);
 xc(['brier','constant_brier_on_same_rows'].every(n=>v.probability_scored?xf(v[n],1):v[n]===null));
 models[k]=Object.fromEntries([...keys,'observed_utility','skipped_observed_utility','brier','constant_brier_on_same_rows','counterfactual_availability','counterfactual_detection_delay'].map(n=>[n,v[n]]));}
 const rejected=a.rejected==null?null:a.rejected;xc(rejected===null||xo(rejected)&&Object.keys(rejected).every(k=>['cached','unqualified_or_discontinuous'].includes(k)&&xi(rejected[k])));out.sources[s]={rejected,model:{training_n:m.training_n,training_sha256:m.training_sha256,baseline:m.baseline},experimental_train:a.experimental_train,holdout:a.holdout,training_phase_counts:t,holdout_phase_counts:h,coverage_pass:a.coverage_pass,models};
 }return out;
}
export function phaseIdentity(x){return [x.revision,...[x.start,x.freeze,x.end].map(t=>new Date(t).toISOString())].join(':')}
