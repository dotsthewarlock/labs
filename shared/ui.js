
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

const glyphs={
 review:'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0 -16 0',
 keep:'M5 12l4 4L19 6', return:'M9 10L4 15l5 5M4 15h10a5 5 0 0 0 0-10h-3',
 prepared:'M3 7l9-4 9 4v11l-9 4-9-4zM3 7l9 4 9-4M12 11v11',
 received:'M3 7l9-4 9 4v11l-9 4-9-4zM3 7l9 4 9-4M9 15l2 2 4-4',
 returned:'M4 8h16v12H4zM3 4h18v4H3zM9 12l-2 2 2 2M7 14h7',
 left:'M15 18l-6-6 6-6',right:'M9 18l6-6-6-6',close:'M6 6l12 12M18 6L6 18',more:'M12 5h.01M12 12h.01M12 19h.01',
 settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM10 2h4l.7 3 2 .9 2.7-1 2 3.4-2.2 2v3.4l2.2 2-2 3.4-2.7-1-2 .9-.7 3h-4l-.7-3-2-.9-2.7 1-2-3.4 2.2-2v-3.4l-2.2-2 2-3.4 2.7 1 2-.9z',
 copy:'M8 8h12v12H8zM16 8V4H4v12h4',external:'M13 5h6v6M19 5l-9 9M19 13v6H5V5h6',
 image:'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M15 8h.01',
 orders:'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5',
 wallet:'M3 6h18v14H3zM3 6l15-3v3M15 11h6v5h-6z',
 calendar:'M4 6h16v15H4zM4 10h16M8 3v6M16 3v6M8 14h3M13 14h3',
 upload:'M12 16V3M7 8l5-5 5 5M4 15v6h16v-6',
 download:'M12 3v13M7 11l5 5 5-5M4 17v4h16v-4',
 database:'M4 6c0-4 16-4 16 0s-16 4-16 0zM4 6v6c0 4 16 4 16 0V6M4 12v6c0 4 16 4 16 0v-6',
 info:'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 11v5M12 8h.01',
 swap:'M3 8h17l-4-4M20 8l-4 4M21 16H4l4-4M4 16l4 4'
};
export function icon(name,size=24){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false',class:'ui-icon'}))svg.setAttribute(k,String(v));const p=document.createElementNS(ns,'path');p.setAttribute('d',glyphs[name]||glyphs.info);svg.append(p);return svg}
export function iconButton(name,label,run){const b=button('',run,'icon-button');b.title=label;b.setAttribute('aria-label',label);b.append(icon(name));return b}
