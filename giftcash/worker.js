const MARKETS=["CA","US"], SATURATION=1000, RETRIEVAL_VERSION=3;
function sanitize(raw,country,now=new Date().toISOString()){
 marketPart(raw,country);
 const seen=new Set(),tierSeen=new Set();const finite=n=>typeof n==="number"&&Number.isFinite(n);const pct=n=>finite(n)&&n>=0&&n<=100;
 const rates=raw.rates.map(r=>{
  if(!r||typeof r.card_type_id!=="string"||seen.has(r.card_type_id)||typeof r.name!=="string"||!r.name.trim()||r.country_code!==country||!["CAD","USD"].includes(r.currency)||typeof r.require_physical!=="boolean"||!Array.isArray(r.tiers)||!r.tiers.length||!(r.estimated_payout_days===null||finite(r.estimated_payout_days)&&r.estimated_payout_days>=0))throw Error("schema_invalid_retailer");
  seen.add(r.card_type_id);
  const tiers=r.tiers.map(t=>{
   if(!t||typeof t.tier_id!=="string"||tierSeen.has(t.tier_id)||!finite(t.min_amount)||!finite(t.max_amount)||t.min_amount<=0||t.max_amount<t.min_amount||!pct(t.standard_rate_percent)||!pct(t.rate_percent)||!(t.bulk_rate_percent==null||pct(t.bulk_rate_percent)))throw Error("schema_invalid_tier");
   tierSeen.add(t.tier_id);
   return {tier_id:t.tier_id,min_amount:t.min_amount,max_amount:t.max_amount,standard_rate_percent:t.standard_rate_percent,bulk_rate_percent:t.bulk_rate_percent??null,effective_rate_percent:t.rate_percent,effective_from:typeof t.effective_from==="string"?t.effective_from:null,effective_to:typeof t.effective_to==="string"?t.effective_to:null};
  }).sort((a,b)=>a.min_amount-b.min_amount||a.max_amount-b.max_amount);
  // Declared summary must agree with the actual returned tier set.
  if(!finite(r.min_amount)||!finite(r.max_amount)||!pct(r.best_rate_percent)||
     r.min_amount!==Math.min(...tiers.map(t=>t.min_amount))||
     r.max_amount!==Math.max(...tiers.map(t=>t.max_amount))||
     Math.abs(r.best_rate_percent-Math.max(...tiers.map(t=>t.effective_rate_percent)))>1e-8)throw Error("schema_inconsistent_bounds");
  return {card_type_id:r.card_type_id,retailer_id:typeof r.retailer_id==="string"?r.retailer_id:null,name:r.name,country_code:r.country_code,currency:r.currency,require_physical:r.require_physical,estimated_payout_days:r.estimated_payout_days,tiers,updated_at:typeof r.updated_at==="string"?r.updated_at:null};
 });
 return {schema_version:2,retrieval_version:RETRIEVAL_VERSION,country,fetched_at:now,rates};
}

import { site } from "./site.js";
const safeErrors=new Set(['upstream_throttled','upstream_timeout','upstream_network','upstream_dns','upstream_tls','upstream_connection','upstream_fetch_type_error','upstream_non_json','upstream_invalid_json','upstream_invalid_market','schema_incomplete_markets','schema_invalid_retailer','schema_invalid_tier','schema_empty_market','schema_inconsistent_bounds','upstream_saturated_ca','upstream_saturated_us','schema_cross_market_conflict','upstream_inflight']);
function diagnostic(e){const m=e?.message;return safeErrors.has(m)||/^upstream_(?:http|redirect)_[1-5][0-9]{2}$/.test(m||'')?m:'rates_unavailable'}
function classifyNetwork(e){
 const m=String(e?.message||'').toLowerCase();
 if(m.includes('dns')||m.includes('resolve host')||m.includes('nxdomain'))return 'upstream_dns';
 if(m.includes('tls')||m.includes('certificate')||m.includes('ssl'))return 'upstream_tls';
 if(m.includes('connection refused')||m.includes('connection reset')||m.includes('network connection lost'))return 'upstream_connection';
 if(e?.name==='TypeError')return 'upstream_fetch_type_error';
 return 'upstream_network';
}
async function requestRates(env,country,ids=null){
 if(!MARKETS.includes(country))throw Error("upstream_invalid_market");
 const url="https://api.giftcash.com/gc-api-rates?country="+country+(ids? "&card_type_ids="+encodeURIComponent(ids.join(",")):"");
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{
  let res;
  try{res=await fetch(url,{headers:{Authorization:"Bearer "+env.GIFTCASH_API_KEY,Accept:"application/json"},signal:controller.signal,redirect:"manual"})}
  catch(e){throw Error(controller.signal.aborted||e?.name==="AbortError"||e?.name==="TimeoutError"?"upstream_timeout":classifyNetwork(e))}
  if([301,302,303,307,308].includes(res.status))throw Error("upstream_redirect_"+res.status);
  if(!res.ok){const e=Error("upstream_http_"+res.status);if(res.status===429)e.retryAt=retryDeadline(res.headers.get("Retry-After"),Date.now());throw e}
  if(!res.headers.get("Content-Type")?.toLowerCase().includes("application/json"))throw Error("upstream_non_json");
  try{const raw=await res.json();if(controller.signal.aborted)throw Error("upstream_timeout");return raw}
  catch(e){throw Error(controller.signal.aborted||e?.name==="AbortError"||e?.name==="TimeoutError"?"upstream_timeout":"upstream_invalid_json")}
 }finally{clearTimeout(timer)}
}
function marketPart(raw,country){
 if(!raw||!Array.isArray(raw.countries)||raw.countries.length!==1||raw.countries[0]!==country||!Array.isArray(raw.rates)||!raw.rates.length||!raw.rates.every(r=>r&&r.country_code===country&&Array.isArray(r.tiers)&&r.tiers.length))throw Error("upstream_invalid_market");
 const n=raw.rates.reduce((sum,r)=>sum+r.tiers.length,0);
 // Observed 1000-row ceiling, NOT a documented limit or proof below it.
 // No speculative partitioning: a truncated market cannot enumerate omitted IDs.
 if(n>=SATURATION)throw Error("upstream_saturated_"+country.toLowerCase());
 return raw.rates;
}
function acceptedCache(s,country){
 if(s?.schema_version!==2||s.retrieval_version!==RETRIEVAL_VERSION||s.country!==country||!Array.isArray(s.rates)||!s.rates.length)return false;
 const age=Date.now()-Date.parse(s.fetched_at);if(!Number.isFinite(age)||age<0||age>=RETENTION*1000)return false;
 try{sanitize({countries:[country],rates:s.rates.map(r=>({...r,min_amount:Math.min(...r.tiers.map(t=>t.min_amount)),max_amount:Math.max(...r.tiers.map(t=>t.max_amount)),best_rate_percent:Math.max(...r.tiers.map(t=>t.effective_rate_percent)),tiers:r.tiers.map(t=>({...t,rate_percent:t.effective_rate_percent}))}))},country,s.fetched_at);return true}catch{return false}
}
function outcome(snapshot,error=null){return snapshot?{status:error?"stale":"available",coverage:"guarded_unverified",fetched_at:snapshot.fetched_at,error,rates:snapshot.rates}:{status:"unavailable",coverage:error?.startsWith("upstream_saturated_")?"suspected_incomplete":"unverified",fetched_at:null,error:error||"rates_unavailable",rates:[]}}
// Internal cache keys are not routable. Local, evictable, non-atomic advisory suppression.
const FAILURE_TTL=86400, INFLIGHT_TTL=15, BACKOFF=[60,120,300];
function retryDeadline(value,now){
 if(typeof value!=="string")return 0;
 const v=value.trim();let deadline=0;
 if(/^\d+$/.test(v))deadline=now+Number(v)*1000;
 else if(/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), /.test(v))deadline=Date.parse(v);
 return Number.isSafeInteger(deadline)&&deadline>now&&deadline<=8640000000000000?deadline:0;
}
const marketKeys=(origin,c)=>({snapshot:new Request(origin+"/__giftcash_snapshot_v3_"+c),failure:new Request(origin+"/__giftcash_failure_v113_"+c),marker:new Request(origin+"/__giftcash_attempt_v113_"+c)});
async function readCache(key){try{const hit=await caches.default.match(key);return hit?await hit.json():null}catch{return null}}
async function writeCache(key,value,ttl){try{await caches.default.put(key,new Response(JSON.stringify(value),{headers:{"Content-Type":"application/json","Cache-Control":"public, max-age="+ttl}}));return true}catch{return false}}
async function clearCache(key){try{await caches.default.delete(key)}catch{}}
function failureState(x,c,now){
 return x?.version===1&&x.country===c&&Number.isInteger(x.count)&&x.count>=1&&x.count<=3&&diagnostic({message:x.error})===x.error&&x.error!=="upstream_inflight"&&Number.isSafeInteger(x.retryAt)&&Number.isSafeInteger(x.at)&&x.at<=now&&x.retryAt>=x.at&&now-x.at<Math.max(FAILURE_TTL*1000,x.retryAt-x.at)?x:null;
}
async function rememberFailure(keys,previous,c,error,providerDeadline=0){
 const now=Date.now(),count=Math.min(3,(previous?.count||0)+1);
 const structural=error.startsWith("schema_")||error.startsWith("upstream_saturated_")||error==="upstream_invalid_market";
 const retryAt=Math.max(now+(structural?300:BACKOFF[count-1])*1000,providerDeadline||0);
 const state={version:1,country:c,count,error,at:now,retryAt};
 await writeCache(keys.failure,state,Math.max(FAILURE_TTL,Math.ceil((retryAt-now)/1000)));
}
async function prepareMarket(env,origin,country){
 const keys=marketKeys(origin,country),cached=await readCache(keys.snapshot);
 const old=acceptedCache(cached,country)?cached:null;
 if(old&&Date.now()-Date.parse(old.fetched_at)<FRESH)return {keys,old,next:null,state:outcome(old),failure:null};
 const failure=failureState(await readCache(keys.failure),country,Date.now());
 if(failure&&Date.now()<failure.retryAt)return {keys,old,next:null,state:outcome(old&&acceptedCache(old,country)?old:null,failure.error),failure};
 const marker=await readCache(keys.marker);
 if(marker?.version===1&&marker.country===country&&Number.isSafeInteger(marker.until)&&marker.until>Date.now()&&marker.until<=Date.now()+INFLIGHT_TTL*1000)return {keys,old,next:null,state:outcome(old&&acceptedCache(old,country)?old:null,"upstream_inflight"),failure};
 // A race may still permit two callers; each reserves its own existing allowance.
 await writeCache(keys.marker,{version:1,country,until:Date.now()+INFLIGHT_TTL*1000},INFLIGHT_TTL);
 try{
  if(!(await env.RATE_LIMITER.limit({key:"upstream"})).success)throw Error("upstream_throttled");
  const next=sanitize(await requestRates(env,country),country);
  return {keys,old,next,state:outcome(next),failure};
 }catch(e){
  const error=diagnostic(e);await rememberFailure(keys,failure,country,error,error==="upstream_http_429"?e.retryAt:0);
  return {keys,old,next:null,state:outcome(old&&acceptedCache(old,country)?old:null,error),failure};
 }
}
function collisions(a,b){const cards=new Set(a.rates.map(r=>r.card_type_id)),tiers=new Set(a.rates.flatMap(r=>r.tiers.map(t=>t.tier_id)));return b.rates.some(r=>cards.has(r.card_type_id)||r.tiers.some(t=>tiers.has(t.tier_id)))}
async function loadRates(env,origin){
 const parts=await Promise.all(MARKETS.map(c=>prepareMarket(env,origin,c)));
 // Cross-market identity conflicts are ambiguous: do not cache either candidate.
 if(collisions(parts[0].state,parts[1].state)){
  for(let i=0;i<parts.length;i++){const p=parts[i];p.next=null;p.state=outcome(p.old&&acceptedCache(p.old,MARKETS[i])?p.old:null,"schema_cross_market_conflict");await rememberFailure(p.keys,p.failure,MARKETS[i],"schema_cross_market_conflict")}
  if(collisions(parts[0].state,parts[1].state))for(const p of parts)p.state=outcome(null,"schema_cross_market_conflict");
 }
 await Promise.all(parts.map(async p=>{if(p.next){await writeCache(p.keys.snapshot,p.next,RETENTION);await clearCache(p.keys.failure)}}));
 return {schema_version:2,retrieval_version:RETRIEVAL_VERSION,markets:Object.fromEntries(MARKETS.map((c,i)=>[c,parts[i].state]))};
}
const FRESH=300000, RETENTION=86400;
const BASE={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
function json(data,status,headers={}){return new Response(JSON.stringify(data),{status,headers:{...BASE,"Content-Type":"application/json; charset=utf-8",...headers}})}
async function owner(req,env,ctx){
 if(new URL(req.url).origin!==env.PRIVATE_ORIGIN||!env.OWNER_EMAIL||!ctx?.access)return false;
 try{const identity=await ctx.access.getIdentity();return typeof identity?.email==="string"&&identity.email.toLowerCase()===env.OWNER_EMAIL.toLowerCase()}catch{return false}
}

 // Temporary, owner-assisted experiment. Never cache rates or identifiers from it.
const EXPERIMENT_PATH="/diagnostic-v114-once";
const EXPERIMENT_UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function experimentInspect(raw,country,requested=null){
 if(!raw||!Array.isArray(raw.countries)||raw.countries.length!==1||raw.countries[0]!==country||!Array.isArray(raw.rates)||!raw.rates.length)throw Error("upstream_invalid_market");
 const ids=new Set(),seenTiers=new Set();let count=0;
 for(const r of raw.rates){
  if(!r||r.country_code!==country||!EXPERIMENT_UUID.test(r.card_type_id||"")||ids.has(r.card_type_id)||!Array.isArray(r.tiers)||!r.tiers.length)throw Error("schema_invalid_retailer");
  ids.add(r.card_type_id);
  for(const t of r.tiers){if(!t||!EXPERIMENT_UUID.test(t.tier_id||"")||seenTiers.has(t.tier_id))throw Error("schema_invalid_tier");seenTiers.add(t.tier_id);count++}
 }
 if(requested){const wanted=new Set(requested);if([...ids].some(id=>!wanted.has(id))||ids.size!==wanted.size)throw Error("experiment_id_mismatch")}
 if(count<SATURATION)sanitize(raw,country);
 return {ids:[...ids].sort(),count,saturated:count>=SATURATION};
}
async function exactExperimentConfirmation(req){
 const expected=new TextEncoder().encode("confirm=once");
 if(!req.body)return false;
 const reader=req.body.getReader();let pos=0;
 try{for(;;){const {done,value}=await reader.read();if(done)return pos===expected.length;
  for(const byte of value){if(pos>=expected.length||byte!==expected[pos++]){await reader.cancel();return false}}
 }}catch{return false}finally{reader.releaseLock()}
}
async function experiment(req,env,origin){
 if(new URL(req.url).search)return json({error:"not_found"},404);
 if(req.method==="GET")return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><title>GiftCash one-time US experiment</title><h1>GiftCash one-time US experiment</h1><p>Submit once only. Do not refresh or resubmit. At most three read-only API calls. Close other dashboard tabs. Save the JSON result and return it to the release operator for immediate rollback.</p><form method="post" action="/diagnostic-v114-once"><button name="confirm" value="once">Run experiment once</button></form></html>',{headers:{...BASE,"Content-Type":"text/html; charset=utf-8","Referrer-Policy":"same-origin","Content-Security-Policy":BASE["Content-Security-Policy"].replace("form-action 'none'","form-action 'self'")}});
 if(req.method!=="POST")return json({error:"method_not_allowed"},405,{Allow:"GET, POST"});
 // Browser forms may omit Content-Length; require exact origin, type and bounded body.
 if(req.headers.get("Origin")!==origin)return json({error:"experiment_invalid_confirmation",reason:"origin"},403);
 if(req.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase()!=="application/x-www-form-urlencoded")return json({error:"experiment_invalid_confirmation",reason:"content_type"},403);
 if(!await exactExperimentConfirmation(req))return json({error:"experiment_invalid_confirmation",reason:"body"},403);
 if(env.PRIVATE_RATES_ENABLED!=="true"||!env.GIFTCASH_API_KEY||!env.RATE_LIMITER)return json({error:"service_not_enabled"},503);
 const country="US",keys=marketKeys(origin,country),marker=new Request(origin+"/__giftcash_v114_once"),events=[];
 let calls=0,filterDemonstrated=false,stop="budget_exhausted",failure=null;
 const result=(status=200)=>json({diagnostic_version:1,experiment:"v114-us-filter",market:country,requests_attempted:calls,filter_demonstrated:filterDemonstrated,stop,events},status);
 try{
  failure=failureState(await readCache(keys.failure),country,Date.now());
  if(failure&&Date.now()<failure.retryAt){stop="cooldown_active";return result(409)}
  const running=await readCache(keys.marker);
  if(running?.until>Date.now()){stop="market_inflight";return result(409)}
  if(await caches.default.match(marker)){stop="experiment_already_claimed";return result(409)}
  const claim=crypto.randomUUID();
  if(!await writeCache(marker,{claim},RETENTION)||(await readCache(marker))?.claim!==claim){stop="experiment_claim_failed";return result(503)}
 }catch{stop="experiment_claim_failed";return result(503)}
 const read=async(ids=null)=>{
  const start=Date.now(),event={type:ids?"filtered":"country",requested_count:ids?.length||0};
  try{
   if(calls>=3)throw Error("experiment_budget");
   if(!(await env.RATE_LIMITER.limit({key:"upstream"})).success)throw Error("upstream_throttled");
   if(!await writeCache(keys.marker,{version:1,country,until:Date.now()+INFLIGHT_TTL*1000},INFLIGHT_TTL))throw Error("experiment_claim_failed");
   calls++;
   const info=experimentInspect(await requestRates(env,country,ids),country,ids);
   Object.assign(event,{returned_count:info.ids.length,tier_count:info.count,missing_count:0,code:info.saturated?"saturated":"accepted"});
   return info;
  }catch(e){
   event.code=["experiment_id_mismatch","experiment_budget","experiment_claim_failed"].includes(e?.message)?e.message:diagnostic(e);
   stop=event.code;
   if(calls>0){await rememberFailure(keys,failure,country,diagnostic(e),e?.retryAt||0)}
   throw e;
  }finally{event.duration_ms=Math.max(0,Date.now()-start);events.push(event)}
 };
 try{
  const all=await read();
  if(!all.saturated){stop="country_not_saturated";return result()}
  const first=all.ids.slice(0,25);
  const a=await read(first);
  if(!a.saturated){filterDemonstrated=true;const next=all.ids.slice(first.length,first.length+50);if(next.length){const b=await read(next);stop=b.saturated?"larger_batch_saturated":"validated_batches"}else stop="known_ids_exhausted"}
  else if(first.length>12){const b=await read(first.slice(0,12));filterDemonstrated=!b.saturated;stop=b.saturated?"smaller_batch_saturated":"smaller_batch_validated"}
  else stop="minimum_batch_saturated";
  await rememberFailure(keys,failure,country,"upstream_saturated_us");
  return result();
 }catch{return result(503)}
}

export default {async fetch(req,env,ctx){
 const u=new URL(req.url);
 // No user-supplied identity headers, no CORS, no public rate mode.
 if(!await owner(req,env,ctx))return json({error:"access_required"},403);
 if(u.pathname===EXPERIMENT_PATH)return experiment(req,env,u.origin);
 if(req.method!=="GET")return json({error:"method_not_allowed"},405,{Allow:"GET"});
 if(Object.hasOwn(site,u.pathname))return new Response(site[u.pathname].body,{headers:{...BASE,"Content-Type":site[u.pathname].type}});
 if(u.pathname!=="/rates"||u.search)return json({error:"not_found"},404);
 if(env.PRIVATE_RATES_ENABLED!=="true"||!env.GIFTCASH_API_KEY||!env.RATE_LIMITER)return json({error:"service_not_enabled"},503);
 const ip=req.headers.get("CF-Connecting-IP")||"unknown";
 if(!(await env.RATE_LIMITER.limit({key:"client:"+ip})).success)return json({error:"rate_limited"},429,{"Retry-After":"60"});
 try{
  // Never share request-owned I/O promises between invocations.
  const snapshot=await loadRates(env,u.origin);
  const available=MARKETS.some(c=>snapshot.markets[c].status!=="unavailable");
  return available?json(snapshot,200):json({...snapshot,error:"rates_unavailable"},503,{"Retry-After":"60"});
 }catch(e){return json({error:diagnostic(e)},503,{"Retry-After":"60"})}
}};
