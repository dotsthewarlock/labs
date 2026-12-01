
import * as M from './model.js';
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
export {results};
