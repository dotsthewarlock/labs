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
const safeErrors=new Set(['upstream_throttled','upstream_timeout','upstream_network','upstream_dns','upstream_tls','upstream_connection','upstream_fetch_type_error','upstream_non_json','upstream_invalid_json','upstream_invalid_market','schema_incomplete_markets','schema_invalid_retailer','schema_invalid_tier','schema_empty_market','schema_inconsistent_bounds','upstream_saturated_ca','upstream_saturated_us','schema_cross_market_conflict','upstream_inflight','schema_recovery_ids','schema_recovery_limit','schema_recovery_collision','upstream_budget']);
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
 const url="https://api.giftcash.com/gc-api-rates?country="+country+(ids?"&card_type_ids="+encodeURIComponent(ids.join(",")):"");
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
const marketKeys=(origin,c)=>({snapshot:new Request(origin+"/__giftcash_snapshot_v4_"+c),legacy:new Request(origin+"/__giftcash_snapshot_v3_"+c),recovery:new Request(origin+"/__giftcash_recovery_v4_"+c),failure:new Request(origin+"/__giftcash_failure_v113_"+c),marker:new Request(origin+"/__giftcash_attempt_v113_"+c)});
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

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IDS=1000,MAX_TIERS=10000,BATCH_SIZES=[12,25,50];
function discover(raw,country){
 if(!raw||!Array.isArray(raw.countries)||raw.countries.length!==1||raw.countries[0]!==country||!Array.isArray(raw.rates)||!raw.rates.length||raw.rates.length>MAX_IDS)throw Error("upstream_invalid_market");
 const ids=new Set(),tiers=new Set();
 for(const r of raw.rates){
  if(!r||r.country_code!==country||!UUID.test(r.card_type_id||"")||ids.has(r.card_type_id)||!Array.isArray(r.tiers)||!r.tiers.length)throw Error("schema_recovery_ids");
  ids.add(r.card_type_id);
  for(const t of r.tiers){if(!t||!UUID.test(t.tier_id||"")||tiers.has(t.tier_id))throw Error("schema_recovery_ids");tiers.add(t.tier_id)}
 }
 return {ids:[...ids].sort(),count:tiers.size};
}
function asRaw(r){return {...r,min_amount:Math.min(...r.tiers.map(t=>t.min_amount)),max_amount:Math.max(...r.tiers.map(t=>t.max_amount)),best_rate_percent:Math.max(...r.tiers.map(t=>t.effective_rate_percent)),tiers:r.tiers.map(t=>({...t,rate_percent:t.effective_rate_percent}))}}
function recoveryState(x,c,now){
 if(x?.version!==1||x.country!==c||!BATCH_SIZES.includes(x.batchSize)||!Array.isArray(x.ids)||!x.ids.length||x.ids.length>MAX_IDS||!x.ids.every(id=>UUID.test(id))||new Set(x.ids).size!==x.ids.length||!Number.isFinite(x.discoveredAt)||x.discoveredAt>now||now-x.discoveredAt>=RETENTION*1000||!Array.isArray(x.entries)||x.entries.length>x.ids.length)return null;
 const known=new Set(x.ids),cards=new Set(),tiers=new Set(),entries=[];
 try{for(const r of x.entries){
  if(!known.has(r?.card_type_id)||cards.has(r.card_type_id))return null;
  const t=Date.parse(r.fetched_at);if(!Number.isFinite(t)||t>now||t<x.discoveredAt)return null;
  if(now-t>=RETENTION*1000)continue;
  const clean=sanitize({countries:[c],rates:[asRaw(r)]},c,r.fetched_at).rates[0];
  cards.add(clean.card_type_id);
  for(const tier of clean.tiers){if(tiers.has(tier.tier_id)||!UUID.test(tier.tier_id)||tiers.size>=MAX_TIERS)return null;tiers.add(tier.tier_id)}
  entries.push({...clean,fetched_at:r.fetched_at});
 }}catch{return null}
 return {...x,entries};
}
function partial(r,error=null){
 if(!r?.entries.length)return outcome(null,error||"upstream_saturated_"+(r?.country||"US").toLowerCase());
 const fetched_at=r.entries.reduce((t,e)=>e.fetched_at<t?e.fetched_at:t,r.entries[0].fetched_at);
 const stale=error||Date.now()-Date.parse(fetched_at)>=FRESH;
 return {status:stale?"stale":"available",coverage:"partial_known_ids",fetched_at,error:stale?error||"snapshot_stale":null,rates:r.entries,known_count:r.ids.length,validated_count:r.entries.length};
}
function viewMarket(p){
 if(p.next)return outcome(p.next);
 if(p.old&&acceptedCache(p.old,p.country))return outcome(p.old,p.error||(Date.now()-Date.parse(p.old.fetched_at)>=FRESH?"snapshot_stale":null));
 if(p.recovery?.entries.length)return partial(p.recovery,p.error);
 return outcome(null,p.error||(p.recovery?"upstream_saturated_"+p.country.toLowerCase():"rates_unavailable"));
}
function nextIds(r,now){
 const have=new Map(r.entries.map(e=>[e.card_type_id,Date.parse(e.fetched_at)]));
 return r.ids.filter(id=>!have.has(id)||now-have.get(id)>=FRESH).sort((a,b)=>(have.get(a)??-1)-(have.get(b)??-1)||a.localeCompare(b)).slice(0,r.batchSize);
}
async function prepareMarket(env,origin,country){
 const keys=marketKeys(origin,country),current=await readCache(keys.snapshot),legacy=acceptedCache(current,country)?null:await readCache(keys.legacy);
 const old=acceptedCache(current,country)?current:acceptedCache(legacy,country)?legacy:null;
 const recovery=recoveryState(await readCache(keys.recovery),country,Date.now());
 const p={country,keys,old,next:null,recovery,previousRecovery:recovery,dirty:false,error:null,blocked:false,attempted:false,events:[]};
 if(old&&Date.now()-Date.parse(old.fetched_at)<FRESH){p.blocked=true;return p}
 p.failure=failureState(await readCache(keys.failure),country,Date.now());
 if(p.failure&&Date.now()<p.failure.retryAt){p.error=p.failure.error;p.blocked=true;return p}
 const marker=await readCache(keys.marker);
 if(marker?.version===1&&marker.country===country&&Number.isSafeInteger(marker.until)&&marker.until>Date.now()&&marker.until<=Date.now()+INFLIGHT_TTL*1000){p.error="upstream_inflight";p.blocked=true}
 return p;
}
async function stepMarket(env,p,budget){
 if(p.blocked||budget.stop||budget.left<=0)return false;
 if(!p.attempted){const now=Date.now(),f=failureState(await readCache(p.keys.failure),p.country,now),m=await readCache(p.keys.marker);if(f&&now<f.retryAt){p.error=f.error;p.blocked=true;if(f.error==="upstream_http_429")budget.stop=true;return false}if(m?.version===1&&m.country===p.country&&Number.isSafeInteger(m.until)&&m.until>now&&m.until<=now+INFLIGHT_TTL*1000){p.recovery=recoveryState(await readCache(p.keys.recovery),p.country,now)||p.recovery;p.error="upstream_inflight";p.blocked=true;return false}}
 const ids=p.recovery?nextIds(p.recovery,Date.now()):null;
 if(ids&&!ids.length){p.blocked=true;return false}
 const {country,keys}=p,start=Date.now(),event={market:country,type:ids?"filtered":"country",requested_count:ids?.length||0,returned_count:0,tier_count:0,missing_count:0,next_batch_size:p.recovery?.batchSize||25,code:"rates_unavailable",duration_ms:0};
 p.attempted=true;
 try{
  await writeCache(keys.marker,{version:1,country,until:Date.now()+INFLIGHT_TTL*1000},INFLIGHT_TTL);
  if(!(await env.RATE_LIMITER.limit({key:"upstream"})).success)throw Error("upstream_throttled");
  budget.left--;
  const raw=await requestRates(env,country,ids);
  const total=Array.isArray(raw?.rates)?raw.rates.reduce((n,r)=>n+(Array.isArray(r?.tiers)?r.tiers.length:0),0):0;
  event.returned_count=Array.isArray(raw?.rates)?Math.min(MAX_IDS,raw.rates.length):0;event.tier_count=Math.min(MAX_TIERS,total);
  if(!ids&&total>=SATURATION){
   const found=discover(raw,country);
   p.recovery={version:1,country,ids:found.ids,discoveredAt:Date.now(),batchSize:25,entries:[]};p.dirty=true;
   event.code="saturated";p.error=null;
   return true;
  }
  if(ids){
   const found=discover(raw,country),requested=new Set(ids),returned=new Set(found.ids);
   event.missing_count=ids.filter(id=>!returned.has(id)).length;
   if(event.missing_count||found.ids.some(id=>!requested.has(id)))throw Error("schema_recovery_ids");
   if(found.count>=SATURATION){
    const i=BATCH_SIZES.indexOf(p.recovery.batchSize);
    if(i===0)throw Error("upstream_saturated_"+country.toLowerCase());
    p.recovery={...p.recovery,batchSize:BATCH_SIZES[i-1]};p.dirty=true;event.code="saturated";event.next_batch_size=p.recovery.batchSize;return true;
   }
   const snapshot=sanitize(raw,country),candidate={...p.recovery,batchSize:50,entries:[...p.recovery.entries.filter(r=>!requested.has(r.card_type_id)),...snapshot.rates.map(r=>({...r,fetched_at:snapshot.fetched_at}))]};
   // Expand from 25 to the demonstrated 50; a reduction stays conservative.
   if(p.recovery.batchSize===12)candidate.batchSize=12;
   if(p.recovery.batchSize===25&&p.recovery.entries.length)candidate.batchSize=25;
   const checked=recoveryState(candidate,country,Date.now());if(!checked||checked.entries.length!==candidate.entries.length)throw Error("schema_recovery_collision");
   p.recovery=checked;p.dirty=true;event.next_batch_size=checked.batchSize;
  }else{
   p.next=sanitize(raw,country);p.recovery=null;p.dirty=true;p.blocked=true;
  }
  p.error=null;event.code="accepted";
  return true;
 }catch(e){
  p.error=diagnostic(e);p.blocked=true;event.code=p.error;
  if(["upstream_http_429","upstream_http_401","upstream_http_403","upstream_throttled"].includes(p.error))budget.stop=true;
  await rememberFailure(keys,p.failure,country,p.error,e?.retryAt||0);
  return false;
 }finally{event.duration_ms=Math.min(60000,Math.max(0,Date.now()-start));p.events.push(event)}
}
function collisions(a,b){const cards=new Set(a.rates.map(r=>r.card_type_id)),tiers=new Set(a.rates.flatMap(r=>r.tiers.map(t=>t.tier_id)));return b.rates.some(r=>cards.has(r.card_type_id)||r.tiers.some(t=>tiers.has(t.tier_id)))}
function allCandidateRates(p){return {rates:[...(p.next?.rates||p.old?.rates||[]),...(p.recovery?.entries||[])]}}
async function loadRates(env,origin){
 const parts=await Promise.all(MARKETS.map(c=>prepareMarket(env,origin,c))),budget={left:3,stop:false};
 if(parts.some(p=>p.failure?.error==="upstream_http_429"&&Date.now()<p.failure.retryAt))budget.stop=true;
 // First give each market one opportunity, then spend the remaining shared budget.
 for(const p of parts)await stepMarket(env,p,budget);
 while(budget.left>0&&!budget.stop){const before=budget.left;for(const p of parts)if(budget.left>0)await stepMarket(env,p,budget);if(before===budget.left)break}
 if(collisions(allCandidateRates(parts[0]),allCandidateRates(parts[1]))){
  for(const p of parts){p.next=null;p.recovery=p.previousRecovery;p.dirty=false;p.error="schema_cross_market_conflict";await rememberFailure(p.keys,p.failure,p.country,p.error)}
  if(collisions(viewMarket(parts[0]),viewMarket(parts[1])))for(const p of parts){p.old=null;p.recovery=null}
 }
 await Promise.all(parts.map(async p=>{
  if(p.next){await writeCache(p.keys.snapshot,p.next,RETENTION);await clearCache(p.keys.recovery)}
  else if(p.dirty&&p.recovery)await writeCache(p.keys.recovery,p.recovery,Math.max(1,Math.ceil((p.recovery.discoveredAt+RETENTION*1000-Date.now())/1000)));
  if(p.attempted&&!p.error)await clearCache(p.keys.failure);
 }));
 return {schema_version:2,retrieval_version:4,markets:Object.fromEntries(parts.map(p=>[p.country,viewMarket(p)])),retrieval_diagnostics:parts.flatMap(p=>p.events).slice(0,3)};
}
const FRESH=300000, RETENTION=86400;
const BASE={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
function json(data,status,headers={}){return new Response(JSON.stringify(data),{status,headers:{...BASE,"Content-Type":"application/json; charset=utf-8",...headers}})}
async function owner(req,env,ctx){
 if(new URL(req.url).origin!==env.PRIVATE_ORIGIN||!env.OWNER_EMAIL||!ctx?.access)return false;
 try{const identity=await ctx.access.getIdentity();return typeof identity?.email==="string"&&identity.email.toLowerCase()===env.OWNER_EMAIL.toLowerCase()}catch{return false}
}
export default {async fetch(req,env,ctx){
 const u=new URL(req.url);
 // No user-supplied identity headers, no CORS, no public rate mode.
 if(!await owner(req,env,ctx))return json({error:"access_required"},403);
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
