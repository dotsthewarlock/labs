// Public observations only. No record metadata or credentials leave the browser.
const key='labs.reimbursement.fx.v1',series='FXUSDCAD',day=86400000;
const iso=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const positive=v=>typeof v==='string'&&/^\d{1,3}(\.\d{1,8})?$/.test(v)&&Number(v)>0;
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Toronto'}).format(new Date());
export function cents(amount,rate='1'){
 // Convert decimal cents with integer division, rounding once per receipt.
 const digits=rate.split('.')[1]?.length||0;
 const divisor=BigInt(rate.replace('.',''));
 const n=BigInt(amount.toFixed(2).replace('.',''))*10n**BigInt(digits);
 return (n+divisor/2n)/divisor;
}
export const assessmentDate=r=>r.category==='hotel'?(r.date_precision==='confirmed'?r.travel_end:null):r.purchase_date;
export function validFX(r){
 const f=r.fx,d=assessmentDate(r);
 return r.currency==='CAD'&&iso(d)&&f?.source==='BOC'&&iso(f.rate_date)&&f.rate_date<=d&&
  Date.parse(d)-Date.parse(f.rate_date)<=7*day&&typeof f.rate==='number'&&positive(String(f.rate))&&
  Number(cents(r.amount,String(f.rate)))/100===f.usd_amount;
}
export function evidence(r,quote){
 const fx={source:'BOC',rate_date:quote.effective,rate:Number(quote.rate),usd_amount:Number(cents(r.amount,quote.rate))/100};
 if(!validFX({...r,fx}))throw Error('Inconsistent exchange rate');
 return fx;
}
const rates=new Map(),pending=new Set(),failed=new Set();
function read(){
 try{
  const data=JSON.parse(localStorage.getItem(key));
  if(data?.series===series&&Array.isArray(data.entries))return data.entries;
 }catch{/* Browser storage is optional. */}
 return [];
}
function load(){
 const now=today();
 for(const x of read()){
  if(iso(x?.date)&&iso(x.effective)&&x.date<=now&&x.effective<=x.date&&
    Date.parse(x.date)-Date.parse(x.effective)<=7*day&&positive(x.rate)&&
    Number.isFinite(Date.parse(x.retrieved))&&Date.parse(x.retrieved)<=Date.now()&&
    Date.parse(x.retrieved)>=Date.parse(x.date))rates.set(x.date,x);
 }
}
load();
export function rateFor(r){
 if(r.currency!=='CAD')return;
 const cached=rates.get(assessmentDate(r));
 if(!validFX(r))return cached;
 return {effective:r.fx.rate_date,rate:String(r.fx.rate)};
}
export function resolveRates(dates,observations,now){
 const rows=observations.filter(x=>iso(x?.d)&&x.d<=now).sort((a,b)=>b.d.localeCompare(a.d));
 const found=[];
 for(const date of dates){
  const row=rows.find(x=>x.d<=date);
  // Never pin an unpublished same-day rate to yesterday.
  if(!row||!positive(row[series]?.v)||date>now||(date===now&&date!==row.d)||
    Date.parse(date)-Date.parse(row.d)>7*day)continue;
  found.push({date,effective:row.d,rate:row[series].v,retrieved:new Date().toISOString()});
 }
 return found;
}
async function request(dates){
 const start=new Date(Date.parse(dates[0])-7*day).toISOString().slice(0,10);
 const end=dates.at(-1);
 try{
  const response=await fetch('https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?start_date='+start+'&end_date='+end,
   {credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error('Rate unavailable');
  const data=await response.json();
  const found=resolveRates(dates,data.observations,today());
  if(found.length){
   load();
   for(const x of found)rates.set(x.date,x);
   try{localStorage.setItem(key,JSON.stringify({series,entries:[...rates.values()]}));}catch{/* Use memory only. */}
  }
 }catch{/* Keep unresolved amounts visible in CAD. */}
 finally{
  for(const date of dates){pending.delete(date);if(!rates.has(date))failed.add(date);}
 }
}
export function ensureRates(records,update,retry=false){
 if(retry)failed.clear();
 const now=today();
 const dates=[...new Set(records.filter(r=>r.currency==='CAD'&&!validFX(r)).map(assessmentDate))]
  .filter(d=>iso(d)&&d<=now&&!rates.has(d)&&!pending.has(d)&&!failed.has(d)).sort();
 if(!dates.length)return;
 const batches=[];
 for(const d of dates){
  pending.add(d);
  if(!batches.length||Date.parse(d)-Date.parse(batches.at(-1)[0])>366*day)batches.push([]);
  batches.at(-1).push(d);
 }
 (async()=>{for(const batch of batches){await request(batch);update();}})();
}
