const PRESETS=[10,25,50,100,250,500];
const STORAGE="labs.giftcash.rates.v4",PREF="labs.giftcash.prefs.v1";
const $=id=>document.getElementById(id),endpoint=document.querySelector('meta[name="rates-endpoint"]').content;
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const finite=n=>typeof n==="number"&&Number.isFinite(n),pct=n=>finite(n)&&n>=0&&n<=100;
const MARKETS=["CA","US"], RETENTION=86400000, safeCode=v=>typeof v==="string"&&/^[a-z0-9_]{1,48}$/.test(v), FUTURE_TOLERANCE=60000, rawAge=(s,now=Date.now())=>typeof s.fetched_at==="string"?now-Date.parse(s.fetched_at):NaN, age=s=>Math.max(0,rawAge(s));
const validRates=(rates,c,partial=false)=>Array.isArray(rates)&&rates.length>0&&rates.every(r=>r&&typeof r.name==="string"&&typeof r.card_type_id==="string"&&r.country_code===c&&["CAD","USD"].includes(r.currency)&&typeof r.require_physical==="boolean"&&(r.estimated_payout_days===null||finite(r.estimated_payout_days)&&r.estimated_payout_days>=0)&&Array.isArray(r.tiers)&&r.tiers.length&&r.tiers.every(t=>t&&typeof t.tier_id==="string"&&finite(t.min_amount)&&finite(t.max_amount)&&t.min_amount>0&&t.max_amount>=t.min_amount&&pct(t.standard_rate_percent)&&pct(t.effective_rate_percent)&&(t.bulk_rate_percent===null||pct(t.bulk_rate_percent))))&&rates.length<=1000&&rates.reduce((n,r)=>n+r.tiers.length,0)<=(partial?10000:999);
// Fixed diagnostic codes only; no payload values or identifiers.
function validationIssue(s,now=Date.now()){
 if(s?.schema_version!==2||s.retrieval_version!==4)return "schema_version";
 if(!s.markets||Object.keys(s.markets).length!==2)return "market_set";
 const cards=new Set(),tiers=new Set();
 for(const c of MARKETS){
  const m=s.markets[c],issue=code=>c.toLowerCase()+"_"+code;
  if(!m||!Array.isArray(m.rates))return issue("market_shape");
  if(m.status==="unavailable"){if(!(m.rates.length===0&&m.fetched_at===null&&["unverified","suspected_incomplete"].includes(m.coverage)&&safeCode(m.error)))return issue("unavailable_state");continue}
  if(!["available","stale"].includes(m.status)||!["guarded_unverified","partial_known_ids"].includes(m.coverage)||!(m.status==="available"?m.error===null:safeCode(m.error)))return issue("market_state");
  const elapsed=rawAge(m,now);
  if(!Number.isFinite(elapsed))return issue("timestamp_invalid");
  if(elapsed < -FUTURE_TOLERANCE)return issue("timestamp_future");
  const partial=m.coverage==="partial_known_ids";
  if(!validRates(m.rates,c,partial))return issue("rate_validation");
  if(partial){
   if(!Number.isInteger(m.known_count)||m.known_count<m.rates.length||m.known_count>1000||m.validated_count!==m.rates.length)return issue("partial_counts");
   const times=m.rates.map(r=>rawAge(r,now));
   if(times.some(t=>!Number.isFinite(t)||t < -FUTURE_TOLERANCE)||Math.max(...times)!==elapsed)return issue("partial_timestamp");
  }
  for(const r of m.rates){if(cards.has(r.card_type_id))return issue("duplicate_card");cards.add(r.card_type_id);for(const t of r.tiers){if(tiers.has(t.tier_id))return issue("duplicate_tier");tiers.add(t.tier_id)}}
 }
 return null;
}
const valid=s=>validationIssue(s)===null;
const diagnostics=[];
const retrievalDiagnostics=[];
const retrievalCode=v=>typeof v==="string"&&(/^(?:accepted|saturated|rates_unavailable|upstream_(?:throttled|timeout|network|dns|tls|connection|fetch_type_error|non_json|invalid_json|invalid_market|saturated_ca|saturated_us|http_[1-5][0-9]{2}|redirect_[1-5][0-9]{2})|schema_(?:incomplete_markets|invalid_retailer|invalid_tier|empty_market|inconsistent_bounds|recovery_ids|recovery_limit|recovery_collision|cross_market_conflict))$/).test(v);
function noteRetrieval(s){for(const e of (Array.isArray(s.retrieval_diagnostics)?s.retrieval_diagnostics.slice(0,3):[])){if(!MARKETS.includes(e?.market)||!["country","filtered"].includes(e.type)||!retrievalCode(e.code))continue;const clean={market:e.market,type:e.type,code:e.code};for(const k of ["requested_count","returned_count","tier_count","missing_count","next_batch_size","duration_ms"]){if(!Number.isInteger(e[k])||e[k]<0||e[k]>60000){clean.invalid=true;break}clean[k]=e[k]}if(!clean.invalid){retrievalDiagnostics.push(clean);if(retrievalDiagnostics.length>20)retrievalDiagnostics.shift()}}}
function noteDiagnostic(code,status=null,source="refresh",snapshotForClock=null){
 const now=Date.now(),snapshot_age_ms={};
 for(const c of MARKETS){const m=snapshotForClock?.markets?.[c];if(m){const elapsed=rawAge(m,now);if(Number.isFinite(elapsed))snapshot_age_ms[c]=Math.max(-86400000,Math.min(86400000,Math.round(elapsed)))}}
 diagnostics.push({at:new Date(now).toISOString(),source,code,status:Number.isInteger(status)?status:null,snapshot_age_ms});
 if(diagnostics.length>20)diagnostics.shift();
}

const unavailable=error=>({status:"unavailable",coverage:"unverified",fetched_at:null,error,rates:[]});
function marketState(c){let m=snapshot?.markets[c];if(!m)return unavailable("no_snapshot");if(m.status==="unavailable")return m;if(!Number.isFinite(rawAge(m))||rawAge(m)<-FUTURE_TOLERANCE)return unavailable("timestamp_invalid");if(m.coverage==="partial_known_ids"){const rates=m.rates.filter(r=>age(r)<RETENTION);if(!rates.length)return unavailable("snapshot_expired");m={...m,rates,validated_count:rates.length,fetched_at:rates.reduce((t,r)=>r.fetched_at<t?r.fetched_at:t,rates[0].fetched_at)}}
 if(age(m)>=RETENTION)return unavailable("snapshot_expired");if(problem||age(m)>300000||m.status==="stale")return {...m,status:"stale",error:m.error||(problem?"refresh_failed":"snapshot_stale")};return m}
function exportSnapshot(){return {schema_version:2,retrieval_version:4,markets:Object.fromEntries(MARKETS.map(c=>[c,marketState(c)]))}}
function lookup(r,amount,profile,currency,partial=false){
 if(r.currency!==currency)return {value:null,reason:"Currency mismatch"};
 if(!finite(amount)||amount<=0||Math.abs(amount*100-Math.round(amount*100))>1e-7)return {value:null,reason:"Enter a positive amount with up to two decimals"};
 const matches=r.tiers.filter(t=>amount>=t.min_amount&&amount<=t.max_amount);
 if(!matches.length)return {value:null,reason:partial?"Denomination not in retrieved tiers":"Unsupported denomination"};
 const key=profile==="bulk"?"bulk_rate_percent":"standard_rate_percent",rates=matches.map(t=>t[key]).filter(pct);
 return rates.length?{value:Math.max(...rates),reason:""}:{value:null,reason:profile==="bulk"?"Bulk rate unavailable":"Rate unavailable"};
}
let snapshot=read(STORAGE);if(snapshot&&!valid(snapshot)){noteDiagnostic(validationIssue(snapshot),null,"stored",snapshot);snapshot=null;}
// Leave preferences and the old namespace intact for the explicit v1.0.3 rollback; never read legacy rates here.
const p=read(PREF)||{},wide=matchMedia("(min-width: 900px)");
let market=p.market==="US"?"US":"CA",profile=p.profile==="standard"?"standard":"bulk",chosenView=["compare","lookup"].includes(p.view)?p.view:null,view=chosenView||(wide.matches?"compare":"lookup"),expanded=new Set(),busy=false,lastAttempt=0,problem="",lastView="";
const allowed={compare:["name",...PRESETS.map(a=>"d"+a),"days"],lookup:["name","rate","payout","days"]};
const sorts=Object.fromEntries(["compare","lookup"].map(v=>[v,allowed[v].includes(p.sorts?.[v]?.key)?{key:p.sorts[v].key,dir:p.sorts[v].dir===1?1:-1}:{key:v==="compare"?"d100":"rate",dir:-1}]));
$("amount").value=finite(p.amount)&&p.amount>0?p.amount:100;
const labels={name:"Retailer",rate:"Rate",payout:"Payout",days:"Days",...Object.fromEntries(PRESETS.map(a=>["d"+a,"$"+a]))};
function el(tag,text,cls){const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x}
function arrow(){const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("class","chevron");svg.setAttribute("aria-hidden","true");path.setAttribute("d","m9 5 7 7-7 7");path.setAttribute("fill","none");path.setAttribute("stroke","currentColor");path.setAttribute("stroke-width","2");svg.append(path);return svg}
function cell(tr,value,cls,reason=""){const td=el("td",value,cls);if(reason){td.title=reason;td.setAttribute("aria-label",reason);td.classList.add("unavailable")}tr.append(td);return td}
function money(n,c){return new Intl.NumberFormat("en-CA",{style:"currency",currency:c}).format(n)}
function statusRate(x){return x.value===null?(x.reason==="Unsupported denomination"?"—":"N/A"):x.value+"%"}
function selectSort(key,dir){sorts[view]={key,dir};render()}
function columns(){return allowed[view]}
function makeHead(){
 const tr=el("tr");for(const key of columns()){const th=el("th"),b=el("button",labels[key]);th.scope="col";b.dataset.sort=key;b.addEventListener("click",()=>selectSort(key,sorts[view].key===key?-sorts[view].dir:key==="name"||key==="days"?1:-1));th.append(b);tr.append(th)}
 $("head").replaceChildren(tr);$("sort").replaceChildren();for(const key of columns())for(const dir of [-1,1]){const o=el("option",labels[key]+" · "+(dir===1?"ascending":"descending"));o.value=key+":"+dir;$("sort").append(o)}
}
function detailRow(r,n){const tr=el("tr",undefined,"detail"),td=el("td"),t=el("table",undefined,"tiers"),thead=el("thead"),hr=el("tr"),tb=el("tbody");tr.id="detail-"+r.card_type_id;td.colSpan=n;t.setAttribute("aria-label","Denomination tiers for "+r.name);for(const h of ["Face value ("+r.currency+")","Standard","Bulk"]){const th=el("th",h);th.scope="col";hr.append(th)}thead.append(hr);for(const tier of r.tiers){const row=el("tr");cell(row,tier.min_amount+"–"+tier.max_amount);cell(row,tier.standard_rate_percent+"%");cell(row,tier.bulk_rate_percent===null?"N/A":tier.bulk_rate_percent+"%",undefined,tier.bulk_rate_percent===null?"Bulk rate unavailable":"");tb.append(row)}t.append(thead,tb);td.append(t,el("p","Estimated payout: "+(r.estimated_payout_days===null?"Unknown":r.estimated_payout_days+" days"),"body-small muted"));tr.append(td);return tr}
function render(){
 document.body.dataset.view=view;
 for(const [key,value] of [["market",market],["profile",profile],["view",view]])document.querySelectorAll("button[data-"+key+"]").forEach(b=>b.setAttribute("aria-pressed",b.dataset[key]===value));
 $("lookup-controls").hidden=view!=="lookup";$("results").className=view;
 if(lastView!==view){makeHead();lastView=view}
 const {key,dir}=sorts[view];$("sort").value=key+":"+dir;
 document.querySelectorAll("#head [data-sort]").forEach(b=>{const th=b.closest("th"),active=b.dataset.sort===key;b.textContent=labels[b.dataset.sort]+(active?(dir===1?" ↑":" ↓"):"");if(active)th.setAttribute("aria-sort",dir===1?"ascending":"descending");else th.removeAttribute("aria-sort")});
 const currency=market==="CA"?"CAD":"USD",amount=Number($("amount").value),q=$("search").value.trim().toLowerCase();$("amount-label").textContent="Face value ("+currency+")";
 $("presets").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",Number(b.dataset.amount)===amount));
 const current=marketState(market),all=current.rates;
 const rows=all.filter(r=>r.name.toLowerCase().includes(q)).map(r=>{const rate=lookup(r,amount,profile,currency,current.coverage==="partial_known_ids"),o={r,name:r.name,days:r.estimated_payout_days,rate,payout:rate.value===null?null:Math.round((amount*rate.value/100+Number.EPSILON)*100)/100};for(const a of PRESETS)o["d"+a]=lookup(r,a,profile,currency,current.coverage==="partial_known_ids");return o});
 const sortable=(o,k)=>typeof o[k]==="object"&&o[k]!==null?o[k].value:o[k];
 rows.sort((a,b)=>{const x=sortable(a,key),y=sortable(b,key);if(x===null&&y===null)return a.name.localeCompare(b.name);if(x===null)return 1;if(y===null)return -1;return dir*(typeof x==="string"?x.localeCompare(y):x-y)||a.name.localeCompare(b.name)});
 const focus=document.activeElement?.dataset?.card,body=$("rows"),frag=document.createDocumentFragment();
 for(const o of rows){const r=o.r,tr=el("tr",undefined,"data-row"),name=el("td",undefined,"name-cell"),b=el("button");b.append(arrow(),el("span",r.name));b.dataset.card=r.card_type_id;b.setAttribute("aria-expanded",expanded.has(r.card_type_id));b.setAttribute("aria-controls","detail-"+r.card_type_id);b.addEventListener("click",()=>{expanded.has(r.card_type_id)?expanded.delete(r.card_type_id):expanded.add(r.card_type_id);render()});name.append(b);
 if(r.require_physical)name.append(el("small","Physical card required"));if(r.currency!==currency)name.append(el("small","Currency mismatch: "+r.currency,"warning"));tr.append(name);
 if(view==="compare"){for(const a of PRESETS){const x=o["d"+a];cell(tr,statusRate(x),"value-cell",x.reason)}}else{cell(tr,statusRate(o.rate),"rate-cell value-cell",o.rate.reason);cell(tr,o.payout===null?"—":money(o.payout,currency),"payout-cell value-cell",o.payout===null?o.rate.reason:"")}
 cell(tr,o.days===null?"Unknown":o.days+" d","days-cell value-cell",o.days===null?"Payout time unknown":"");frag.append(tr);
 const detail=detailRow(r,columns().length);detail.hidden=!expanded.has(r.card_type_id);frag.append(detail);
 }
 body.replaceChildren(frag);if(focus)Array.from(body.querySelectorAll("button[data-card]")).find(x=>x.dataset.card===focus)?.focus();
 $("count").textContent=all.length?(q?rows.length+" of "+all.length:all.length)+" card types":"No accepted snapshot";
 $("table-wrap").hidden=!rows.length;$("empty").hidden=rows.length>0;$("empty").textContent=current.status==="unavailable"?(busy&&!snapshot?"Loading rates…":"Market unavailable · "+current.error):current.coverage==="partial_known_ids"?"No matching retailers in retrieved coverage.":"No matching retailers.";
 $("export").disabled=!MARKETS.some(c=>marketState(c).status!=="unavailable");
 $("market-summary").textContent=MARKETS.map(c=>{const m=marketState(c);return c+": "+m.status+(m.coverage==="partial_known_ids"?" (partial)":"")}).join(" · ");
 const timestamp=current.fetched_at?new Date(current.fetched_at).toLocaleString("en-CA",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"}):"";
 const detail=current.status==="unavailable"?"Unavailable · "+current.error:(current.status==="stale"?"Stale · ":"Updated ")+timestamp+(current.error?" · "+current.error:"")+(current.coverage==="partial_known_ids"?" · Partial coverage — "+current.validated_count+" / "+current.known_count+" discovered card types; total inventory unknown":" · Catalogue completeness unverified");
 $("status").textContent=(busy?"Refreshing… ":problem?problem+" · ":!endpoint?"Live endpoint not configured. ":"")+detail;
 $("status").classList.toggle("warning",current.status!=="available"||current.coverage==="partial_known_ids"||!!problem);
 save(PREF,{market,profile,amount:finite(amount)&&amount>0?amount:p.amount||100,view:chosenView,sorts});
}
async function refresh(){if(busy||Date.now()-lastAttempt<15000)return;lastAttempt=Date.now();if(!endpoint){problem="Live endpoint not configured.";render();return}busy=true;problem="";$("refresh").disabled=true;render();
 try{const res=await fetch(endpoint,{cache:"no-store",signal:AbortSignal.timeout(35000),credentials:"same-origin",redirect:"manual"});if(res.type==="opaqueredirect"||res.redirected||[301,302,303,307,308,401,403].includes(res.status)){snapshot=null;try{localStorage.removeItem(STORAGE)}catch{};throw Error("Session expired. Reload to sign in.")}const s=await res.json();if(!res.ok&&res.status!==503)throw Error("Rate service HTTP "+res.status+(safeCode(s?.error)?" · "+s.error:""));const issue=validationIssue(s)||(!res.ok&&MARKETS.some(c=>s.markets[c].status!=="unavailable")?"http_market_mismatch":null);if(issue){noteDiagnostic(issue,res.status,"refresh",s);throw Error("Rate service HTTP "+res.status+" · invalid response · "+issue)}noteDiagnostic("accepted",res.status,"refresh",s);noteRetrieval(s);snapshot=s;save(STORAGE,s);
 }catch(e){const message=e instanceof Error?e.message:"";problem=/^(?:Rate service HTTP [1-5][0-9]{2}(?: · [a-z0-9_]{1,48}| · invalid response · [a-z0-9_]{1,48})?|Session expired\. Reload to sign in\.)$/.test(message)?message:"Refresh failed.";if(!problem.includes("invalid response"))noteDiagnostic(problem.startsWith("Session expired")?"auth_expired":problem.startsWith("Rate service HTTP")?"http_failure":"transport_failure")}finally{busy=false;render();setTimeout(()=>$("refresh").disabled=false,15000)}
}
for(const a of PRESETS){const b=el("button","$"+a);b.dataset.amount=a;b.onclick=()=>{$("amount").value=a;render()};$("presets").append(b)}
document.querySelectorAll("[data-market]").forEach(b=>b.onclick=()=>{market=b.dataset.market;expanded.clear();render()});document.querySelectorAll("[data-profile]").forEach(b=>b.onclick=()=>{profile=b.dataset.profile;render()});document.querySelectorAll("button[data-view]").forEach(b=>b.onclick=()=>{chosenView=view=b.dataset.view;render()});
wide.addEventListener("change",()=>{if(!chosenView){view=wide.matches?"compare":"lookup";render()}});
$("sort").onchange=()=>{const [key,dir]=$("sort").value.split(":");selectSort(key,Number(dir))};$("search").oninput=render;$("amount").oninput=render;$("refresh").onclick=refresh;
$("diagnostics").onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({diagnostic_version:1,app_version:"1.1.4",events:diagnostics,retrieval_events:retrievalDiagnostics},null,2)],{type:"application/json"})),a=el("a");a.href=u;a.download="giftcash-diagnostics-"+new Date().toISOString().slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
$("export").onclick=()=>{if(!snapshot||!MARKETS.some(c=>marketState(c).status!=="unavailable"))return;const u=URL.createObjectURL(new Blob([JSON.stringify(exportSnapshot(),null,2)],{type:"application/json"})),a=el("a");a.href=u;a.download="giftcash-rates-"+new Date().toISOString().slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
render();if(endpoint)refresh();setInterval(()=>{if(snapshot&&!busy)render()},60000);
