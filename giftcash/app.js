function lookup(r,amount,profile){
 if(!Number.isFinite(amount)||amount<=0)return null;
 const key=profile==="bulk"?"bulk_rate_percent":"standard_rate_percent";
 const m=r.tiers.filter(t=>amount>=t.min_amount&&amount<=t.max_amount).map(t=>t[key]).filter(n=>typeof n==="number"&&Number.isFinite(n));
 return m.length?Math.max(...m):null;
}
const $=id=>document.getElementById(id), endpoint=document.querySelector('meta[name="rates-endpoint"]').content;
const STORAGE="labs.giftcash.rates.v1", PREF="labs.giftcash.prefs.v1";
const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const valid=s=>s?.schema_version===1&&Number.isFinite(Date.parse(s.fetched_at))&&Array.isArray(s.rates)&&["CA","US"].every(c=>s.rates.some(r=>r.country_code===c))&&s.rates.every(r=>typeof r.name==="string"&&Array.isArray(r.tiers)&&r.tiers.length);
let snapshot=read(STORAGE);if(!valid(snapshot))snapshot=null;
const p=read(PREF)||{};let market=p.market==="US"?"US":"CA",profile=p.profile==="standard"?"standard":"bulk",sort="rate",dir=-1,expanded=new Set(),busy=false,lastAttempt=0,problem="";
$("amount").value=Number.isFinite(p.amount)&&p.amount>0?p.amount:100;
function el(tag,text,cls){const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x}
function render(){
 document.querySelectorAll("[data-market]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.market===market));
 document.querySelectorAll("[data-profile]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.profile===profile));
 document.querySelectorAll("[data-sort]").forEach(b=>{const th=b.closest("th");if(b.dataset.sort===sort)th.setAttribute("aria-sort",dir===1?"ascending":"descending");else th.removeAttribute("aria-sort")});
 const currency=market==="CA"?"CAD":"USD",amount=Number($("amount").value),q=$("search").value.trim().toLowerCase();$("amount-label").textContent="Face value ("+currency+")";
 const rs=(snapshot?.rates||[]).filter(r=>r.country_code===market&&r.name.toLowerCase().includes(q)).map(r=>{const mismatch=r.currency!==currency,rate=mismatch?null:lookup(r,amount,profile);return {r,mismatch,rate,payout:rate===null?null:amount*rate/100,days:r.estimated_payout_days,name:r.name}});
 rs.sort((a,b)=>{const x=a[sort],y=b[sort];if(x===null&&y===null)return a.name.localeCompare(b.name);if(x===null)return 1;if(y===null)return -1;return dir*(typeof x==="string"?x.localeCompare(y):x-y)||a.name.localeCompare(b.name)});
 const body=$("rows"),focus=document.activeElement?.dataset?.card;body.replaceChildren();
 for(const o of rs){const r=o.r,tr=el("tr"),name=el("td"),b=el("button",r.name);b.dataset.card=r.card_type_id;b.setAttribute("aria-expanded",expanded.has(r.card_type_id));b.addEventListener("click",()=>{expanded.has(r.card_type_id)?expanded.delete(r.card_type_id):expanded.add(r.card_type_id);render()});name.append(b);
 if(r.require_physical)name.append(el("small","Physical card required"));if(o.mismatch)name.append(el("small","Currency mismatch: "+r.currency,"warning"));
 tr.append(name,el("td",o.rate===null?"—":o.rate+"%"),el("td",o.payout===null?"—":new Intl.NumberFormat("en-CA",{style:"currency",currency}).format(o.payout)),el("td",o.days===null?"—":String(o.days)));body.append(tr);
 if(expanded.has(r.card_type_id)){const detail=el("tr",undefined,"detail"),td=el("td"),ul=el("ul");td.colSpan=4;td.append(el("strong","Denomination tiers · "+r.currency+" · Standard / Bulk"));for(const t of r.tiers)ul.append(el("li",t.min_amount+"–"+t.max_amount+" · "+t.standard_rate_percent+"% / "+(t.bulk_rate_percent===null?"—":t.bulk_rate_percent+"%")));td.append(ul);detail.append(td);body.append(detail)}
 }
 if(focus)Array.from(body.querySelectorAll("button[data-card]")).find(x=>x.dataset.card===focus)?.focus();
 $("count").textContent=rs.length+" retailers";$("empty").hidden=rs.length>0;$("empty").textContent=snapshot?"No matching retailers.":"No rate snapshot available.";
 $("export").disabled=!snapshot;const age=snapshot?Date.now()-Date.parse(snapshot.fetched_at):0;const stale=age>300000||!!problem; $("status").textContent=(busy?"Refreshing… ":problem?problem+" ":!endpoint?"Live endpoint not configured. ":"")+(snapshot?(stale?"Stale · ":"Updated ")+new Date(snapshot.fetched_at).toLocaleString():"");$("status").classList.toggle("warning",stale);
 save(PREF,{market,profile,amount:Number($("amount").value)});
}
async function refresh(){if(busy||Date.now()-lastAttempt<15000)return;lastAttempt=Date.now();if(!endpoint){problem="Live endpoint not configured.";render();return}busy=true;problem="";$("refresh").disabled=true;render();try{const res=await fetch(endpoint,{cache:"no-store",signal:AbortSignal.timeout(15000),credentials:"same-origin"});if(res.redirected||res.status===401||res.status===403){snapshot=null;try{localStorage.removeItem(STORAGE)}catch{};throw Error("Session expired. Reload to sign in.")}if(!res.ok){let reason="";try{const e=await res.json();if(typeof e.error==="string"&&/^[a-z0-9_]{1,48}$/.test(e.error))reason=" · "+e.error}catch{}throw Error("Rate service HTTP "+res.status+reason)}const s=await res.json();if(!valid(s))throw Error("Invalid rate response");snapshot=s;save(STORAGE,s);if(res.headers.get("X-Rates-Stale")==="1")problem="Backend returned stale data · "+(res.headers.get("X-Rates-Error")||"refresh unavailable")}catch(e){problem=e instanceof Error?e.message:"Refresh failed."}finally{busy=false;render();setTimeout(()=>$("refresh").disabled=false,15000)}}
document.querySelectorAll("[data-market]").forEach(b=>b.onclick=()=>{market=b.dataset.market;expanded.clear();render()});document.querySelectorAll("[data-profile]").forEach(b=>b.onclick=()=>{profile=b.dataset.profile;render()});
document.querySelectorAll("[data-sort]").forEach(b=>b.onclick=()=>{const s=b.dataset.sort;if(sort===s)dir=-dir;else{sort=s;dir=s==="name"||s==="days"?1:-1}render()});$("search").oninput=render;$("amount").oninput=render;$("refresh").onclick=refresh;
$("export").onclick=()=>{if(!snapshot)return;const u=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:"application/json"})),a=el("a");a.href=u;a.download="giftcash-rates-"+snapshot.fetched_at.slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
render();if(endpoint)refresh();setInterval(()=>{if(snapshot&&!busy)render()},60000);
