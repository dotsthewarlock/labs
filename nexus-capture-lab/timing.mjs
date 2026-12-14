import {basis,evidenceClock,isNative,nativeLifetime} from './evidence-clock.mjs?v=081';
import {epochOf} from './epochs.mjs?v=080';
import {gap,round,stats} from './evidence.mjs?v=031';
import {linked,timing} from './analysis.mjs?v=081';
const researchSources=['cbp','cbsa','dwt'], researchCats={cbp:['standard','nexus','ready','commercial','fast'],cbsa:['standard','commercial'],dwt:[]};
const researchNumber=x=>Number.isFinite(x)&&x>=0;
const researchSum=a=>a.reduce((n,x)=>n+x,0);
const researchPhase=t=>Math.floor(new Date(t).getUTCMinutes()/10);
function researchPub(r,p){return evidenceClock(r,p);}
function researchConsistent(x){
 if(!x||!researchNumber(x.age?.min)||!researchNumber(x.age?.max)||!Number.isInteger(x.age.n)||x.age.n<=0||x.age.min>x.age.max||!Number.isInteger(x.recent)||x.recent>x.age.n)return false;
 if(x.recent>0&&x.age.min>20.005)return false;
 if(x.recent===0&&x.age.max<19.995&&x.state==='fetched')return false;
 return !Object.values(x.coverage||{}).some(c=>c.current>x.recent);
}
function researchLifetime(r,x,k,p,span){
 if(isNative(r))return nativeLifetime(r,x,k,p,span);
 if(!x||!['fetched','cached'].includes(x.state)||!x.retrieved||!p||!researchNumber(span)||!x.coverage?.[k])return null;
 const c=x.coverage[k];if(!c.comparable)return [0,0];
 if(!researchConsistent(x))return null;
 const lag=gap(r.assembled,p.checked),retr=gap(x.retrieved,p.checked);
 if(lag===null||retr===null||retr<0||gap(x.retrieved,r.assembled)<0)return null;
 const cap=Math.max(0,Math.min(span,20-lag,20-retr));
 return [Math.max(0,Math.min(cap,20-x.age.max-lag-.005)),Math.max(0,Math.min(cap,20-x.age.min-lag+.005))];
}
function researchAvailability(rows,source,pubs){
 const cats=researchCats[source],result=Object.fromEntries(cats.map(k=>[k,{lower:0,upper:0,known_minutes:0,unknown_minutes:0,conflicts:0}]));
 const native=isNative(rows[0]);let verified=0,unknown=0;
 for(let i=1;i<rows.length;i++){
  const r=rows[i-1],n=rows[i],a=researchPub(r,pubs.get(r.id)),b=researchPub(n,pubs.get(n.id)),assembly=gap(r.assembled,n.assembled);
  if(!(assembly>0))continue;
  const span=a&&b?gap(a.checked,b.checked):null;
  if(!linked(r,n)||!(span>0)){const missing=native&&span>0?span:assembly;unknown+=missing;for(const v of Object.values(result))v.unknown_minutes+=missing;continue;}
  verified+=span;
  for(const k of cats){const v=result[k],bounds=researchLifetime(r,r.sources[source],k,a,span);
   if(!bounds){v.unknown_minutes+=span;if(r.sources[source]?.coverage?.[k]?.comparable)v.conflicts++;continue;}
   v.known_minutes+=span;v.lower+=bounds[0];v.upper+=bounds[1];
  }
 }
 for(const v of Object.values(result)){v.lower_percent=v.known_minutes?round(100*v.lower/v.known_minutes):null;v.upper_percent=v.known_minutes?round(100*v.upper/v.known_minutes):null;for(const k of ['lower','upper','known_minutes','unknown_minutes'])v[k]=round(v[k]);}
 return native?{basis:'native_commit',commit_minutes:round(verified),verified_minutes:0,unknown_interval_minutes:round(unknown),categories:result,method:'Consecutive linked native commit boundaries; category observation expiry and independent source/snapshot clocks; not independent public delivery. Gaps unknown; no extrapolation.'}:{verified_minutes:round(verified),unlinked_or_unverified_assembly_proxy_minutes:round(unknown),categories:result,method:'Verified-check boundaries are visibility proxies; rounded aggregate ages bound expiry. No extrapolation across revision or missing intervals.'};
}
function researchOpportunities(rows,source,pubs){
 const out=[];
 for(const r of rows){const x=r.sources[source];if(!x||x.state!=='fetched'||!x.retrieved||!(x.count>0)||!x.attempts.some(a=>a.outcome==='ok')||!researchConsistent(x)||gap(x.retrieved,r.assembled)<0)continue;
  const p=researchPub(r,pubs.get(r.id)),lag=p?gap(r.assembled,p.checked):null;
  const life=lag===null?null:Math.max(0,Math.min(20-gap(x.retrieved,p.checked),20-lag,20-x.age.min-lag));
  const cat=researchCats[source],bounds=cat.map(k=>researchLifetime(r,x,k,p,20));
  const utility=cat.length?(bounds.every(Boolean)?researchSum(bounds.map(b=>b[0]))/cat.length:null):isNative(r)?nativeLifetime(r,x,'operator',p,20)?.[0]??null:life===null?null:Math.max(0,Math.min(life,20-x.age.max-lag-.005));
  out.push({at:x.retrieved,phase:researchPhase(x.retrieved),fresh:x.recent>0?1:0,requests:x.count,life,utility,day:x.retrieved.slice(0,10)});
 }
 return out;
}
function researchModels(ops){
 const cut=Math.floor(ops.length*.7),train=ops.slice(0,cut),hold=ops.slice(cut);
 const bins=Array.from({length:6},(_,phase)=>{const a=train.filter(x=>x.phase===phase),u=a.filter(x=>x.utility!==null);return {phase,train:a.length,probability:a.length?(researchSum(a.map(x=>x.fresh))+1)/(a.length+2):null,utility_per_request:u.length>=5?researchSum(u.map(x=>x.utility))/researchSum(u.map(x=>x.requests)):null};});
 const best=bins.filter(b=>b.train>=5&&b.utility_per_request!==null).sort((a,b)=>b.utility_per_request-a.utility_per_request||a.phase-b.phase)[0];
 const supported=bins.filter(b=>b.train>=5&&b.probability!==null);
 const baselineP=train.length?(researchSum(train.map(x=>x.fresh))+1)/(train.length+2):null;
 const predict=x=>{const b=bins[x.phase];return b.train>=5?b.probability:null;};
 const scored=hold.filter(x=>predict(x)!==null);
 const brier=(a,f)=>a.length?round(researchSum(a.map(x=>(f(x)-x.fresh)**2))/a.length):null;
 const summarize=(name,choose)=>{
  let clock=null;const chosen=[];
  for(const x of hold){if(choose(x,clock)){chosen.push(x);clock=x.at;}}
  const known=chosen.filter(x=>x.utility!==null);
  const days={};for(const x of chosen){const d=days[x.day]??={requests:0,known:0,utility:0};d.requests+=x.requests;if(x.utility!==null){d.known++;d.utility+=x.utility;}}
  return {name,opportunities:chosen.length,requests:researchSum(chosen.map(x=>x.requests)),fresh:researchSum(chosen.map(x=>x.fresh)),known_utility:known.length,observed_utility_score:round(researchSum(known.map(x=>x.utility))),days,off_phase_credit:0,counterfactual_availability:null};
 };
 const floor=n=>(x,clock)=>clock===null||gap(clock,x.at)>=n;
 const candidates=[summarize('observed',()=>true),summarize('fixed_20',floor(20)),summarize('fixed_60',floor(60)),summarize('phase_aligned',(x,c)=>!!best&&x.phase===best.phase&&floor(9)(x,c)),summarize('empirical_phase',(x,c)=>supported.length>0&&predict(x)!==null&&predict(x)>=baselineP&&floor(9)(x,c))];
 return {train:train.length,holdout:hold.length,minimum_samples_met:train.length>=30&&hold.length>=15,bins,best_phase:best?.phase??null,holdout_scored:scored.length,brier_phase:brier(scored,predict),brier_constant:brier(scored,()=>baselineP),candidates,decision:'HOLD',limitations:'Selected observed successful opportunities only; request totals exclude unqualified checks, no changed-clock, publication, cache or off-phase replay. Scores are descriptive, not time-weighted counterfactual availability.'};
}
export function timingResearch(rows,pubs,srcs){
 const groups=new Map();for(const r of rows){const k=(r.revision??'unknown')+'@'+epochOf(r)+'@'+basis(r);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
 const partitions=[];for(const [key,rs] of groups){const sources={};for(const s of researchSources.filter(s=>srcs.includes(s))){
  const xs=rs.map(r=>r.sources[s]).filter(Boolean),ops=researchOpportunities(rs,s,pubs),t=timing(rs,[s])[s],attempts=xs.flatMap(x=>x.attempts),path=xs.flatMap(x=>x.path||[]);
  sources[s]={samples:xs.length,attempts:attempts.length,unknown_request_rows:rs.length-xs.filter(x=>x.count!==null).length,outcomes:attempts.reduce((a,x)=>(a[x.outcome]=(a[x.outcome]||0)+1,a),{}),age_max:stats(xs.map(x=>x.age?.max??null)),inconsistent_rows:xs.filter(x=>x.coverage&&Object.values(x.coverage).some(c=>c.comparable)&&!researchConsistent(x)).length,normalization_failure_count:path.filter(x=>x.fallback==='normalization_failure').length,normalization_failure_ms:researchSum(path.filter(x=>x.fallback==='normalization_failure'&&researchNumber(x.duration)).map(x=>x.duration)),availability:researchAvailability(rs,s,pubs),detection:t,models:{...researchModels(ops),...(isNative(rs[0])?{utility_basis:'native_commit',limitations:'Selected observed successful opportunities; native committed remaining-life utility, not public visibility or additional available minutes; no off-phase or counterfactual credit.'}:{})}};
 }
 partitions.push({revision:rs[0].revision??'unknown',...(isNative(rs[0])?{basis:'native_commit'}:{}),captures:rs.length,first:rs[0]?.assembled,last:rs.at(-1)?.assembled,sources});}
 return {schema:'nexus-timing-research-v1',partitions,decision:'HOLD',gate:'G2/G3 not established: observed-opportunity comparison is not full snapshot counterfactual replay; G8 activation withheld.'};
}
