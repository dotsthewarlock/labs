
import * as M from './model.js?v=20261202-r13';
import * as D from './discovery.js?v=20261202-r13';
import * as W from './dashboard.js?v=20261202-r13';
import * as S from './status.js?v=20261202-r13';
import {createWorkspaceStore} from './workspace-store.js?v=20261202-r13';
const results=[];function test(name,fn){try{fn();results.push({name,ok:true})}catch(e){results.push({name,ok:false,error:e.message})}}const assert=v=>{if(!v)throw Error('Assertion failed')};const reject=fn=>{let x=false;try{fn()}catch{x=true}assert(x)};
const sample={order_id:'TEST-ORDER',order_date:'2025-12-03',line_id:'TEST-L1',product_name_original:'Test jacket, blue',size_original:'S',colour_original:'Blue',quantity_ordered:'2',unit_price_before_tax_cad:'25',line_subtotal_cad:'50',order_subtotal_cad_repeated:'50',order_total_cad_repeated:'56.50',order_tax_cad_repeated:'6.50',order_shipping_cad_repeated:'0',return_deadline_estimated:'2026-12-03'};
const keys=Object.keys(sample),tsv=(r=sample)=>M.tsv([keys,keys.map(k=>r[k])]),fresh=()=>M.mergePurchases(M.empty(),M.parsePurchases(tsv()),'test');
function request(s){M.choose(s,s.rows[0],1);return M.makeRequest(s,M.group(s.rows)[0],'mail',9.04,true,'2026-12-01')}
test('TSV and quoted CSV',()=>{assert(M.parsePurchases(tsv())[0].product_name_original===sample.product_name_original);const csv=[keys,keys.map(k=>sample[k])].map(r=>r.map(v=>'"'+v.replace(/"/g,'""')+'"').join(',')).join('\n');assert(M.parsePurchases(csv).length===1)});
test('Invalid date rejected',()=>reject(()=>M.parsePurchases(tsv({...sample,return_deadline_estimated:'2026-02-31'}))));
test('Unit price mismatch rejected',()=>reject(()=>M.parsePurchases(tsv({...sample,unit_price_before_tax_cad:'100'}))));
test('Invalid order total rejected',()=>reject(()=>M.parsePurchases(tsv({...sample,order_total_cad_repeated:'10'}))));
test('Unsafe identifiers rejected',()=>reject(()=>M.parsePurchases(tsv({...sample,line_id:'__proto__'}))));
test('Deadline boundaries',()=>assert([-1,0,14,15,30,31,90,91].map(M.bucket).join(',')==='expired,urgent,urgent,soon,soon,later,later,future'));
test('Original shipping excluded from refund',()=>{const o=M.group(M.validateRows([{...sample,order_shipping_cad_repeated:'5',order_total_cad_repeated:'61.50'}]))[0];assert(M.grossFor(o,[{lineId:sample.line_id,qty:1}])===2825)});
test('Legacy migration and enrichment preserve review',()=>{const old=M.migrate({rows:[sample],decisions:{[sample.line_id]:1},method:'store'});const next=M.mergePurchases(old,[{...sample,image_url:'https://contents.mediadecathlon.com/p123/test.jpg',brand:'TEST'}],'enriched');assert(next.decisions[sample.line_id]===1&&next.prefs.method==='store')});
test('Request quantities locked, not double counted',()=>{const s=fresh(),r=request(s);assert(M.pending(s,s.rows[0])===0);reject(()=>M.choose(s,s.rows[0],0));M.choose(s,s.rows[0],2);assert(M.pending(s,s.rows[0])===1);M.makeRequest(s,M.group(s.rows)[0],'store',0,true,'2026-12-01');assert(M.allocated(s,sample.line_id)===2&&r.expected===1921)});
test('Cancellation restores selected quantities',()=>{const s=fresh(),r=request(s);M.addEvent(s,{id:'E-cancel',requestId:r.id,type:'cancelled',date:'2026-12-01'});assert(M.pending(s,s.rows[0])===1)});
test('Partial credits and backup round trip',()=>{const s=fresh(),r=request(s),e={id:'E-1',requestId:r.id,type:'validated',date:'2026-12-01',amount:19.21};assert(M.addEvent(s,e));assert(!M.addEvent(s,e));M.addEvent(s,{...e,id:'E-2',type:'credit',amount:10,channel:'Gift card'});M.addEvent(s,{...e,id:'E-3',type:'credit',amount:9.21,channel:'Credit card'});const v=M.reconcile(s,r);assert(v.validated===1921&&v.credited===1921&&v.remaining===0);assert(M.migrate(JSON.parse(JSON.stringify(s))).events.length===3)});
test('Browser URL allowlists',()=>{assert(!M.imageURL('https://contents.mediadecathlon.com.evil.test/p.jpg'));assert(!M.productURL('javascript:alert(1)'));assert(M.imageURL('https://contents.mediadecathlon.com/p123/test.jpg'))});
test('Outstanding actions reflect review and draft quantities',()=>{const s=fresh(),o=M.group(s.rows);assert(M.outstanding(s,o,'2026-12-01')[0].kind==='review');M.choose(s,s.rows[0],1);assert(M.outstanding(s,o,'2026-12-01')[0].kind==='prepare')});
test('Return actions progress without assuming deadline extension',()=>{const s=fresh(),r=request(s),o=M.group(s.rows);assert(M.outstanding(s,o,'2026-12-01')[0].kind==='declare');M.addEvent(s,{id:'E-declare',requestId:r.id,type:'declared',date:'2026-12-01'});assert(M.outstanding(s,o,'2026-12-01')[0].kind==='label');r.shipBy='2026-12-10';assert(M.outstanding(s,o,'2026-12-01')[0].deadline==='2026-12-10');M.addEvent(s,{id:'E-label',requestId:r.id,type:'label',date:'2026-12-01'});assert(M.outstanding(s,o,'2026-12-01')[0].kind==='handoff');M.addEvent(s,{id:'E-handoff',requestId:r.id,type:'handoff',date:'2026-12-01'});assert(M.outstanding(s,o,'2026-12-01')[0].kind==='receipt')});
test('Catalogue search encodes product description',()=>assert(D.searchUrl({...sample,brand:'TEST'}).includes(encodeURIComponent('site:decathlon.ca/en/p/ TEST Test jacket, blue Blue'))));
test('Catalogue product URL and structured product parsing',()=>{assert(!D.pageUrl('https://www.decathlon.ca/en/'));assert(D.pageUrl('https://www.decathlon.ca/en/p/example/123456/c123m1234567'));const doc=new DOMParser().parseFromString('<script type="application/ld+json">{"@graph":[{"@type":["Product"],"name":"Test","offers":{"price":"12","priceCurrency":"CAD"}}]}</script>','text/html');assert(D.extractProduct(doc).price==='12')});
test('First-result link uses DuckDuckGo bang with Google fallback',()=>{assert(D.firstResultUrl(sample)==='https://duckduckgo.com/?q='+encodeURIComponent('!ducky site:decathlon.ca/en/p/ Test jacket, blue Blue'));assert(D.searchUrl(sample).startsWith('https://www.google.com/search?q='))});
test('Default review hides kept orders but history remains accessible',()=>{const s=fresh(),o=M.group(s.rows);assert(s.prefs.filter==='pending');M.choose(s,s.rows[0],0);assert(W.visibleOrders(s,o,'2026-12-01').visible.length===0);assert(W.reviewGroups(s,o[0]).history.length===1);s.prefs.filter='reviewed';assert(W.visibleOrders(s,o,'2026-12-01').visible.length===1)});
test('Selected quantities remain visible after review',()=>{const s=fresh(),o=M.group(s.rows);M.choose(s,s.rows[0],1);s.prefs.filter='selected';assert(W.visibleOrders(s,o,'2026-12-01').visible.length===1);assert(W.reviewGroups(s,o[0]).active.length===1);assert(W.dashboard(s,o,'2026-12-01').kept===1)});
test('Upcoming deadlines first, then expired, then undated',()=>{const order=[{id:'past',days:-1},{id:'later',days:8},{id:'receipt',days:null},{id:'now',days:0}].sort(W.deadlineCompare).map(x=>x.id);assert(order.join(',')==='now,later,past,receipt')});
test('Return phases separate processing, receipt and refund history',()=>{const s=fresh(),r=request(s);assert(W.requestPhase(s,r)==='handoff');M.addEvent(s,{id:'E-handoff',requestId:r.id,type:'handoff',date:'2026-12-01'});assert(W.requestPhase(s,r)==='receipt');M.addEvent(s,{id:'E-received',requestId:r.id,type:'received',date:'2026-12-01'});assert(W.requestPhase(s,r)==='refund');M.addEvent(s,{id:'E-validated',requestId:r.id,type:'validated',date:'2026-12-01',amount:19.21});M.addEvent(s,{id:'E-credit',requestId:r.id,type:'credit',date:'2026-12-01',amount:19.21});assert(W.requestPhase(s,r)==='closed')});
test('Partial selections retain distinct kept and prepared quantities',()=>{const s=fresh(),r=s.rows[0],o=M.group(s.rows)[0];assert(S.lineStatus(s,r).review===2);M.choose(s,r,1);assert(S.lineStatus(s,r).keep===1&&S.lineStatus(s,r).return===1);const req=M.makeRequest(s,o,'store',0,true,'2026-12-01');assert(S.orderStatus(s,o).prepared===1&&S.orderStatus(s,o).return===0);M.addEvent(s,{id:'E-received-status',requestId:req.id,type:'received',date:'2026-12-01'});assert(S.lineStatus(s,r).received===1&&S.lineStatus(s,r).prepared===0)});
test('Previously returned distinct from prepared',()=>{const s=fresh();M.choose(s,s.rows[0],'returned');assert(S.lineStatus(s,s.rows[0]).returned===2&&S.lineStatus(s,s.rows[0]).prepared===0)});
test('Dashboard progress partitions every purchased unit without double counting',()=>{const s=fresh(),o=M.group(s.rows);let x=W.overviewMetrics(s,o,'2026-12-01');assert(x.counts.review===2&&x.percent===0&&x.next.days===2);M.choose(s,s.rows[0],1);x=W.overviewMetrics(s,o,'2026-12-01');assert(x.percent===100&&x.counts.keep===1&&x.counts.return===1&&Object.values(x.counts).reduce((n,v)=>n+v,0)===2);const req=M.makeRequest(s,o[0],'mail',9.04,true,'2026-12-01');x=W.overviewMetrics(s,o,'2026-12-01');assert(x.counts.prepared===1&&x.counts.return===0&&x.returnWork===1)});
test('Expired work is separate from upcoming action deadline',()=>{const s=fresh(),o=M.group(s.rows),x=W.overviewMetrics(s,o,'2026-12-04');assert(x.next===null&&x.overdue.length===1&&x.urgent.length===0)});
test('Item view defaults include all statuses and do not persist',()=>{const s=fresh(),o=M.group(s.rows)[0],before=JSON.stringify(s),view=W.defaultItemView();assert(view.statuses.length===6&&view.sort==='original'&&W.visibleItems(s,o,view).length===1);view.statuses.length=0;assert(W.visibleItems(s,o,view).length===0&&W.defaultItemView().statuses.length===6&&JSON.stringify(s)===before)});
test('Mixed quantity filters match once and preserve decisions',()=>{const s=fresh(),r=s.rows[0],o=M.group(s.rows)[0];M.choose(s,r,1);const before=JSON.stringify(s);for(const statuses of [['keep'],['return'],['keep','return']])assert(W.visibleItems(s,o,{sort:'original',statuses}).length===1);assert(!W.visibleItems(s,o,{sort:'original',statuses:['review']}).length&&JSON.stringify(s)===before)});
test('Prepared, received and prior-return filters remain distinct',()=>{const s=fresh(),r=s.rows[0],o=M.group(s.rows)[0];M.choose(s,r,1);const req=M.makeRequest(s,o,'store',0,true,'2026-12-01'),show=k=>W.visibleItems(s,o,{sort:'original',statuses:[k]}).length;assert(show('prepared')===1&&show('return')===0&&show('returned')===0);M.addEvent(s,{id:'E-filter-received',requestId:req.id,type:'received',date:'2026-12-01'});assert(show('received')===1&&show('prepared')===0);const prior=fresh();M.choose(prior,prior.rows[0],'returned');assert(W.visibleItems(prior,M.group(prior.rows)[0],{sort:'original',statuses:['returned']}).length===1)});
test('Item sort stable by displayed line price or name without modifying order',()=>{const r=fresh().rows[0],items=[{...r,line_id:'A',product_name_original:'Zulu',line_subtotal_cad:'10'},{...r,line_id:'B',product_name_original:'Alpha',line_subtotal_cad:'20'},{...r,line_id:'C',product_name_original:'Alpha',line_subtotal_cad:'20'}],s={...M.empty(),rows:items},o={items},sort=key=>W.visibleItems(s,o,{...W.defaultItemView(),sort:key}).map(r=>r.line_id).join('');assert(sort('original')==='ABC'&&sort('high')==='BCA'&&sort('low')==='ABC'&&sort('name')==='BCA'&&o.items.map(r=>r.line_id).join('')==='ABC')});
test('Dashboard scroll suppression uses hysteresis and short-content guard',()=>{assert(!W.dashboardScrollSuppressed(false,47,0,300));assert(W.dashboardScrollSuppressed(false,48,47,300));assert(W.dashboardScrollSuppressed(true,30,48,300));assert(!W.dashboardScrollSuppressed(true,8,30,300));assert(!W.dashboardScrollSuppressed(false,60,0,20));assert(!W.dashboardScrollSuppressed(false,60,80,300))});
test('Manual dashboard preference independent of transient suppression',()=>{assert(W.dashboardExpanded(true,false));assert(!W.dashboardExpanded(true,true));assert(!W.dashboardExpanded(false,false));assert(!W.dashboardExpanded(false,true))});
test('Optional operational statuses appear when present or explicitly excluded',()=>{const counts={review:1,keep:0,return:0,returned:0,prepared:0,received:0},view=W.defaultItemView();assert(W.visibleStatusKeys(counts,view).length===4);counts.prepared=1;assert(W.visibleStatusKeys(counts,view).includes('prepared'));view.statuses=view.statuses.filter(k=>k!=='received');assert(W.visibleStatusKeys(counts,view).includes('received'))});
test('View popup chooses available drawer space and respects viewport cap',()=>{let p=W.viewPopupPlacement(100,148,50,600,800);assert(!p.up&&p.height===420);p=W.viewPopupPlacement(490,538,50,600,800);assert(p.up&&p.height===420);p=W.viewPopupPlacement(100,148,50,300,640);assert(!p.up&&p.height===144)});
test('Single remaining item uses singular deadline wording',()=>{const s=M.mergePurchases(M.empty(),M.validateRows([{...sample,quantity_ordered:'1',line_subtotal_cad:'25',order_subtotal_cad_repeated:'25',order_total_cad_repeated:'28.25',order_tax_cad_repeated:'3.25'}]),'test');assert(M.outstanding(s,M.group(s.rows),'2026-12-01')[0].label==='Review 1 unassessed item')});
// Record-order invariants: date sorting is presentation only.
const evt=(r,type,id,extra={})=>({id,requestId:r.id,type,date:'2026-12-01',amount:1,...extra});
for(const type of ['handoff','received','validated','credit'])test('Restore rejects cancellation after '+type,()=>{
 const s=fresh(),r=request(s),prior=evt(r,type,'E-prior'),cancel=evt(r,'cancelled','E-cancel');
 M.addEvent(s,prior);reject(()=>M.addEvent(s,cancel));reject(()=>M.migrate({...s,events:[...s.events,cancel]}));assert(M.allocated(s,sample.line_id)===1&&M.pending(s,s.rows[0])===0)
});
for(const type of ['cancelled','credit','support'])test('Restore rejects '+type+' after cancellation',()=>{
 const s=fresh(),r=request(s),cancel=evt(r,'cancelled','E-cancel'),later=evt(r,type,'E-after',{date:'2025-12-01'});
 M.addEvent(s,cancel);reject(()=>M.addEvent(s,later));reject(()=>M.migrate({...s,events:[...s.events,later]}));assert(M.pending(s,s.rows[0])===1)
});
test('Restore preserves valid recorded order and backdated credits',()=>{
 const s=fresh(),r=request(s);M.addEvent(s,evt(r,'handoff','E-hand'));M.addEvent(s,evt(r,'credit','E-credit',{date:'2025-12-01',amount:3}));const restored=M.migrate(s);assert(restored.events[0].id==='E-hand'&&restored.events[1].id==='E-credit'&&M.reconcile(restored,restored.requests[0]).credited===300)
});
test('Live duplicate ID remains deduplicated; restored duplicate rejected',()=>{
 const s=fresh(),r=request(s),e=evt(r,'support','E-dupe');assert(M.addEvent(s,e)&&!M.addEvent(s,e));reject(()=>M.migrate({...s,events:[e,e]}))
});
test('Valid cancelled request releases capacity for replacement request',()=>{
 const s=fresh(),r=request(s);M.addEvent(s,evt(r,'cancelled','E-cancel'));M.makeRequest(s,M.group(s.rows)[0],'store',0,true,'2026-12-01');const restored=M.migrate(s);assert(M.allocated(restored,sample.line_id)===1&&M.pending(restored,restored.rows[0])===0)
});
test('Restoration still rejects cumulative active over-allocation',()=>{
 const s=fresh(),r=request(s);const clone={...r,id:'R-extra',items:[{...r.items[0],qty:2}]};reject(()=>M.migrate({...s,requests:[r,clone]}))
});
test('Historical request metadata remains compatible',()=>{
 const s=fresh(),r=request(s);r.method='store';r.fee=5;r.expected=1234;r.conditionConfirmed=false;const restored=M.migrate(s);assert(restored.requests[0].fee===5&&restored.requests[0].expected===1234&&restored.requests[0].conditionConfirmed===false)
});
// Deterministic storage/lock fakes exercise the exact production guard, not browser scheduling.
function memoryStorage(initial={}){const data=new Map(Object.entries(initial));return {failSet:false,failRemove:null,failRead:false,getItem(k){if(this.failRead)throw Error('read failure');return data.has(k)?data.get(k):null},setItem(k,v){if(this.failSet)throw Error('quota');data.set(k,String(v))},removeItem(k){if(this.failRemove===k)throw Error('remove failure');data.delete(k)}}}
function fakeLocks(){let held=false;return {async request(name,options,fn){assert(name==='labs.decathlon.workspace'&&options.mode==='exclusive'&&options.ifAvailable===true);if(held)return fn(null);held=true;try{return await fn({name})}finally{held=false}}}}
const makeStore=(mem,locks)=>createWorkspaceStore(mem,locks,M.KEY,M.LEGACY);
async function persistenceTest(name,fn){try{await fn();results.push({name,ok:true})}catch(e){results.push({name,ok:false,error:e.message})}}
await persistenceTest('Exclusive ownership and reload before takeover',async()=>{
 const mem=memoryStorage(),locks=fakeLocks(),a=makeStore(mem,locks),b=makeStore(mem,locks);await a.open();await b.open();try{assert(a.writable&&!b.writable);a.write({value:1});reject(()=>b.write({value:2}));reject(()=>b.clear());a.release();await Promise.resolve();const c=makeStore(mem,locks);try{const raw=await c.open();assert(c.writable&&JSON.parse(raw[0]).value===1);c.write({value:3});assert(JSON.parse(mem.getItem(M.KEY)).value===3)}finally{c.release()}}finally{a.release();b.release()}
});
await persistenceTest('Unexpected writer change rejects overwrite and clear',async()=>{
 const mem=memoryStorage(),a=makeStore(mem,fakeLocks());await a.open();try{a.write({value:1});mem.setItem(M.KEY,'{"value":2}');reject(()=>a.write({value:3}));reject(()=>a.clear());assert(!a.writable&&mem.getItem(M.KEY)==='{"value":2}')}finally{a.release()}
});
await persistenceTest('Unexpected clear cannot resurrect saved state',async()=>{
 const mem=memoryStorage({[M.KEY]:'{"value":1}'}),a=makeStore(mem,fakeLocks());await a.open();try{mem.removeItem(M.KEY);reject(()=>a.write({value:1}));assert(mem.getItem(M.KEY)===null&&!a.writable)}finally{a.release()}
});
await persistenceTest('Legacy source identity protects migration',async()=>{
 const mem=memoryStorage({[M.LEGACY]:'{"value":1}'}),a=makeStore(mem,fakeLocks());const raw=await a.open();try{assert(raw[0]===null&&raw[1]==='{"value":1}');mem.setItem(M.LEGACY,'{"value":2}');reject(()=>a.write({value:1}));assert(mem.getItem(M.KEY)===null)}finally{a.release()}
});
await persistenceTest('Old async backup or restore ticket rejected after newer mutation',async()=>{
 const mem=memoryStorage(),a=makeStore(mem,fakeLocks());await a.open();try{a.write({value:1});const ticket=a.version;a.write({value:2});reject(()=>a.write({value:1,lastBackup:'old'},ticket));reject(()=>a.clear(ticket));assert(a.writable&&mem.getItem(M.KEY)==='{"value":2}')}finally{a.release()}
});
await persistenceTest('Owned clear removes both keys and invalidates old ticket',async()=>{
 const mem=memoryStorage({[M.KEY]:'{"value":1}',[M.LEGACY]:'{"value":0}'}),a=makeStore(mem,fakeLocks());await a.open();try{const ticket=a.version;a.clear();assert(mem.getItem(M.KEY)===null&&mem.getItem(M.LEGACY)===null);reject(()=>a.write({value:1},ticket));a.write({value:3});assert(mem.getItem(M.KEY)==='{"value":3}')}finally{a.release()}
});
await persistenceTest('Storage write failure preserves previous bytes and fails closed',async()=>{
 const mem=memoryStorage({[M.KEY]:'{"value":1}'}),a=makeStore(mem,fakeLocks());await a.open();try{mem.failSet=true;reject(()=>a.write({value:2}));assert(!a.writable&&mem.getItem(M.KEY)==='{"value":1}')}finally{a.release()}
});
await persistenceTest('Partial clear failure cannot resurrect legacy',async()=>{
 const mem=memoryStorage({[M.KEY]:'{"value":1}',[M.LEGACY]:'{"value":0}'}),a=makeStore(mem,fakeLocks());await a.open();try{mem.failRemove=M.KEY;reject(()=>a.clear());assert(!a.writable&&mem.getItem(M.KEY)==='{"value":1}'&&mem.getItem(M.LEGACY)===null)}finally{a.release()}
});
await persistenceTest('No lock support or request failure remains read-only',async()=>{
 const mem=memoryStorage({[M.KEY]:'{"value":1}'});for(const locks of [null,{request(){throw Error('blocked')}}]){const a=makeStore(mem,locks);try{const raw=await a.open();assert(!a.writable&&raw[0]==='{"value":1}');reject(()=>a.write({value:2}));reject(()=>a.clear())}finally{a.release()}}
});
await persistenceTest('Storage event observation and lease release fail closed',async()=>{
 const mem=memoryStorage(),a=makeStore(mem,fakeLocks());await a.open();try{a.write({value:1});mem.setItem(M.KEY,'{"value":2}');a.observe();assert(!a.writable);reject(()=>a.write({value:3}))}finally{a.release()}
 const b=makeStore(memoryStorage(),fakeLocks());await b.open();b.release();reject(()=>b.write({value:1}))
});
await persistenceTest('Storage read failure during mutation fails closed',async()=>{
 const mem=memoryStorage({[M.KEY]:'{"value":1}'}),a=makeStore(mem,fakeLocks());await a.open();try{mem.failRead=true;reject(()=>a.write({value:2}));mem.failRead=false;assert(!a.writable&&mem.getItem(M.KEY)==='{"value":1}')}finally{a.release()}
});
export {results};
