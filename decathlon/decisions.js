// Shared controls for inline review and Quick View; mutation stays in app/model.
import {el,button} from '../shared/ui.js?v=20261201-r7';
import {allocated} from './model.js?v=20261201-r7';
export function decisionControls(s,r,choose){const seg=el('div','segments'),v=s.decisions[r.line_id],locked=allocated(s,r.line_id),q=Number(r.quantity_ordered);seg.setAttribute('role','group');seg.setAttribute('aria-label','Return decision');
const options=[['Review',undefined],['Keep',0],['Already returned','returned']];if(q===1)options.splice(2,0,['Return',1]);for(const [label,value] of options){const b=button(label,()=>choose(r.line_id,value),'',v===value);b.disabled=locked>0&&(typeof value!=='number'||value<locked);seg.append(b)}
if(q>1){const sel=el('select');sel.setAttribute('aria-label','Total return quantity');const opt=el('option','','Return qty…');opt.value='';sel.append(opt);for(let i=Math.max(1,locked);i<=q;i++){const op=el('option','','Return '+i+' of '+q);op.value=String(i);sel.append(op)}sel.value=typeof v==='number'&&v>0?String(v):'';sel.onchange=()=>{if(sel.value)choose(r.line_id,+sel.value)};seg.append(sel)}return seg}
