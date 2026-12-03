// Dependency-free targeted synthetic regression. Run from repository root with Node 22.
import {readFileSync} from 'node:fs';
async function run(worker,app){
const checks=[];function ok(name,v){if(!v)throw Error("FAIL "+name);checks.push(name)}
let calls=[],limitCalls=[],budget=10,cache=new Map(),mode="ok",timerActive=0,clock=Date.now(),bodyTimeout=false;
const oldDate=Date;
class MockDate extends Date {constructor(...a){super(...(a.length?a:[clock]))}static now(){return clock}}
class Headers{constructor(h={}){this.h=Object.fromEntries(Object.entries(h).map(([k,v])=>[k.toLowerCase(),v]))}get(k){return this.h[k.toLowerCase()]??null}}
class Req{constructor(url,opts={}){this.url=url;this.method=opts.method||"GET";this.headers=new Headers(opts.headers)}}
class Res{constructor(body,opts={}){this.body=body;this.status=opts.status||200;this.ok=this.status>=200&&this.status<300;this.headers=new Headers(opts.headers)}async json(){return JSON.parse(this.body)}}
class MockURL{constructor(s){const m=s.match(/^(https:\/\/[^/]+)([^?]*)(.*)$/);this.origin=m[1];this.pathname=m[2]||"/";this.search=m[3]}}
class AC{constructor(){this.signal={aborted:false};this.abort=()=>{this.signal.aborted=true}}}
let timeoutFn;const setTimer=(fn,ms)=>{timerActive++;timeoutFn=fn;return 1},clearTimer=()=>{timerActive--};
const tier=(id,min,max,s=70,b=71)=>({tier_id:id,min_amount:min,max_amount:max,standard_rate_percent:s,bulk_rate_percent:b,rate_percent:b??s,effective_from:"2026-11-01",effective_to:null});
const card=(country,id="1",tiers=[tier(country+id+"a",5,25),tier(country+id+"b",25,500,80,81)])=>({card_type_id:country+id,retailer_id:null,name:"Synthetic "+country+id,country_code:country,currency:country==="CA"?"CAD":"USD",require_physical:false,estimated_payout_days:null,tiers,min_amount:Math.min(...tiers.map(t=>t.min_amount)),max_amount:Math.max(...tiers.map(t=>t.max_amount)),best_rate_percent:Math.max(...tiers.map(t=>t.rate_percent))});
const part=c=>({countries:[c],rates:[card(c)]});
const fetch=async(url,options)=>{calls.push({url,redirect:options.redirect});const c=url.slice(-2);let d=part(c);
 if(mode==="failure"&&c==="US")return new Res("{}",{status:503});
 if(mode==="redirect"&&c==="CA")return new Res("",{status:302});
 if(mode==="wrong"&&c==="CA")d=part("US");
 if(mode==="empty"&&c==="CA")d.rates=[];
 if(mode==="missing"&&c==="CA")d.countries=["CA","US"];
 if(mode==="saturation"&&c==="US")d.rates=[card(c,"1",Array.from({length:1000},(_,i)=>tier("x"+i,5,100)))];
 if(mode==="bounds"&&c==="CA")d.rates[0].max_amount=900;
 if(mode==="best"&&c==="CA")d.rates[0].best_rate_percent=99;
 if(mode==="duplicate"&&c==="US")d.rates[0].tiers[0].tier_id="CA1a";
 if(mode==="duplicatecard"&&c==="US")d.rates[0].card_type_id="CA1";
 if(mode==="invalid"&&c==="CA")d.rates[0].tiers[0].min_amount=-1;
 if(mode==="nullable"&&c==="CA"){d.rates=[card(c,"1",[tier("null1",5,25,0,null),tier("overlap1",20,100,70,71)])];d.rates[0].currency="USD"}
 const r=new Res(JSON.stringify(d),{headers:{"Content-Type":"application/json"}});
 if(mode==="timeout"&&c==="CA")r.json=async()=>{options.signal.aborted=true;throw Object.assign(Error("abort"),{name:"AbortError"})};
 return r};
const env={PRIVATE_ORIGIN:"https://synthetic.example",OWNER_EMAIL:"owner@example.invalid",PRIVATE_RATES_ENABLED:"true",GIFTCASH_API_KEY:"synthetic",RATE_LIMITER:{async limit({key}){limitCalls.push(key);return {success:key!=="upstream"||budget-->0}}}};
const ctx={access:{getIdentity:async()=>({email:env.OWNER_EMAIL})}};
const caches={default:{async match(req){const v=cache.get(req.url);return v?new Res(v):null},async put(req,res){cache.set(req.url,res.body)}}};
const source=worker.replace('import { site } from "./site.js";','').replace("export default","const handler=");
const {handler,loadRates,acceptedCache}=new Function("site","fetch","Request","Response","URL","AbortController","setTimeout","clearTimeout","caches","Date",source+"\nreturn {handler,loadRates,acceptedCache}")(Object.create(null),fetch,Req,Res,MockURL,AC,setTimer,clearTimer,caches,MockDate);
const request=()=>handler.fetch(new Req(env.PRIVATE_ORIGIN+"/rates"),env,ctx);
const key=env.PRIVATE_ORIGIN+"/__giftcash_snapshot_v2",legacy=env.PRIVATE_ORIGIN+"/__giftcash_snapshot_v1";
cache.set(legacy,JSON.stringify({schema_version:1,fetched_at:new MockDate().toISOString(),rates:[]}));
let r=await request(),s=await r.json();ok("legacy server namespace excluded",r.status===200&&s.retrieval_version===2&&s.rates.length===2);
ok("exact two scoped requests",calls.length===2&&calls[0].url.endsWith("?country=CA")&&calls[1].url.endsWith("?country=US")&&calls.every(c=>c.redirect==="manual"));
ok("per-request upstream reservations",limitCalls.filter(x=>x==="upstream").length===2);
ok("successful atomic cache",cache.has(key)&&acceptedCache(s)&&timerActive===0);
ok("fresh cache no requests",(await request()).status===200&&calls.length===2);
const good=cache.get(key);clock+=301000;
for(const [m,code] of [["failure","upstream_http_503"],["redirect","upstream_redirect_302"],["wrong","upstream_invalid_market"],["empty","upstream_invalid_market"],["missing","upstream_invalid_market"],["saturation","upstream_saturated_us"],["bounds","schema_inconsistent_bounds"],["best","schema_inconsistent_bounds"],["duplicate","schema_invalid_tier"],["duplicatecard","schema_invalid_retailer"],["invalid","schema_invalid_tier"],["timeout","upstream_timeout"]]){
 mode=m;budget=10;r=await request();ok(m+" retains accepted cache",r.status===200&&r.headers.get("X-Rates-Stale")==="1"&&r.headers.get("X-Rates-Error")===code&&cache.get(key)===good);
}
ok("all timers cleared",timerActive===0);
mode="saturation";budget=10;cache.delete(key);r=await request();ok("no accepted cache fails closed",r.status===503&&(await r.json()).error==="upstream_saturated_us"&&!cache.has(key));
mode="ok";budget=1;const before=calls.length;r=await request();ok("insufficient budget sends neither request",r.status===503&&(await r.json()).error==="upstream_throttled"&&calls.length===before);
budget=10;mode="nullable";r=await request();s=await r.json();ok("overlap zero null currency retained",s.rates[0].tiers.length===2&&s.rates[0].tiers[0].bulk_rate_percent===null&&s.rates[0].tiers[0].standard_rate_percent===0&&s.rates[0].currency==="USD"&&s.rates[0].estimated_payout_days===null);
const denied=await handler.fetch(new Req(env.PRIVATE_ORIGIN+"/rates",{headers:{"Cf-Access-Authenticated-User-Email":env.OWNER_EMAIL}}),env,{});ok("spoofed owner denied",denied.status===403);
const prefix=app.slice(0,app.indexOf("const p=read(PREF)"));const store=new Map([["labs.giftcash.rates.v1",JSON.stringify({...s,retrieval_version:undefined})],["labs.giftcash.prefs.v1",JSON.stringify({amount:250})]]);
const inspect=()=>new Function("document","localStorage",prefix+"\nreturn {snapshot,valid,lookup,PREF,STORAGE};")({querySelector:()=>({content:"/rates"})},{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v) });
let a=inspect();ok("legacy browser snapshot ignored",a.snapshot===null&&a.STORAGE==="labs.giftcash.rates.v2"&&a.PREF==="labs.giftcash.prefs.v1");
store.set(a.STORAGE,JSON.stringify({...s,retrieval_version:undefined}));ok("unmarked snapshot rejected",inspect().snapshot===null);
store.set(a.STORAGE,JSON.stringify(s));a=inspect();ok("marked cache accepted",a.snapshot?.retrieval_version===2);
ok("highest overlapping rate preserved",a.lookup(s.rates[0],25,"bulk","USD").value===71);
ok("rollback legacy cache and prefs intact",store.has("labs.giftcash.rates.v1")&&JSON.parse(store.get(a.PREF)).amount===250);
return checks;
}
const checks=await run(readFileSync('giftcash/worker.js','utf8'),readFileSync('giftcash/app.js','utf8'));
console.log(JSON.stringify({passed:checks.length,checks},null,2));
