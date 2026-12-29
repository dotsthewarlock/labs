import {rateFor} from './fx.js?v=20261228-r240';
import {effectiveStatus} from './model.js?v=20261228-r240';

export const eventName=r=>r.event+' · '+r.location;
export const nonExpense=r=>r.amount===null&&effectiveStatus(r)==='not_applicable';
export const tentative=r=>r.amount===null&&!r.merchant&&r.date_precision==='search_window'&&effectiveStatus(r)==='missing';
export function trips(records){
 const latest=new Map(),groups=[];
 const rows=[...records].sort((a,b)=>a.travel_start.localeCompare(b.travel_start)||a.id.localeCompare(b.id));
 for(const r of rows){
  const name=JSON.stringify([r.event,r.location]);
  let g=latest.get(name);
  // Require intersecting travel intervals. A broad search window cannot join two trips.
  if(!g||r.travel_start>g.end||r.date_precision==='search_window'){
   g={key:r.id,name:eventName(r),start:r.travel_start,end:r.travel_end,rows:[]};
   groups.push(g);
   if(r.date_precision!=='search_window')latest.set(name,g);
  }
  if(r.travel_end>g.end)g.end=r.travel_end;
  g.rows.push(r);
 }
 for(const g of groups.filter(g=>g.rows[0].date_precision==='search_window')){
  const matches=groups.filter(t=>t.rows.length&&t.name===g.name&&t.rows[0]?.date_precision!=='search_window'&&t.start<=g.end&&t.end>=g.start);
  // An intervening lodging window can connect two distinct flight legs
  // only when both boundaries align with the flights in the same week.
  if(matches.length===2&&g.rows[0].category==='hotel'&&matches[0].end===g.start&&matches[1].start===g.end&&
   Date.parse(g.end)-Date.parse(g.start)<=7*86400000&&matches.every(t=>t.rows.length===1&&t.rows[0].category==='airfare')){
   matches[0].end=matches[1].end;
   matches[0].rows.push(...matches[1].rows.splice(0),...g.rows.splice(0));
  }else if(matches.length===1)matches[0].rows.push(...g.rows.splice(0));
 }
 return groups.filter(g=>g.rows.length);
}
export function cents(amount,rate='1'){
 // Convert decimal cents with integer division, rounding once per receipt.
 const digits=rate.split('.')[1]?.length||0;
 const divisor=BigInt(rate.replace('.',''));
 const n=BigInt(amount.toFixed(2).replace('.',''))*10n**BigInt(digits);
 return (n+divisor/2n)/divisor;
}
export function total(records,lookup=rateFor){
 let sum=0n,converted=false,estimated=false,missing=0,known=0;
 for(const r of records){
  if(nonExpense(r)||tentative(r))continue;
  const fx=lookup(r);
  if(r.amount===null||(r.currency==='CAD'&&!fx)){missing++;continue;}
  sum+=cents(r.amount,fx?.rate);known++;
  converted||=!!fx;estimated||=r.amount_basis==='estimated';
 }
 return {sum,converted,estimated,missing,known};
}
export function dollars(records){
 const {sum,converted,estimated,missing,known}=total(records);
 if(!known)return missing?'Pending':'—';
 const value='$'+(sum/100n).toLocaleString('en-US')+'.'+String(sum%100n).padStart(2,'0');
 return value+(converted?'*':'')+(estimated?' est.':'')+(missing?' partial':'');
}
