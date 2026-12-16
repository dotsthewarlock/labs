import assert from 'node:assert/strict';
import {nativeRecord,projectNative,mergeNative,readNative,newNative,ORIGIN} from '../nexus-capture-lab/native-evidence.mjs';
import {intelligence} from '../nexus-capture-lab/intelligence.mjs';
const revision='adb9b778d81300c4a3969721d3cae6d6d51165bf',at=n=>new Date(Date.UTC(2026,11,14,10,n*11)).toISOString();
function entry(i){const r={status:'reported',minutes:0,observation_at:at(i),lanes_open:1};return {id:i,snapshot:{schema:'nexus-live-v2',generated_at:at(i),collection:{engine:'nexus-n1',run_id:String(Date.parse(at(i))),revision,previous_snapshot_at:i>1?at(i-1):null,configured_interval_minutes:11},sources:{cbp:{status:'ok',retrieved_at:at(i)}},directions:{us:{ambassador:{standard:r},tunnel:{standard:r}},ca:{}},supplemental:{}},diagnostics:{schema:'nexus-n1-diagnostics-v1',run_id:String(Date.parse(at(i))),revision,trigger:'schedule',started_at:at(i),completed_at:at(i),duration_ms:1,attempts:[{source:'cbp',outcome:'ok',at:at(i)}]}}}
const m=new Map([1,2].map(i=>[i,nativeRecord(entry(i))])),rows=projectNative(m);
assert.equal(rows[0].publication,null);assert.equal(rows[0].collection.origin,'nexus-n1');assert.equal(rows[0].collection.sources.cbp.coverage.standard.current,2);assert.equal(rows[1].collection.sources.cbp.comparison.advanced,2);assert.equal(rows[1].collection.sources.cbp.change,'advanced');
assert.equal(nativeRecord({...entry(1),id:20}).id,20);
assert.equal(rows[0].collection.evidence_sequence,1);
assert.equal(rows[0].collection.id,String(Date.parse(at(1))));
assert.throws(()=>nativeRecord({...entry(1),at:0}));
const mismatch=entry(1);mismatch.diagnostics.run_id='1';assert.throws(()=>nativeRecord(mismatch));
assert.equal(mergeNative([],m).rows.length,2);
const calls=[];const mock=async(url,opt)=>{calls.push(url);assert.equal(opt.credentials,'omit');assert(url.startsWith(ORIGIN));return new Response(JSON.stringify(url.endsWith('/status')?{schema:'nexus-cold-status-v1',sequence:2,runtime_revision:revision,mode:'active'}:{schema:'nexus-n1-evidence-v1',entries:[entry(1),entry(2)],next_after:2}))};
const n=await readNative(mock,newNative());assert.equal(n.records.size,2);assert.equal(calls.length,2);
const cool=await readNative(async()=>new Response('',{status:429,headers:{'Retry-After':'7200'}}),newNative(),{now:Date.now()});assert(cool.retry>Date.now()+3600000);
let invoked=false;await readNative(async()=>{invoked=true},cool);assert.equal(invoked,false);
console.log('PASS native identity, zero wait, comparable coverage, linked advances, read-only bounds and backoff');

const closed=entry(1),closed2=entry(2);
for(const e of [closed,closed2])e.snapshot.directions.us.gordie={standard:{status:'closed',minutes:null,observation_at:e.snapshot.generated_at}};
const withClosed=projectNative(new Map([closed,closed2].map(e=>[e.id,nativeRecord(e)])));
assert.equal(withClosed[1].collection.sources.cbp.comparison.advanced,2);
assert.equal(withClosed[1].collection.sources.cbp.age.n,2);
assert.equal(withClosed[1].collection.sources.cbp.coverage.standard.current,2);
const changed=entry(2);changed.snapshot.directions.us.tunnel.standard.status='closed';
assert.equal(projectNative(new Map([entry(1),changed].map(e=>[e.id,nativeRecord(e)])))[1].collection.sources.cbp.change,'unknown');
console.log('PASS closed category exclusion, valid-report denominator, and coverage-change abstention');
if(process.argv.includes('--live-readonly')){
 const get=async(path,cap)=>{
  const response=await fetch(ORIGIN+path,{redirect:'error',credentials:'omit',headers:{Origin:'https://dotsthewarlock.github.io'},signal:AbortSignal.timeout(12000)});
  assert.equal(response.status,200);assert.equal(response.headers.get('access-control-allow-origin'),'*');
  const reader=response.body.getReader(),chunks=[];let n=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>cap){await reader.cancel();throw Error('bounded response exceeded')}chunks.push(value)}}finally{reader.releaseLock()}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
 };
 const status=await get('/status',16384);
 assert.equal(status.schema,'nexus-cold-status-v1');assert(Number.isSafeInteger(status.sequence)&&status.sequence>0);
 const p=await get('/evidence?after='+Math.max(0,status.sequence-4)+'&limit=4',1200000);
 assert.equal(p.schema,'nexus-n1-evidence-v1');assert(p.entries.length>0&&p.entries.length<=4);
 const records=new Map(p.entries.map(e=>[e.id,nativeRecord(e)]));
 const rows=projectNative(records);assert.equal(rows.length,p.entries.length);
 assert(rows.every(e=>e.publication===null&&e.collection.origin==='nexus-n1'));
 console.log('PASS LIVE_READ_ONLY two bounded existing endpoint requests; normalized '+rows.length+' records; CORS; no provider or demand snapshot requests');
}

import {timingResearch} from '../nexus-capture-lab/timing.mjs';
import {publicationSummary,nativeLifetime,evidenceClock,publicationText} from '../nexus-capture-lab/evidence-clock.mjs';
import {linked} from '../nexus-capture-lab/analysis.mjs';
const normalizeEntries=es=>projectNative(new Map(es.map(e=>[e.id,nativeRecord(e)]))).map(e=>({...e.collection,run:e.collection.id,id:e.collection.id+':1',attempt:1}));
const shift=(t,m)=>new Date(Date.parse(t)+m*60000).toISOString();
const first=entry(1),second=entry(2);
first.snapshot.directions.us.ambassador.standard.observation_at=shift(at(1),-11);
const nativeRows=normalizeEntries([first,second]);
const availability=rs=>timingResearch(rs,new Map(),['cbp']).partitions[0].sources.cbp.availability;
let av=availability(nativeRows);
assert.equal(av.commit_minutes,11);assert.equal(av.verified_minutes,0);assert.equal(av.categories.standard.lower,9);assert.equal(av.categories.standard.upper,9);assert.equal(av.categories.standard.lower_percent,81.82);
const count=publicationSummary(nativeRows,new Map());
assert.equal(count.missing,0);assert.equal(count.native_commits,2);assert.equal(count.native_delivery.unmeasured,2);assert(!publicationText(count,2).includes('0/2'));
const sidecar={revision, snapshot:nativeRows[0].assembled,checked:nativeRows[0].commit_completed,verified:true,latency:0};
assert.equal(publicationSummary(nativeRows,new Map([[nativeRows[0].id,sidecar]])).native_delivery.verified,1);
const legacy={...nativeRows[0],id:'legacy',origin:undefined};
assert.equal(publicationSummary([legacy,...nativeRows],new Map()).missing,1);
assert.equal(timingResearch([legacy,...nativeRows],new Map(),['cbp']).partitions.length,2);
let gapRows=normalizeEntries([first,{...second,id:3}]);assert(!linked(...gapRows));assert.equal(availability(gapRows).categories.standard.unknown_minutes,11);
const broken=structuredClone(nativeRows);broken[1].previous=null;assert.equal(availability(broken).categories.standard.known_minutes,0);
const x=structuredClone(nativeRows[0]),c=evidenceClock(x);x.sources.cbp.state='cached';assert.deepEqual(nativeLifetime(x,x.sources.cbp,'standard',c,11),[9,9]);
x.sources.cbp.state='retained';assert.deepEqual(nativeLifetime(x,x.sources.cbp,'standard',c,11),[0,0]);
x.sources.cbp.state='fetched';x.sources.cbp.native_clocks.standard={timestamps:[at(1)],uncertain:1};assert.equal(nativeLifetime(x,x.sources.cbp,'standard',c,11),null);
x.sources.cbp.native_clocks.standard={timestamps:[at(1)],uncertain:0};assert.deepEqual(nativeLifetime(x,x.sources.cbp,'standard',c,11),[0,0]);
x.sources.cbp.native_clocks.standard={timestamps:[at(1),shift(at(1),-11)],uncertain:1};assert.deepEqual(nativeLifetime(x,x.sources.cbp,'standard',c,11),[9,11]);
x.sources.cbp.retrieved=shift(at(1),-20);assert.deepEqual(nativeLifetime(x,x.sources.cbp,'standard',c,11),[0,0]);
const many=normalizeEntries(Array.from({length:32},(_,i)=>entry(i+1)));
assert.equal(publicationSummary(many,new Map()).native_commits,32);
const model=timingResearch(many,new Map(),['cbp']).partitions[0].sources.cbp.models;
assert.equal(model.utility_basis,'native_commit');assert.equal(model.candidates[0].known_utility,model.holdout);assert(model.candidates[0].observed_utility_score>0);assert.equal(model.candidates[0].counterfactual_availability,null);
console.log('PASS 081 native availability reference 9/11=81.82%, native/legacy separation, gaps, cache/retention, uncertainty, freshness expiry, utility and 32-commit denominator');

import {utcWindow,windowCoverage,WINDOW_REQUESTS,WINDOW_BYTES} from '../nexus-capture-lab/native-evidence.mjs';
const testStart=Date.UTC(2026,11,14,0,0),testAt=i=>new Date(testStart+(i-1)*11*60000).toISOString();
function fixture(n,omit=new Set()){
 const es=Array.from({length:n},(_,i)=>{const e=entry(i+1),t=testAt(i+1),p=i?testAt(i):null,id=String(Date.parse(t));e.snapshot.generated_at=t;e.snapshot.collection.run_id=id;e.snapshot.collection.previous_snapshot_at=p;e.snapshot.sources.cbp.retrieved_at=t;for(const v of Object.values(e.snapshot.directions.us))v.standard.observation_at=t;e.diagnostics.run_id=id;e.diagnostics.started_at=t;e.diagnostics.completed_at=t;e.diagnostics.attempts[0].at=t;return e}).filter(e=>!omit.has(e.id));let calls=[],head=n,failAt=Infinity;
 return {calls,set head(x){head=x},set failAt(x){failAt=x},get:async(url,opt)=>{calls.push(url);assert.equal(opt.credentials,'omit');if(calls.length===failAt)return new Response('',{status:429,headers:{'Retry-After':'7200'}});const u=new URL(url);if(u.pathname==='/status')return new Response(JSON.stringify({schema:'nexus-cold-status-v1',sequence:head,runtime_revision:revision,mode:'active'}));assert.equal(u.pathname,'/evidence');assert.equal(u.searchParams.get('limit'),'4');const a=Number(u.searchParams.get('after')),p=es.filter(e=>e.id>a&&e.id<=head).slice(0,4);return new Response(JSON.stringify({schema:'nexus-n1-evidence-v1',entries:p,next_after:p.at(-1)?.id??null}))}};
}
for(const count of [32,221,916]){
 const f=fixture(count),batches=[],w=utcWindow(Date.parse(testAt(count))),s=await readNative(f.get,newNative(),{window:w,onBatch:x=>batches.push(x.records.size)});
 assert.equal(s.health,'ok');assert.equal(s.records.size,count);assert.equal(windowCoverage(s,w).complete,true);assert.equal(windowCoverage(s,w).available,[...s.records.values()].filter(r=>r.collection.assembled_at.slice(0,10)>=w.from).length);
 assert(f.calls.length<=WINDOW_REQUESTS);assert(s.usage.bytes<WINDOW_BYTES);assert(batches.includes(Math.min(count,32)));
 const before=f.calls.length,r=await readNative(f.get,s,{window:w});assert.equal(f.calls.length-before,1);assert.equal(r.records.size,count);
 console.log('WINDOW',count,s.usage.requests,s.usage.bytes);
}
const sf=fixture(221,new Set([199,200])),sw=utcWindow(Date.parse(testAt(221))),ss=await readNative(sf.get,newNative(),{window:sw});
assert.equal(windowCoverage(ss,sw).sequence_gaps,2);assert.equal(windowCoverage(ss,sw).available,219);assert.equal(windowCoverage(ss,sw).complete,false);
const cf=fixture(221),ctrl=new AbortController(),cs=await readNative(cf.get,newNative(),{window:sw,signal:ctrl.signal,onBatch:s=>{if(s.records.size>=32)ctrl.abort()}});
assert.equal(cs.health,'cancelled');assert.equal(cs.records.size,32);const resumed=await readNative(cf.get,cs,{window:sw});assert.equal(resumed.records.size,221);
const rf=fixture(221);rf.failAt=10;const rs=await readNative(rf.get,newNative(),{window:sw});assert.equal(rs.records.size,32);assert.equal(rs.health,'backoff');const rc=rf.calls.length;await readNative(rf.get,rs,{window:sw});assert.equal(rf.calls.length,rc);
const full=fixture(1150),fw={from:'2026-12-14',to:'2026-12-20'},fs=await readNative(full.get,newNative(),{window:fw});assert.equal(fs.records.size,1120);assert.equal(fs.health,'incomplete');assert(fs.usage.requests<=WINDOW_REQUESTS);
const inc=fixture(222);inc.head=221;const old=await readNative(inc.get,newNative(),{window:sw});inc.head=222;const before=inc.calls.length,updated=await readNative(inc.get,old,{window:sw});assert.equal(updated.records.size,222);assert.equal(inc.calls.length-before,2);
console.log('PASS progressive window, gaps, resume, cooldown, cap and incremental refresh');
