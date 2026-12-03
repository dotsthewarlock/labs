function sanitize(raw,now=new Date().toISOString()){
 if(!raw||!Array.isArray(raw.rates)||!Array.isArray(raw.countries)||!["CA","US"].every(c=>raw.countries.includes(c)))throw Error("schema_incomplete_markets");
 const seen=new Set(),tierSeen=new Set();const finite=n=>typeof n==="number"&&Number.isFinite(n);const pct=n=>finite(n)&&n>=0&&n<=100;
 const rates=raw.rates.map(r=>{
  if(!r||typeof r.card_type_id!=="string"||seen.has(r.card_type_id)||typeof r.name!=="string"||!r.name.trim()||!["CA","US"].includes(r.country_code)||!["CAD","USD"].includes(r.currency)||typeof r.require_physical!=="boolean"||!Array.isArray(r.tiers)||!r.tiers.length||!(r.estimated_payout_days===null||finite(r.estimated_payout_days)&&r.estimated_payout_days>=0))throw Error("schema_invalid_retailer");
  seen.add(r.card_type_id);
  const tiers=r.tiers.map(t=>{
   if(!t||typeof t.tier_id!=="string"||tierSeen.has(t.tier_id)||!finite(t.min_amount)||!finite(t.max_amount)||t.min_amount<=0||t.max_amount<t.min_amount||!pct(t.standard_rate_percent)||!pct(t.rate_percent)||!(t.bulk_rate_percent==null||pct(t.bulk_rate_percent)))throw Error("schema_invalid_tier");
   tierSeen.add(t.tier_id);
   return {tier_id:t.tier_id,min_amount:t.min_amount,max_amount:t.max_amount,standard_rate_percent:t.standard_rate_percent,bulk_rate_percent:t.bulk_rate_percent??null,effective_rate_percent:t.rate_percent,effective_from:typeof t.effective_from==="string"?t.effective_from:null,effective_to:typeof t.effective_to==="string"?t.effective_to:null};
  }).sort((a,b)=>a.min_amount-b.min_amount||a.max_amount-b.max_amount);
  return {card_type_id:r.card_type_id,retailer_id:typeof r.retailer_id==="string"?r.retailer_id:null,name:r.name,country_code:r.country_code,currency:r.currency,require_physical:r.require_physical,estimated_payout_days:r.estimated_payout_days,tiers,updated_at:typeof r.updated_at==="string"?r.updated_at:null};
 });
 if(!["CA","US"].every(c=>rates.some(r=>r.country_code===c)))throw Error("schema_empty_market");
 return {schema_version:1,fetched_at:now,countries:["CA","US"],rates};
}

import { site } from "./site.js";
let inflight;
const safeErrors=new Set(['upstream_throttled','upstream_timeout','upstream_network','upstream_dns','upstream_tls','upstream_connection','upstream_fetch_type_error','upstream_non_json','upstream_invalid_json','upstream_invalid_market','schema_incomplete_markets','schema_invalid_retailer','schema_invalid_tier','schema_empty_market']);
function diagnostic(e){const m=e?.message;return safeErrors.has(m)||/^upstream_(?:http|redirect)_[1-5][0-9]{2}$/.test(m||'')?m:'rates_unavailable'}
function classifyNetwork(e){
 const m=String(e?.message||'').toLowerCase();
 if(m.includes('dns')||m.includes('resolve host')||m.includes('nxdomain'))return 'upstream_dns';
 if(m.includes('tls')||m.includes('certificate')||m.includes('ssl'))return 'upstream_tls';
 if(m.includes('connection refused')||m.includes('connection reset')||m.includes('network connection lost'))return 'upstream_connection';
 if(e?.name==='TypeError')return 'upstream_fetch_type_error';
 return 'upstream_network';
}
async function requestRates(env,country){
 const url='https://api.giftcash.com/gc-api-rates'+(country?'?country='+country:'');let res;const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),10000);
 try{res=await fetch(url,{headers:{Authorization:'Bearer '+env.GIFTCASH_API_KEY,Accept:'application/json'},signal:controller.signal,redirect:'manual'})}catch(e){throw Error(e?.name==='TimeoutError'||e?.name==='AbortError'?'upstream_timeout':classifyNetwork(e))}finally{clearTimeout(timer)}
 if([301,302,303,307,308].includes(res.status))throw Error('upstream_redirect_'+res.status);
 if(!res.ok)throw Error('upstream_http_'+res.status);
 if(!res.headers.get('Content-Type')?.toLowerCase().includes('application/json'))throw Error('upstream_non_json');
 try{return await res.json()}catch{throw Error('upstream_invalid_json')}
}
async function loadRates(env){
 let raw=await requestRates(env);
 if(Array.isArray(raw?.countries)&&Array.isArray(raw?.rates)&&!['CA','US'].every(c=>raw.countries.includes(c)&&raw.rates.some(r=>r.country_code===c))){
  const parts=await Promise.all(['CA','US'].map(c=>requestRates(env,c)));
  if(!parts.every((p,i)=>Array.isArray(p?.rates)&&p.rates.length&&p.rates.every(r=>r.country_code===['CA','US'][i])))throw Error('upstream_invalid_market');
  raw={countries:['CA','US'],rates:parts.flatMap(p=>p.rates)};
 }
 return sanitize(raw);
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
 const cache=caches.default,key=new Request(u.origin+"/__giftcash_snapshot_v1");
 let old=null;try{const hit=await cache.match(key);if(hit)old=await hit.json()}catch{}
 if(old&&Date.now()-Date.parse(old.fetched_at)<FRESH)return json(old,200);
 try{
  if(!inflight)inflight=(async()=>{
   if(!(await env.RATE_LIMITER.limit({key:"upstream"})).success)throw Error("upstream_throttled");
   const s=await loadRates(env);
   try{await cache.put(key,new Response(JSON.stringify(s),{headers:{"Content-Type":"application/json","Cache-Control":"public, max-age="+RETENTION}}))}catch{}
   return s;
  })().finally(()=>{inflight=undefined});
  return json(await inflight,200);
 }catch(e){const reason=diagnostic(e);return old?json(old,200,{"X-Rates-Stale":"1","X-Rates-Error":reason}):json({error:reason},503,{"Retry-After":"60"})}
}};
