// Synthetic-only exact route and controller source; private site data replaced by fixtures.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
const fixtures=JSON.parse(readFileSync(process.argv[2],'utf8'));
const origin='https://synthetic.example', uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner='owner@example.invalid';
const wrapper="import worker from './worker.js'; export default {fetch(req,env){const u=new URL(req.url);return worker.fetch(new Request('https://synthetic.example'+u.pathname+u.search,req),{...env,PRIVATE_ORIGIN:'https://synthetic.example',OWNER_EMAIL:'owner@example.invalid',PRIVATE_RATES_ENABLED:'true',GIFTCASH_API_KEY:'synthetic-only',DIAGNOSTICS_LIVE_ENABLED:'true',RATE_LIMITER:{limit:async({key})=>{if(key!=='upstream'&&!key.startsWith('client:'))throw Error('unexpected limiter key');return {success:!(key==='upstream'&&req.headers.get('X-Test-Limiter')==='deny')}}}},req.headers.get('X-Test-Owner')==='yes'?{access:{getIdentity:async()=>({email:'owner@example.invalid'})}}:{})}}";
let checks=0;
const pass=(name)=>{checks++;console.log('PASS',name)};
function fixtureRow(c,id,n=1){return {card_type_id:id,name:'Synthetic',country_code:c,currency:c==='CA'?'CAD':'USD',require_physical:false,estimated_payout_days:null,min_amount:1,max_amount:n,best_rate_percent:80,tiers:Array.from({length:n},(_,i)=>({tier_id:uuid((c==='CA'?1000000:2000000)+Number(id.slice(-12))*10+i),min_amount:i+1,max_amount:i+1,rate_percent:80,standard_rate_percent:80,bulk_rate_percent:null}))}}
async function environment(unlocked=false,mode='normal'){
 const f=structuredClone(fixtures),calls=[];
 if(unlocked){assert.equal(f.production['diagnostics.js'].split('DIAGNOSTICS_LIVE_RELEASE=false').length,2);f.production['diagnostics.js']=f.production['diagnostics.js'].replace('DIAGNOSTICS_LIVE_RELEASE=false','DIAGNOSTICS_LIVE_RELEASE=true')}
 const modules=(src)=>Object.entries(src).map(([path,contents])=>({type:'ESModule',path,contents}));
 const outbound=async req=>{const u=new URL(req.url);assert.equal(u.origin,'https://api.giftcash.com');assert.equal(u.pathname,'/gc-api-rates');assert.equal(req.headers.get('Authorization'),'Bearer synthetic-only');const c=u.searchParams.get('country'),ids=u.searchParams.get('card_type_ids')?.split(',');assert.ok(['CA','US'].includes(c));assert.ok(!ids||ids.length<=50);calls.push({market:c,ids:ids?.length||0});if(mode==='all429'||(mode==='filtered429'&&ids))return Response.json({error:'synthetic'},{status:429,headers:{'Retry-After':'120'}});return Response.json({countries:[c],rates:(ids||[uuid(c==='CA'?100:200)]).map(id=>fixtureRow(c,id))})};
 const mf=new Miniflare(convertV4MiniflareOptions({cf:false,workers:[
 {name:'prod-test',compatibilityDate:'2026-11-23',modules:modules({'entry.js':wrapper,...f.production}),durableObjects:{DIAGNOSTICS_BUDGET:{className:'BudgetController',scriptName:'controller-test'}},outboundService:outbound},
 {name:'controller-test',compatibilityDate:'2026-11-23',modules:modules({'worker.js':f.controller['worker.js'],...f.controller}),durableObjects:{BUDGET:{className:'BudgetController',useSQLite:true}},outboundService:async()=>{throw Error('controller must never access upstream')}}
 ]}));
 const post=(action,b,options={})=>mf.dispatchFetch(origin+'/diagnostics/api/'+action,{method:'POST',headers:{'X-Test-Owner':'yes',Origin:origin,'X-Lab-Action':'1','Content-Type':'application/json',...options},body:JSON.stringify(b)});
 const get=(path,auth=true)=>mf.dispatchFetch(origin+path,{headers:auth?{'X-Test-Owner':'yes'}:{}});
 return {mf,calls,post,get,state:async()=>{const r=await post('state',{});assert.equal(r.status,200);return r.json()}};
}
const session=(s,mode,budget=3)=>({revision:s.revision,mode,budget,confirm:true});
const synthetic=(s,scenario='normal',size=50)=>({revision:s.revision,session:s.session,attempt:s.attempted+1,market:'US',batch_size:size,strategy:'dense',offset:0,scenario});
const live=(s,ids)=>({revision:s.revision,session:s.session,attempt:s.attempted+1,market:'US',batch_size:ids.length,ids});
let e=await environment();
try{
 assert.equal((await e.get('/diagnostics',false)).status,403);assert.equal((await e.get('/diagnostics/control.js',false)).status,403);pass('owner guard on diagnostic page and assets');
 assert.equal((await e.get('/diagnostics?utm_source=fixture')).status,200);assert.equal((await e.get('/')).status,200);assert.equal((await e.get('/diagnostics/not-a-route')).status,404);pass('route and static query parity');
 assert.equal((await e.post('state',{}, {Origin:'https://foreign.invalid'})).status,403);assert.equal((await e.post('reserve',{})).status,404);assert.equal((await e.post('complete',{})).status,404);pass('origin and internal route denial');
 let s=await e.state();assert.equal(s.live_enabled,false);assert.equal((await e.post('start',session(s,'live'))).status,403);assert.equal((await e.post('run',live(s,[uuid(10)]))).status,403);pass('hard lock despite live flag and synthetic secret');
 assert.equal((await e.post('start',session(s,'synthetic',4))).status,400);s=await (await e.post('start',session(s,'synthetic'))).json();assert.equal(s.stop,'active');assert.equal((await e.post('run',synthetic(s,'normal',51))).status,400);pass('budget and size limits');
 const [a,b]=await Promise.all([e.post('run',synthetic(s)),e.post('run',synthetic(s))]);assert.deepEqual([a.status,b.status].sort(),[200,409]);s=await (a.status===200?a:b).json();assert.equal(s.attempted,1);assert.equal(s.events[0].tier_count,208);assert.equal(s.events[0].returned_count,50);pass('cross-worker SQLite DO atomic concurrent synthetic attempt');
 const old=s;s=await (await e.post('run',synthetic(s))).json();assert.equal(s.attempted,2);assert.equal((await e.post('run',synthetic(old))).status,409);s=await (await e.post('run',synthetic(s))).json();assert.equal(s.stop,'budget_exhausted');assert.equal((await e.post('run',synthetic(s))).status,409);pass('replay and exhaustion');
 assert.equal(e.calls.length,0);assert.ok(!JSON.stringify(s.events).includes('fixture-US-'));pass('synthetic request isolation and sanitized events');
 s=await (await e.post('start',session(s,'synthetic'))).json();s=await (await e.post('run',synthetic(s,'throttled'))).json();assert.equal(s.stop,'http_429');assert.equal(s.events[0].retry_after_seconds,120);assert.equal((await e.post('run',synthetic(s))).status,409);pass('synthetic 429 stop');
 const first=await e.get('/rates');assert.equal(first.status,200);const x=await first.json();assert.equal(x.markets.CA.status,'available');assert.equal(x.markets.US.status,'available');assert.equal(e.calls.length,2);const second=await e.get('/rates');assert.equal(second.status,200);assert.equal(e.calls.length,2);pass('locked production cache and retrieval parity');
}finally{await e.mf.dispose()}
e=await environment(true,'normal');
try{
 let s=await e.state();assert.equal(s.live_enabled,true);s=await (await e.post('start',session(s,'live'))).json();assert.equal(s.stop,'active');
 assert.equal((await e.post('run',live(s,Array.from({length:51},(_,i)=>uuid(i+1))))).status,400);assert.equal((await e.post('run',live(s,[uuid(1),uuid(1)]))).status,400);pass('future live fixture size and duplicate guard');
 const body=live(s,[uuid(10),uuid(11)]);const [a,b]=await Promise.all([e.post('run',body),e.post('run',body)]);assert.deepEqual([a.status,b.status].sort(),[200,409]);s=await (a.status===200?a:b).json();assert.equal(s.attempted,1);assert.equal(s.events[0].code,'accepted');assert.equal(s.events[0].tier_count,2);assert.equal(e.calls.length,1);assert.ok(!JSON.stringify(s.events).includes(uuid(10)));assert.equal((await e.post('run',body)).status,409);pass('future live fixture atomic reserve complete and replay');
 s=await (await e.post('run',live(s,[uuid(12)]),{'X-Test-Limiter':'deny'})).json();assert.equal(s.stop,'local_throttled');assert.equal(e.calls.length,1);pass('shared upstream limiter stops before transport');
}finally{await e.mf.dispose()}
e=await environment(true,'filtered429');
try{let s=await e.state();s=await (await e.post('start',session(s,'live'))).json();s=await (await e.post('run',live(s,[uuid(20)]))).json();assert.equal(s.stop,'http_429');assert.equal(s.events[0].retry_after_seconds,120);assert.equal((await e.post('start',session(s,'live'))).status,429);assert.equal((await e.get('/rates')).status,503);assert.equal(e.calls.length,1);pass('future live fixture diagnostic 429 shared cooldown blocks production')}finally{await e.mf.dispose()}
e=await environment(true,'all429');
try{assert.equal((await e.get('/rates')).status,503);assert.equal(e.calls.length,1);const s=await e.state();assert.ok(s.cooldown_until>Date.now());assert.equal((await e.post('start',session(s,'live'))).status,429);assert.equal(e.calls.length,1);pass('future live fixture production 429 prevents diagnostic session')}finally{await e.mf.dispose()}
console.log('PASS '+checks+' integrated workerd gates; all provider responses synthetic');
