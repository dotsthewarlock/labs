import {linked,intervalStats} from './analysis.mjs?v=082';
import {gap,T} from './evidence.mjs?v=061';
import {epochOf} from './epochs.mjs?v=080';
import {nativeClock,nativeLifetime,nativeFreshness} from './evidence-clock.mjs?v=083';
const ports=['ambassador','tunnel','gordie'],cats={cbp:['standard','nexus','ready','commercial','fast'],cbsa:['standard','commercial'],dwt:['car','nexus','truck','operator']};
export const thresholds=[10,20,30,60];
const keyset=s=>(s==='dwt'?['us','ca']:ports).flatMap(p=>cats[s].map(c=>p+'.'+c));
const qualified=new Set(['advanced','unchanged','value_only']);
const bins=()=>Array.from({length:6},(_,i)=>({minute:i*10,qualified:0,advanced:0,attempts:0}));
const phases=t=>Math.floor(new Date(t).getUTCMinutes()/10);
const valid=o=>o?.status==='reported'&&o.value!==null&&o.value!==undefined&&!!T(o.at);
const reported=o=>o?.status==='reported'&&o.value!==null&&o.value!==undefined;
const newAgg=()=>({total:0,qualified:0,advanced:0,value_only:0,unchanged:0,excluded:0,cached:0,unavailable:0,baseline:0,dispositions:{},observation_clock_phase:Array(6).fill(0),retrieval_phase:bins(),events:[],lags:[],widths:[],commitLags:[],eligible_attempts:0});
const unknownCodes=new Set(['legacy_detail_unavailable','native_detail_unavailable','source_unavailable']);
function add(a,code,meta,changes=[]){
 a.total++;a.dispositions[code]=(a.dispositions[code]||0)+1;
 if(!qualified.has(code)){if(code==='cache_reused')a.cached++;else if(code==='initial_baseline')a.baseline++;else if(unknownCodes.has(code))a.unavailable++;else a.excluded++;return}
 a.qualified++;a[code]++;a.eligible_attempts+=meta.attempts;
 const phase=phases(meta.at),b=a.retrieval_phase[phase];b.qualified++;b.attempts+=meta.attempts;b.advanced+=Number(code==='advanced');
 a.events.push({phase,advance:Number(code==='advanced')});
 if(code!=='advanced')return;
 // Aggregate distinct clocks once per retrieval, not once per lane.
 for(const at of new Set(changes.map(x=>x.current.at))){a.observation_clock_phase[phases(at)]++;a.lags.push(gap(at,meta.at));a.commitLags.push(gap(at,meta.commit))}
 a.widths.push(gap(meta.previous,meta.at));
}
function phaseModel(events){
 const cut=Math.floor(events.length*.7),train=events.slice(0,cut),hold=events.slice(cut);
 const groups=Array.from({length:6},(_,phase)=>{const a=train.filter(x=>x.phase===phase);return {phase,train:a.length,advanced:a.reduce((n,x)=>n+x.advance,0),probability:a.length>=5?(a.reduce((n,x)=>n+x.advance,0)+1)/(a.length+2):null}});
 const constant=train.length?(train.reduce((n,x)=>n+x.advance,0)+1)/(train.length+2):null,scored=hold.filter(x=>groups[x.phase].probability!==null);
 const brier=fn=>scored.length?scored.reduce((n,x)=>n+(fn(x)-x.advance)**2,0)/scored.length:null;
 const enough=train.length>=30&&hold.length>=15&&scored.length>=15;
 return {train:train.length,holdout:hold.length,scored:scored.length,bins:groups,brier_phase:enough?brier(x=>groups[x.phase].probability):null,brier_constant:enough?brier(()=>constant):null,status:enough?'descriptive_holdout':'insufficient_evidence',decision:'HOLD'};
}
function finish(a,model=false){const {events,lags,widths,commitLags,...rest}=a;return {...rest,reconciled:a.total===a.qualified+a.excluded+a.cached+a.unavailable+a.baseline&&a.qualified===a.advanced+a.value_only+a.unchanged&&a.total===Object.values(a.dispositions).reduce((n,x)=>n+x,0),first_detection_lag_minutes:intervalStats(lags),commit_age_at_detection_minutes:intervalStats(commitLags),detection_window_width_minutes:intervalStats(widths),...(model?{model:phaseModel(events)}:{})}}
function aggregateCode(items){
 if(items.some(x=>x.code==='advanced'))return 'advanced';
 if(items.some(x=>x.code==='value_only'))return 'value_only';
 if(items.some(x=>x.code==='unchanged'))return 'unchanged';
 for(const c of ['legacy_detail_unavailable','native_detail_unavailable','source_unavailable','cache_reused','initial_baseline','continuity_gap','comparison_ineligible','clock_regressed','clock_invalid','coverage_changed','not_reported'])if(items.some(x=>x.code===c))return c;
 return 'not_reported';
}
function pair(key,p,q,gate,prevRetrieved,retrieved){
 const previous=p?.[key]??null,current=q?.[key]??null,flags=[];let code=gate;
 if(!code){
  if((reported(previous)&&(!valid(previous)||gap(previous.at,prevRetrieved)<0))||(reported(current)&&(!valid(current)||gap(current.at,retrieved)<0)))code='clock_invalid';
  else if(!valid(previous)||!valid(current)){code=valid(previous)!==valid(current)?'coverage_changed':'not_reported';if(code==='coverage_changed')flags.push(valid(current)?'coverage_entry':'coverage_exit')}
  else if(current.at<previous.at)code='clock_regressed';
  else if(current.at>previous.at)code='advanced';
  else code=current.value!==previous.value||current.lanes!==previous.lanes?'value_only':'unchanged';
 }
 if(valid(previous)&&valid(current)&&previous.at!==current.at)flags.push(current.at>previous.at?'clock_advanced':'clock_regressed');
 if(reported(previous)&&reported(current)&&(previous.value!==current.value||previous.lanes!==current.lanes))flags.push('value_changed');
 return {key,code,flags,previous,current};
}
function exactRecord(records,r){const n=records.get(r?.evidence_sequence);return r?.origin==='nexus-n1'&&n&&n.collection.run_id===r.run&&n.collection.revision===r.revision&&n.collection.assembled_at===r.assembled&&n.completed===r.commit_completed?n:null}
function freshAgg(){return {captures:0,fresh:0,not_fresh:0,unknown:0,known_minutes:0,unknown_minutes:0,lower:0,upper:0}}
function freshFinish(a){return {...a,capture_reconciled:a.captures===a.fresh+a.not_fresh+a.unknown,lower_percent:a.known_minutes?100*a.lower/a.known_minutes:null,upper_percent:a.known_minutes?100*a.upper/a.known_minutes:null}}
export function categoryResearch(rows,records,srcs,whole){
 const sources={},byId=new Map();
 for(const s of srcs.filter(s=>Object.hasOwn(cats,s))){
  const keys=keyset(s),groupCats=cats[s],freshCats=s==='dwt'?['operator']:groupCats,source=newAgg(),categories=Object.fromEntries(groupCats.map(k=>[k,newAgg()])),observations=Object.fromEntries(keys.map(k=>[k,newAgg()])),sensitivity=Object.fromEntries(thresholds.map(t=>[t,Object.fromEntries(freshCats.map(k=>[k,freshAgg()]))]));
  const recovered={captures:0,advanced:0,observations:0},part=new Map(),windows=[];let last=null,windowCount=0,legacyRows=0,omittedPartitions=0,omittedPhaseRows=0;
  for(let i=0;i<rows.length;i++){
   const row=rows[i],prior=rows[i-1],cur=exactRecord(records,row),old=exactRecord(records,prior),x=row.sources[s],y=prior?.sources[s],con=linked(prior,row);
   const fetched=x?.state==='fetched'&&!!T(x.retrieved)&&x.count>0&&x.attempts.some(a=>a.outcome==='ok');
   const prevRetrieved=y?.retrieved,at=x?.retrieved,commit=nativeClock(row),meta={at,previous:prevRetrieved,commit,attempts:x?.count??0};let gate=null;
   if(!con)last=null;
   if(row.origin!=='nexus-n1')gate='legacy_detail_unavailable';
   else if(!cur||!cur.observed[s])gate='native_detail_unavailable';
   else if(x?.state==='cached'&&last&&at===last)gate='cache_reused';
   else if(!fetched)gate='source_unavailable';
   else if(!con)gate=i?'continuity_gap':'initial_baseline';
   else if(!old||!old.observed[s])gate='native_detail_unavailable';
   else if(!last||last!==prevRetrieved||!['fetched','cached'].includes(y?.state)||!(gap(prevRetrieved,at)>0&&gap(prevRetrieved,at)<=40))gate='comparison_ineligible';
   const items=keys.map(k=>pair(k,old?.observed[s],cur?.observed[s],gate,prevRetrieved,at));
   const code=aggregateCode(items),advanced=items.filter(x=>x.code==='advanced');
   add(source,code,meta,advanced);for(const item of items)add(observations[item.key],item.code,meta,item.code==='advanced'?[item]:[]);
   const categoryCodes={};
   for(const k of groupCats){const a=items.filter(x=>x.key.endsWith('.'+k)),c=aggregateCode(a);categoryCodes[k]=c;add(categories[k],c,meta,a.filter(x=>x.code==='advanced'))}
   const wholeCode=whole?.byId.get(row.id)?.[s]?.code??null;
   if(wholeCode==='coverage_changed'){recovered.captures++;if(advanced.length){recovered.advanced++;recovered.observations+=advanced.length}}
   if(row.origin==='nexus-n1'){const q=byId.get(row.id)??{};q[s]={code,whole:wholeCode,categories:categoryCodes,observations:items.map(({key,code,flags})=>({key,code,flags}))};byId.set(row.id,q)}
   if(fetched)last=at;else if(gate!=='cache_reused')last=null;
   if(advanced.length){windowCount++;windows.push({sequence:row.evidence_sequence,revision:row.revision,from:prevRetrieved,through:at,commit,observations:advanced.map(v=>({key:v.key,previous_clock:v.previous.at,current_clock:v.current.at}))});if(windows.length>128)windows.shift()}
   if(row.origin==='nexus-n1'){
    const partKey=(row.revision??'unknown')+'@'+epochOf(row)+'@'+row.origin;
    let p=part.get(partKey);
    if(!p){if(part.size>=32){const key=part.keys().next().value,old=part.get(key);omittedPartitions++;omittedPhaseRows+=old.captures;part.delete(key)}p={revision:row.revision,epoch:epochOf(row),origin:row.origin,captures:0,source:newAgg(),categories:Object.fromEntries(groupCats.map(k=>[k,newAgg()]))};part.set(partKey,p)}
    p.captures++;add(p.source,code,meta,advanced);for(const k of groupCats)add(p.categories[k],categoryCodes[k],meta,advanced.filter(a=>a.key.endsWith('.'+k)));
   }else legacyRows++;
   const prevCommit=nativeClock(prior),span=prevCommit&&commit?gap(prevCommit,commit):gap(prior?.assembled,row.assembled);
   for(const t of thresholds)for(const k of freshCats){const a=sensitivity[t][k];a.captures++;const state=cur?nativeFreshness(row,x,k,{basis:'native_commit',checked:commit},t):null;if(state===true)a.fresh++;else if(state===false)a.not_fresh++;else a.unknown++;
    if(i&&span>0){const bounds=con&&old&&cur&&prevCommit&&commit?nativeLifetime(prior,y,k,{basis:'native_commit',checked:prevCommit},span,t):null;if(bounds){a.known_minutes+=span;a.lower+=bounds[0];a.upper+=bounds[1]}else a.unknown_minutes+=span}
   }
  }
  sources[s]={overlapping:finish(source),categories:Object.fromEntries(Object.entries(categories).map(([k,a])=>[k,finish(a)])),observations:Object.fromEntries(Object.entries(observations).map(([k,a])=>[k,finish(a)])),whole_source_coverage_exclusions:recovered,sensitivity:Object.fromEntries(thresholds.map(t=>[t,Object.fromEntries(Object.entries(sensitivity[t]).map(([k,a])=>[k,freshFinish(a)]))])),detection_windows:{included:windows.length,omitted:windowCount-windows.length,windows},phase_scope:{included_partitions:part.size,omitted_partition_segments:omittedPartitions,omitted_native_captures:omittedPhaseRows,legacy_detail_unavailable:legacyRows},phase_partitions:[...part.values()].map(p=>({...p,source:finish(p.source,true),categories:Object.fromEntries(Object.entries(p.categories).map(([k,a])=>[k,finish(a,true)]))}))};
 }
 return {report:{schema:'nexus-category-research-v1',sources,thresholds,decision:'HOLD',method:'Observation = fixed crossing/category slot per selected capture, category/source = one capture with any qualifying overlap. No bridging gaps or filters. A clock after retrieval is invalid for this stricter research. Source requests counted once; category and observation attempts are nonadditive. Observation phase counts distinct advanced clocks per qualified capture within each population. Lag is detection minus normalized clock, not publication lag; detection window is previous/current retrieval. Latest 128 source detection windows and up to 32 retained native phase partitions; omitted counts explicit, aggregate denominators complete. Phase models chronological 70/30, minimum 30 train/15 holdout/15 scored, >=5 training per phase, no counterfactual or policy action. Freshness is native commit evidence only, unknown legacy and intervals; DWT operator is a supplemental proxy.'},byId};
}
