import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const worker=readFileSync('giftcash/worker.js','utf8'),app=readFileSync('giftcash/app.js','utf8');
const epoch=Date.parse('2026-12-03T00:00:00Z');let clock=epoch,mode={},calls=[],cache=new Map(),limits=[],deny=false;
class Clock extends Date{constructor(...args){super(...(args.length?args:[clock]))}static now(){return clock}}
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const id=(c,n)=>uuid((c==='CA'?1000:2000)+n);
function row(c,n,count=4){return {card_type_id:id(c,n),name:'Synthetic '+c+' '+n,country_code:c,currency:c==='CA'?'CAD':'USD',require_physical:false,estimated_payout_days:null,min_amount:1,max_amount:count,best_rate_percent:80,tiers:Array.from({length:count},(_,i)=>({tier_id:uuid((c==='CA'?1000000:2000000)+1000*n+i),min_amount:i+1,max_amount:i+1,standard_rate_percent:80,bulk_rate_percent:null,rate_percent:80}))}}
const response=(c,rates)=>Response.json({countries:[c],rates});
const upstream=async(url,opts)=>{assert.equal(opts.redirect,'manual');assert.equal(opts.headers.Authorization,'Bearer synthetic');const u=new URL(url),c=u.searchParams.get('country'),ids=u.searchParams.get('card_type_ids')?.split(',');calls.push({c,ids});const m=mode[c];if(m==='429'||m==='filter429'&&ids)return new Response('{}',{status:429,headers:{'Retry-After':'600'}});if(m==='503')return new Response('{}',{status:503});
 if(!ids){if(m&&m!=='normal')return response(c,Array.from({length:350},(_,i)=>row(c,i,i<300?3:2)));return response(c,[row(c,999)])}
 if(m==='ignored')return response(c,[row(c,999)]);
 if(m==='reduced'&&ids.length>12)return response(c,ids.map(x=>row(c,Number(x.slice(-12))-(c==='CA'?1000:2000),Math.ceil(1000/ids.length))));
 return response(c,ids.map(x=>row(c,Number(x.slice(-12))-(c==='CA'?1000:2000))));
};
const caches={default:{async match(key){const v=cache.get(key.url);return v&&v.expiry>clock?new Response(v.body):null},async put(key,res){cache.set(key.url,{body:await res.text(),expiry:clock+1000*Number(res.headers.get('Cache-Control').split('=')[1])})},async delete(key){return cache.delete(key.url)}}};
const origin='https://synthetic.example',env={PRIVATE_ORIGIN:origin,OWNER_EMAIL:'owner@example.invalid',PRIVATE_RATES_ENABLED:'true',GIFTCASH_API_KEY:'synthetic',RATE_LIMITER:{async limit({key}){limits.push(key);return {success:key!=='upstream'||!deny}}}},ctx={access:{getIdentity:async()=>({email:env.OWNER_EMAIL})}};
const src=worker.replace('import { site } from "./site.js";','').replace('export default','const handler=');
const {handler,marketKeys}=new Function('site','fetch','caches','Date',src+'\nreturn {handler,marketKeys}')(Object.create(null),upstream,caches,Clock);
const get=async(context=ctx)=>{const r=await handler.fetch(new Request(origin+'/rates'),env,context);return {status:r.status,body:await r.json()}};
const reset=()=>{clock=epoch;mode={};calls=[];limits=[];cache.clear();deny=false};
let checks=0;const check=(name,x)=>{assert.ok(x,name);checks++;console.log('PASS',name)};
for(const c of ['CA','US']){
 const other=c==='CA'?'US':'CA';reset();mode[c]='saturation';let r=await get();const m=r.body.markets[c];check(c+' initial partial and independent guard',r.status===200&&m.coverage==='partial_known_ids'&&m.known_count===350&&m.validated_count===25&&r.body.markets[other].coverage==='guarded_unverified');
 check(c+' shared budget and exact limiter',calls.length===3&&limits.filter(x=>x==='upstream').length===3&&calls.filter(x=>x.ids).length===1);
 const original=m.fetched_at;clock+=15001;const before=calls.length;r=await get();check(c+' three 50 batches on subsequent demand',calls.length-before===3&&r.body.markets[c].validated_count===175&&calls.slice(before).every(x=>x.ids?.length===50));
 check(c+' independent batch timestamps',r.body.markets[c].fetched_at===original&&new Set(r.body.markets[c].rates.map(x=>x.fetched_at)).size===2);
 clock+=15001;r=await get();clock+=15001;r=await get();check(c+' all discovered IDs, still partial, >1000 tiers',r.body.markets[c].validated_count===350&&r.body.markets[c].coverage==='partial_known_ids'&&r.body.markets[c].rates.reduce((n,x)=>n+x.tiers.length,0)===1400);
 clock+=15001;const n=calls.length;await get();check(c+' fresh known set skips retrieval',calls.length===n);
 clock=epoch+86400000;mode[c]='503';r=await get();check(c+' discovery and partial expire',r.body.markets[c].status==='unavailable');
 reset();mode[c]='ignored';r=await get();check(c+' rejects ignored filters',r.body.markets[c].status==='unavailable'&&r.body.markets[c].error==='schema_recovery_ids'&&calls.length===3);
 reset();mode[c]='filter429';r=await get();check(c+' 429 stops and preserves deadline',r.body.markets[c].error==='upstream_http_429'&&calls.length===3);clock+=300001;const old=calls.length;await get();check(c+' shared credential cooldown',calls.length===old);
 reset();mode[c]='reduced';r=await get();check(c+' reduction without accepting saturated tiers',r.body.markets[c].rates.length===0);clock+=15001;r=await get();check(c+' smaller validated batch',r.body.markets[c].coverage==='partial_known_ids'&&calls.some(x=>x.ids?.length===12));
 reset();r=await get();const oldGuard=r.body.markets[c].fetched_at;clock+=300001;mode[c]='saturation';r=await get();check(c+' never downgrade guarded cache',r.body.markets[c].coverage==='guarded_unverified'&&r.body.markets[c].fetched_at===oldGuard&&r.body.markets[c].status==='stale');
}
reset();mode={CA:'saturation',US:'saturation'};let r=await get();check('both markets get discovery under budget',calls.length===3&&calls[0].c==='CA'&&calls[1].c==='US');clock+=15001;const n=calls.length;r=await get();check('both saturated markets progress',calls.length-n===3&&r.body.markets.CA.validated_count>0&&r.body.markets.US.validated_count>0);
reset();deny=true;r=await get();check('limiter denies upstream',calls.length===0&&r.status===503);
reset();r=await get({});check('owner guard',r.status===403&&calls.length===0);
reset();mode.US='saturation';r=await get();const good=r.body;
const prefix=app.slice(0,app.indexOf('const p=read(PREF)'));
const client=new Function('document','localStorage','Date',prefix+'\nlet problem="";return {validationIssue,valid,marketState,exportSnapshot,noteRetrieval,retrievalDiagnostics,setSnapshot:s=>snapshot=s}')( {querySelector:()=>({content:'/rates'})},{getItem:()=>null,setItem:()=>{}},Clock);
check('client accepts partial response',client.valid(good));const invalid=structuredClone(good);invalid.markets.US.validated_count++;check('client rejects count mismatch',client.validationIssue(invalid)==='us_partial_counts');
const invalidTime=structuredClone(good);invalidTime.markets.US.rates[0].fetched_at='invalid';check('client rejects invalid batch time',client.validationIssue(invalidTime)==='us_partial_timestamp');
client.setSnapshot(good);check('export labels partial',client.exportSnapshot().markets.US.coverage==='partial_known_ids');
for(let i=0;i<20;i++)client.noteRetrieval({...good,retrieval_diagnostics:good.retrieval_diagnostics.map(e=>({...e,secret:'never'}))});
check('diagnostics bounded allowlisted',client.retrievalDiagnostics.length===20&&!JSON.stringify(client.retrievalDiagnostics).includes('never')&&!JSON.stringify(client.retrievalDiagnostics).includes('Synthetic'));
console.log(checks+' targeted adaptive checks passed');
