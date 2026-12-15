import assert from 'node:assert/strict';
import {nativeRecord,projectNative} from '../nexus-capture-lab/native-evidence.mjs';
import {timing} from '../nexus-capture-lab/analysis.mjs';
import {comparisonAudit} from '../nexus-capture-lab/comparison-trace.mjs';
import {categoryResearch} from '../nexus-capture-lab/category-research.mjs';
import {nativeLifetime,nativeFreshness} from '../nexus-capture-lab/evidence-clock.mjs';
const revision='adb9b778d81300c4a3969721d3cae6d6d51165bf',at=n=>new Date(Date.UTC(2026,11,14,10,n*11)).toISOString();
function entry(i){const t=at(i),r={status:'reported',minutes:0,observation_at:t,lanes_open:1};const directions={ambassador:{standard:r},tunnel:{standard:r}};if(i<=11&&i%2===0)directions.gordie={fast:r};return {id:i,snapshot:{schema:'nexus-live-v2',generated_at:t,collection:{engine:'nexus-n1',run_id:String(Date.parse(t)),revision,previous_snapshot_at:i>1?at(i-1):null,configured_interval_minutes:11},sources:{cbp:{status:'ok',retrieved_at:t}},directions:{us:directions,ca:{}},supplemental:{}},diagnostics:{schema:'nexus-n1-diagnostics-v1',run_id:String(Date.parse(t)),revision,trigger:'schedule',started_at:t,completed_at:t,duration_ms:1,attempts:[{source:'cbp',outcome:'ok',at:t}]}}}
const records=new Map(Array.from({length:85},(_,i)=>[i+1,nativeRecord(entry(i+1))]));
const rows=projectNative(records).map(e=>({...e.collection,id:e.collection.id+':1',run:e.collection.id,attempt:1}));
const audit=comparisonAudit(),original=timing(rows,['cbp'],audit.record),result=categoryResearch(rows,records,['cbp'],audit).report.sources.cbp;
assert.deepEqual(timing(rows,['cbp']),original);
assert.equal(result.overlapping.advanced,84);assert.equal(result.overlapping.qualified,84);
assert.equal(result.categories.standard.advanced,84);assert.equal(result.observations['ambassador.standard'].advanced,84);
assert.equal(result.whole_source_coverage_exclusions.advanced,10);assert.equal(result.whole_source_coverage_exclusions.observations,20);
assert.equal(result.overlapping.eligible_attempts,84);
assert.equal(result.sensitivity[20].standard.lower_percent,100);
assert(Math.abs(result.sensitivity[10].standard.lower_percent-1000/11)<1e-8);

assert(result.overlapping.reconciled);for(const x of [...Object.values(result.categories),...Object.values(result.observations)])assert(x.reconciled&&x.total===85);
assert(result.phase_partitions[0].source.model.status==='descriptive_holdout');
const filtered=categoryResearch([rows[0],rows[2]],records,['cbp'],audit).report.sources.cbp;assert.equal(filtered.overlapping.qualified,0);assert.equal(filtered.overlapping.dispositions.continuity_gap,1);
const altered=new Map(records);const z=structuredClone(altered.get(2));z.observed.cbp['ambassador.standard'].at=at(0);z.observed.cbp['tunnel.standard'].at=at(3);altered.set(2,z);
const a=categoryResearch(rows.slice(0,2),altered,['cbp'],audit).report.sources.cbp;assert.equal(a.observations['ambassador.standard'].dispositions.clock_regressed,1);assert.equal(a.observations['tunnel.standard'].dispositions.clock_invalid,1);
const legacy={...rows[0],origin:'legacy'};assert.equal(categoryResearch([legacy],records,['cbp'],audit).report.sources.cbp.overlapping.unavailable,1);
const r=rows[0],clock={basis:'native_commit',checked:r.commit_completed};assert.equal(nativeFreshness(r,r.sources.cbp,'standard',clock,20),true);assert.deepEqual(nativeLifetime(r,r.sources.cbp,'standard',clock,11),nativeLifetime(r,r.sources.cbp,'standard',clock,11,20));
const large=new Map(Array.from({length:1120},(_,i)=>[i+1,nativeRecord(entry(i+1))]));const lr=projectNative(large).map(e=>({...e.collection,id:e.collection.id+':1',run:e.collection.id,attempt:1}));const big=categoryResearch(lr,large,['cbp','cbsa','dwt'],null);assert.equal(big.report.sources.cbp.overlapping.total,1120);assert(big.byId.size===1120);assert(JSON.stringify(big.report).length<2*1048576);
console.log('PASS 083 independent overlap, exact denominators, coverage recovery, gaps, future and regressed clocks, freshness threshold parity, holdout and bounded native window');

// Reproduce the observed aggregate population, without using private records.
const synthetic=new Map();let lastClock=at(1);
for(let i=1;i<=85;i++){const e=entry(i);if(i<=19&&i>1)lastClock=at(i);for(const p of Object.values(e.snapshot.directions.us))for(const v of Object.values(p))v.observation_at=lastClock;synthetic.set(i,nativeRecord(e))}
const sr=projectNative(synthetic).map(e=>({...e.collection,id:e.collection.id+':1',run:e.collection.id,attempt:1})),sa=comparisonAudit();timing(sr,['cbp'],sa.record);const sy=categoryResearch(sr,synthetic,['cbp'],sa).report.sources.cbp;assert.equal(sa.summary().cbp.advanced,8);assert.equal(sa.summary().cbp.qualified,74);assert.equal(sy.overlapping.advanced,18);assert.equal(sy.overlapping.qualified,84);assert.equal(sy.whole_source_coverage_exclusions.advanced,10);
const cache=structuredClone(rows.slice(0,3));cache[1].sources.cbp.state='cached';cache[1].sources.cbp.retrieved=cache[0].sources.cbp.retrieved;cache[1].sources.cbp.count=0;const cachedRecords=new Map(records);const cachedRecord=structuredClone(cachedRecords.get(2));cachedRecord.observed.cbp=structuredClone(records.get(1).observed.cbp);cachedRecords.set(2,cachedRecord);const ca=categoryResearch(cache,cachedRecords,['cbp'],null).report.sources.cbp;assert.equal(ca.overlapping.cached,1);assert.equal(ca.overlapping.qualified,1);
const missing=new Map(records),m=structuredClone(missing.get(2));m.observed.cbp['ambassador.standard'].at=null;missing.set(2,m);const mi=categoryResearch(rows.slice(0,2),missing,['cbp'],null).report.sources.cbp;assert.equal(mi.observations['ambassador.standard'].dispositions.clock_invalid,1);assert.equal(mi.overlapping.advanced,1);
assert.equal(big.report.sources.cbp.detection_windows.included,128);assert.equal(big.report.sources.cbp.detection_windows.omitted,991);
const varied=new Map(),vr=[];for(let i=1;i<=40;i++){const e=entry(i);e.snapshot.collection.revision=e.diagnostics.revision=i.toString(16).padStart(40,'0');varied.set(i,nativeRecord(e))}const vrRows=projectNative(varied).map(e=>({...e.collection,id:e.collection.id+':1',run:e.collection.id,attempt:1}));const va=categoryResearch(vrRows,varied,['cbp'],null).report.sources.cbp;assert.equal(va.phase_partitions.length,32);assert.equal(va.phase_scope.omitted_native_captures,8);assert.equal(va.overlapping.total,40);assert.equal(va.overlapping.qualified,0);
console.log('PASS 083 exact 85-capture synthetic aggregate mechanism, cache and missing-clock isolation, bounded phase and detection detail');
