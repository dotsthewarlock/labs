const PRESETS=[10,25,50,100,250,500];
const STORAGE="labs.giftcash.rates.v2",PREF="labs.giftcash.prefs.v1";
const $=id=>document.getElementById(id),endpoint=document.querySelector('meta[name="rates-endpoint"]').content;
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const finite=n=>typeof n==="number"&&Number.isFinite(n),pct=n=>finite(n)&&n>=0&&n<=100;
const valid=s=>s?.schema_version===1&&s.retrieval_version===2&&Number.isFinite(Date.parse(s.fetched_at))&&Array.isArray(s.rates)&&["CA","US"].every(c=>s.rates.some(r=>r.country_code===c))&&s.rates.every(r=>typeof r.name==="string"&&typeof r.card_type_id==="string"&&["CA","US"].includes(r.country_code)&&["CAD","USD"].includes(r.currency)&&typeof r.require_physical==="boolean"&&(r.estimated_payout_days===null||finite(r.estimated_payout_days))&&Array.isArray(r.tiers)&&r.tiers.length&&r.tiers.every(t=>finite(t.min_amount)&&finite(t.max_amount)&&t.min_amount>0&&t.max_amount>=t.min_amount&&pct(t.standard_rate_percent)&&(t.bulk_rate_percent===null||pct(t.bulk_rate_percent))));
function lookup(r,amount,profile,currency){
 if(r.currency!==currency)return {value:null,reason:"Currency mismatch"};
 if(!finite(amount)||amount<=0||Math.abs(amount*100-Math.round(amount*100))>1e-7)return {value:null,reason:"Enter a positive amount with up to two decimals"};
 const matches=r.tiers.filter(t=>amount>=t.min_amount&&amount<=t.max_amount);
 if(!matches.length)return {value:null,reason:"Unsupported denomination"};
 const key=profile==="bulk"?"bulk_rate_percent":"standard_rate_percent",rates=matches.map(t=>t[key]).filter(pct);
 return rates.length?{value:Math.max(...rates),reason:""}:{value:null,reason:profile==="bulk"?"Bulk rate unavailable":"Rate unavailable"};
}
let snapshot=read(STORAGE);if(!valid(snapshot))snapshot=null;
// Leave preferences and the old namespace intact for the explicit v1.0.3 rollback; never read v1 rates here.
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
 const all=(snapshot?.rates||[]).filter(r=>r.country_code===market);
 const rows=all.filter(r=>r.name.toLowerCase().includes(q)).map(r=>{const rate=lookup(r,amount,profile,currency),o={r,name:r.name,days:r.estimated_payout_days,rate,payout:rate.value===null?null:Math.round((amount*rate.value/100+Number.EPSILON)*100)/100};for(const a of PRESETS)o["d"+a]=lookup(r,a,profile,currency);return o});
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
 $("count").textContent=snapshot?(q?rows.length+" of "+all.length:all.length)+" retailers":"No snapshot";
 $("table-wrap").hidden=!rows.length;$("empty").hidden=rows.length>0;$("empty").textContent=snapshot?(q?"No matching retailers.":"No retailers in this market."):(busy?"Loading rates…":"No rate snapshot available.");
 $("export").disabled=!snapshot;
 const stale=!!snapshot&&(Date.now()-Date.parse(snapshot.fetched_at)>300000||!!problem);
 const timestamp=snapshot?new Date(snapshot.fetched_at).toLocaleString("en-CA",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"}):"";
 $("status").textContent=(busy?"Refreshing… ":problem?problem+" · ":!endpoint?"Live endpoint not configured. ":"")+(snapshot?(stale?"Stale · ":"Updated ")+timestamp:busy?"":"");
 $("status").classList.toggle("warning",stale||!!problem);
 save(PREF,{market,profile,amount:finite(amount)&&amount>0?amount:p.amount||100,view:chosenView,sorts});
}
async function refresh(){if(busy||Date.now()-lastAttempt<15000)return;lastAttempt=Date.now();if(!endpoint){problem="Live endpoint not configured.";render();return}busy=true;problem="";$("refresh").disabled=true;render();
 try{const res=await fetch(endpoint,{cache:"no-store",signal:AbortSignal.timeout(15000),credentials:"same-origin",redirect:"manual"});if(res.type==="opaqueredirect"||res.redirected||[301,302,303,307,308,401,403].includes(res.status)){snapshot=null;try{localStorage.removeItem(STORAGE)}catch{};throw Error("Session expired. Reload to sign in.")}if(!res.ok){let reason="";try{const e=await res.json();if(typeof e.error==="string"&&/^[a-z0-9_]{1,48}$/.test(e.error))reason=" · "+e.error}catch{}throw Error("Rate service HTTP "+res.status+reason)}const s=await res.json();if(!valid(s))throw Error("Invalid rate response");snapshot=s;save(STORAGE,s);if(res.headers.get("X-Rates-Stale")==="1"){const code=res.headers.get("X-Rates-Error")||"";problem="Backend returned stale data"+(/^[a-z0-9_]{1,48}$/.test(code)?" · "+code:"");}
 }catch(e){problem=e instanceof Error?e.message:"Refresh failed."}finally{busy=false;render();setTimeout(()=>$("refresh").disabled=false,15000)}
}
for(const a of PRESETS){const b=el("button","$"+a);b.dataset.amount=a;b.onclick=()=>{$("amount").value=a;render()};$("presets").append(b)}
document.querySelectorAll("[data-market]").forEach(b=>b.onclick=()=>{market=b.dataset.market;expanded.clear();render()});document.querySelectorAll("[data-profile]").forEach(b=>b.onclick=()=>{profile=b.dataset.profile;render()});document.querySelectorAll("button[data-view]").forEach(b=>b.onclick=()=>{chosenView=view=b.dataset.view;render()});
wide.addEventListener("change",()=>{if(!chosenView){view=wide.matches?"compare":"lookup";render()}});
$("sort").onchange=()=>{const [key,dir]=$("sort").value.split(":");selectSort(key,Number(dir))};$("search").oninput=render;$("amount").oninput=render;$("refresh").onclick=refresh;
$("export").onclick=()=>{if(!snapshot)return;const u=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:"application/json"})),a=el("a");a.href=u;a.download="giftcash-rates-"+snapshot.fetched_at.slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
render();if(endpoint)refresh();setInterval(()=>{if(snapshot&&!busy)render()},60000);
