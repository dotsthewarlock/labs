// Run exact candidate in disposable workerd through Miniflare. All outbound fetches intercepted.
import { Miniflare } from 'miniflare';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const worker=readFileSync(process.argv[2]||'giftcash/worker.js','utf8');
const origin='https://synthetic.example';let calls=[],release,entered;
const started=new Promise(r=>entered=r),gate=new Promise(r=>release=r);
const wrapper="import worker from './worker.js'; export default {fetch(req,env){const u=new URL(req.url);return worker.fetch(new Request('https://synthetic.example'+u.pathname,{method:req.method,headers:req.headers}),{PRIVATE_ORIGIN:'https://synthetic.example',OWNER_EMAIL:'owner@example.invalid',PRIVATE_RATES_ENABLED:'true',GIFTCASH_API_KEY:'synthetic',RATE_LIMITER:{limit:async()=>({success:true})}},req.headers.get('X-Test-Owner')==='yes'?{access:{getIdentity:async()=>({email:'owner@example.invalid'})}}:{})}}";
const mf=new Miniflare({compatibilityDate:'2026-12-02',cf:false,modules:[{type:'ESModule',path:'entry.js',contents:wrapper},{type:'ESModule',path:'worker.js',contents:worker},{type:'ESModule',path:'site.js',contents:'export const site={};'}],outboundService:async req=>{
 const u=new URL(req.url);assert.equal(u.hostname,'api.giftcash.com');assert.equal(u.pathname,'/gc-api-rates');const c=u.searchParams.get('country');assert.ok(['CA','US'].includes(c));calls.push(c);if(c==='CA'){entered();await gate}
 if(c==='US')return new Response('{}',{status:503});
 return Response.json({countries:[c],rates:[{card_type_id:c+'card',name:'Synthetic',country_code:c,currency:'CAD',require_physical:false,estimated_payout_days:null,min_amount:5,max_amount:100,best_rate_percent:70,tiers:[{tier_id:c+'tier',min_amount:5,max_amount:100,standard_rate_percent:70,bulk_rate_percent:null,rate_percent:70}]}]});
}});
const get=()=>mf.dispatchFetch(origin+'/rates',{headers:{'X-Test-Owner':'yes'}});
try{
 const denied=await mf.dispatchFetch(origin+'/rates');assert.equal(denied.status,403);assert.equal(calls.length,0);
 const first=get();await started;
 const second=await get();const s=await second.json();assert.equal(s.markets.CA.error,'upstream_inflight');assert.equal(calls.filter(c=>c==='CA').length,1);release();
 const firstResponse=await first;assert.equal(firstResponse.status,200);assert.equal((await firstResponse.json()).markets.CA.status,'available');
 const third=await get();const t=await third.json();assert.equal(t.markets.CA.status,'available');assert.equal(t.markets.US.status,'unavailable');assert.equal(calls.length,2);
 console.log('PASS workerd request isolation, real cache, concurrent advisory suppression, owner guard, cooldown');
}finally{release();await mf.dispose()}
