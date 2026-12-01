
export const $=id=>document.getElementById(id);
export const money=n=>new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(n);
export function el(tag,cls,value){const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n}
export function button(label,run,cls='',pressed){const n=el('button',cls,label);n.type='button';n.onclick=run;if(pressed!==undefined)n.setAttribute('aria-pressed',String(pressed));return n}
export function link(label,url,cls=''){const n=el('a',cls,label);n.href=url;n.target='_blank';n.rel='noopener noreferrer';return n}
export function metric(label,value,detail,cls=''){const n=el('div','card metric');n.append(el('small','',label),el('strong',cls,value),el('small','',detail));return n}
export function progress(value,max){const n=el('div','progress');n.setAttribute('role','progressbar');n.setAttribute('aria-valuemin','0');n.setAttribute('aria-valuemax',String(max));n.setAttribute('aria-valuenow',String(value));const bar=el('span');bar.style.width=(max?100*value/max:0)+'%';n.append(bar);return n}
export function field(label,type,value,change,options){const n=el('label','field');n.append(el('small','',label));const input=el(type==='select'?'select':type==='textarea'?'textarea':'input');if(type==='select'){for(const [v,t] of options){const o=el('option','',t);o.value=v;input.append(o)}}else if(type!=='textarea')input.type=type;input.value=value??'';input.addEventListener('change',()=>change(input.value));n.append(input);return n}
export function checkbox(label,checked,change){const n=el('label','check');const x=el('input');x.type='checkbox';x.checked=checked;x.onchange=()=>change(x.checked);n.append(x,el('span','',label));return n}
export function dialog(id){const d=$(id);if(!d.open)d.showModal();return d}
export function wireDialogs(){for(const d of document.querySelectorAll('dialog')){d.querySelector('[data-close]')?.addEventListener('click',()=>d.close());d.addEventListener('click',e=>{if(e.target!==d)return;const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()})}}
export async function copy(value){await navigator.clipboard.writeText(value)}
