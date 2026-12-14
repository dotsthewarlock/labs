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
