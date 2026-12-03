import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const origin="https://fixture.example",path="/diagnostic-v114-once";
const src=(await readFile(new URL("../giftcash/worker.js",import.meta.url),"utf8")).replace('import { site } from "./site.js";','const site={"/":{body:"unchanged",type:"text/html"}};');
const {default:worker}=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
const uuid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const id=n=>uuid(n+10000);
const row=(n,tiers=1,country="US")=>({card_type_id:id(n),name:"Synthetic",country_code:country,currency:country==="US"?"USD":"CAD",require_physical:false,estimated_payout_days:null,min_amount:1,max_amount:tiers,best_rate_percent:80,tiers:Array.from({length:tiers},(_,i)=>({tier_id:uuid(n*100+i+100000),min_amount:i+1,max_amount:i+1,standard_rate_percent:80,rate_percent:80,bulk_rate_percent:null}))});
const raw=(rows,country="US")=>({countries:[country],rates:rows});
const big=raw(Array.from({length:100},(_,i)=>row(i,10)));
const response=x=>new Response(JSON.stringify(x),{headers:{"Content-Type":"application/json"}});
const env={PRIVATE_ORIGIN:origin,OWNER_EMAIL:"fixture@example.invalid",PRIVATE_RATES_ENABLED:"true",GIFTCASH_API_KEY:"synthetic",RATE_LIMITER:{limit:async()=>({success:true})}};
const ctx={access:{getIdentity:async()=>({email:env.OWNER_EMAIL})}};
const post=()=>new Request(origin+path,{method:"POST",headers:{Origin:origin,"Content-Type":"application/x-www-form-urlencoded" },body:"confirm=once"});
let calls=[],cache=new Map(),mode="success";
globalThis.caches={default:{match:async k=>cache.get(k.url)?.clone(),put:async(k,v)=>{cache.set(k.url,v.clone())},delete:async k=>cache.delete(k.url)}};
globalThis.fetch=async url=>{const u=new URL(url);calls.push(u);const ids=u.searchParams.get("card_type_ids")?.split(",");if(!ids)return response(big);
if(mode==="429")return new Response("",{status:429,headers:{"Retry-After":"600"}});
if(mode==="ignored")return response(big);
return response(raw(ids.map(x=>row(Number(x.slice(-12))-10000))))};
const run=async()=>{const r=await worker.fetch(post(),env,ctx);return {status:r.status,body:await r.json()}};
assert.equal((await worker.fetch(new Request(origin+path),env,{})).status,403);assert.equal(calls.length,0);
assert.equal((await worker.fetch(new Request(origin+path),env,ctx)).status,200);assert.equal(calls.length,0);
assert.equal(await (await worker.fetch(new Request(origin+"/"),env,ctx)).text(),"unchanged");
for(const [headers,body,reason] of [[{Origin:"null","Content-Type":"application/x-www-form-urlencoded"},"confirm=once","origin"],[{Origin:"https://other.example","Content-Type":"application/x-www-form-urlencoded"},"confirm=once","origin"],[{Origin:origin,"Content-Type":"text/plain"},"confirm=once","content_type"],[{Origin:origin,"Content-Type":"application/x-www-form-urlencoded"},"confirm=once&extra=1","body"]]){
 const rejected=await worker.fetch(new Request(origin+path,{method:"POST",headers,body}),env,ctx);assert.equal(rejected.status,403);assert.equal((await rejected.json()).reason,reason)
}
assert.equal(calls.length,0);
let r=await run();assert.equal(r.status,200);assert.equal(r.body.requests_attempted,3);assert.equal(r.body.filter_demonstrated,true);assert.equal(r.body.stop,"validated_batches");assert.equal(calls[1].searchParams.get("card_type_ids").split(",").length,25);assert.equal(calls[2].searchParams.get("card_type_ids").split(",").length,50);assert.ok(!JSON.stringify(r.body).includes(id(0)));assert.ok(!JSON.stringify(r.body).includes("synthetic"));
cache.delete(origin+"/__giftcash_failure_v113_US");cache.delete(origin+"/__giftcash_attempt_v113_US");r=await run();assert.equal(r.body.stop,"experiment_already_claimed");assert.equal(calls.length,3);
cache.clear();calls=[];mode="ignored";r=await run();assert.equal(r.body.stop,"experiment_id_mismatch");assert.equal(r.body.requests_attempted,2);assert.equal(r.body.filter_demonstrated,false);
cache.clear();calls=[];mode="429";r=await run();assert.equal(r.body.stop,"upstream_http_429");assert.equal(calls.length,2);assert.ok((await cache.get(origin+"/__giftcash_failure_v113_US").json()).retryAt>=Date.now()+599000);
cache.clear();calls=[];env.RATE_LIMITER.limit=async()=>({success:false});r=await run();assert.equal(r.body.requests_attempted,0);assert.equal(calls.length,0);
console.log("PASS diagnostic owner guard, safe GET, unchanged dashboard, 3-call budget, exact filter reconciliation, sanitized output, replay suppression, 429 deadline, limiter denial");
