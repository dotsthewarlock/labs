import assert from 'node:assert/strict';
import {nativeRecord,projectNative,mergeNative,readNative,newNative,ORIGIN} from '../nexus-capture-lab/native-evidence.mjs';
import {intelligence} from '../nexus-capture-lab/intelligence.mjs';
const revision='adb9b778d81300c4a3969721d3cae6d6d51165bf',at=n=>new Date(Date.UTC(2026,11,14,10,n*11)).toISOString();
function entry(i){const r={status:'reported',minutes:0,observation_at:at(i),lanes_open:1};return {id:i,snapshot:{schema:'nexus-live-v2',generated_at:at(i),collection:{engine:'nexus-n1',run_id:String(i),revision,previous_snapshot_at:i>1?at(i-1):null,configured_interval_minutes:11},sources:{cbp:{status:'ok',retrieved_at:at(i)}},directions:{us:{ambassador:{standard:r},tunnel:{standard:r}},ca:{}},supplemental:{}},diagnostics:{schema:'nexus-n1-diagnostics-v1',run_id:String(i),revision,trigger:'schedule',started_at:at(i),completed_at:at(i),duration_ms:1,attempts:[{source:'cbp',outcome:'ok',at:at(i)}]}}}
const m=new Map([1,2].map(i=>[i,nativeRecord(entry(i))])),rows=projectNative(m);
assert.equal(rows[0].publication,null);assert.equal(rows[0].collection.origin,'nexus-n1');assert.equal(rows[0].collection.sources.cbp.coverage.standard.current,2);assert.equal(rows[1].collection.sources.cbp.comparison.advanced,2);assert.equal(rows[1].collection.sources.cbp.change,'advanced');
assert.throws(()=>nativeRecord({...entry(1),id:2}));
assert.equal(mergeNative([],m).rows.length,2);
const calls=[];const mock=async(url,opt)=>{calls.push(url);assert.equal(opt.credentials,'omit');assert(url.startsWith(ORIGIN));return new Response(JSON.stringify(url.endsWith('/status')?{schema:'nexus-cold-status-v1',sequence:2,runtime_revision:revision,mode:'active'}:{schema:'nexus-n1-evidence-v1',entries:[entry(1),entry(2)],next_after:2}))};
const n=await readNative(mock,newNative());assert.equal(n.records.size,2);assert.equal(calls.length,2);
const cool=await readNative(async()=>new Response('',{status:429,headers:{'Retry-After':'7200'}}),newNative(),{now:Date.now()});assert(cool.retry>Date.now()+3600000);
let invoked=false;await readNative(async()=>{invoked=true},cool);assert.equal(invoked,false);
console.log('PASS native identity, zero wait, comparable coverage, linked advances, read-only bounds and backoff');
