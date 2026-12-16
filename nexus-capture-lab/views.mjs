import {publicationText} from './evidence-clock.mjs?v=084a';
import {EPOCHS,epochOf,epochName} from './epochs.mjs?v=080';
import {P,$,T,gap,sum,round,fmt,pct,states,changes,outcomes,cats} from './evidence.mjs?v=031';
export function node(tag,t){const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e}export function table(target,head,rows){const el=$(target);el.replaceChildren();if(!rows.length){el.append(node('p','No evidence available.'));return}const t=node('table'),h=node('thead'),tr=node('tr');for(const a of head){const c=node('th',a);c.scope='col';tr.append(c)}h.append(tr);t.append(h);const b=node('tbody');for(const row of rows){const r=node('tr');for(const v of row)r.append(node('td',fmt(v)));b.append(r)}t.append(b);el.append(t)}function metric(label,v){const e=node('div');e.className='metric';e.append(node('small',label),node('strong',fmt(v)));return e}

const SOURCE_LABEL={cbp:'CBP · US inspection',cbsa:'CBSA · Canada inspection',dwt:'DWT · operator',ontario511:'Ontario 511',ontario511_alerts:'511 alerts',ontario511_road_conditions:'511 road conditions',ontario511_construction:'511 construction',cbsa_hours:'CBSA hours'};
function summaryCard(label,value,detail){const e=metric(label,value);e.append(node('small',detail));return e}
function val(v,unit=''){return v===null||v===undefined?'—':fmt(v)+unit}
function ratio(n,d){return d?fmt(n)+' / '+fmt(d):'—'}
function ageValue(v){if(v===null||v===undefined)return '—';return v>=120?fmt(round(v/60))+' h ('+fmt(v)+' min)':val(v,' min')}
export function presentOverview(a){
const p=a.publication,rows=Object.values(a.sources),known=sum(rows.map(x=>x.known_request_samples)),attempts=sum(rows.map(x=>x.attempts)),all=sum(rows.map(x=>x.samples));
$('metrics').replaceChildren(
summaryCard('Observed cadence',val(a.capture_interval_minutes.median,' min'),'P95 '+val(a.capture_interval_minutes.p95,' min')+' · '+a.linked_intervals+' linked intervals'),
summaryCard(p.native_captures?'Native commits':'Verified publications',p.native_captures?String(p.native_commits):a.captures?p.verified+' / '+a.captures:'—',publicationText(p,a.captures)),
summaryCard('Linked evidence',a.linked_intervals?val(round(a.linked_minutes/60),' h'):'—',a.captures+' captures · '+a.unlinked_intervals+' unlinked transitions'),
summaryCard('Recorded source attempts',known?fmt(attempts):'—',known?val(round(attempts/known))+' per known source row · '+known+'/'+all+' rows known':'No request evidence'));
$('timingDetail').textContent='Median collection '+val(a.collection_duration_ms.median,' ms')+' (n='+a.collection_duration_ms.n+') · P95 assembly to verification '+val(p.latency_minutes.p95,' min')+' (n='+p.latency_minutes.n+')';
}
export function presentAssessment(a,rows){
const p=a.publication,insufficient=a.captures<12||a.linked_intervals<6,mixed=new Set(rows.map(r=>r.revision)).size>1||new Set(rows.map(epochOf)).size>1;
$('evidencePeriod').textContent=rows.length?rows[0].assembled.slice(0,16).replace('T',' ')+' – '+rows.at(-1).assembled.slice(0,16).replace('T',' ')+' UTC · '+a.captures+' captures · '+a.linked_intervals+' linked intervals':'No selected observation period.';
$('assessmentStatus').textContent=!a.captures?'No selected evidence':mixed?'Mixed revisions':insufficient?'Limited evidence':'Review evidence';
$('policyAssessment').textContent=!a.captures?'No captures in scope. Refresh history, reset filters or import evidence.':mixed?'Mixed revisions or epochs: descriptive evidence only. Select one cohort for assessment.':insufficient?'Insufficient continuous evidence to change polling. Retain current policy.':'Retain current policy: changed-policy detection delay and availability are not established.';
const items=[],c=a.sources.cbsa,d=a.sources.dwt;
if(c?.normalization_failures)items.push(['CBSA normalization',c.normalization_failures+'/'+c.fallbacks+' recorded fallbacks followed '+(c.html_first?'primary':'CSV')+' normalization failure; investigate parsing.']);
if(c?.html_first)items.push(['HTML-first retrieval',c.html_single+'/'+c.html_first+' single-request successes; observed evidence only.']);
const coverage=Object.entries(a.sources).filter(([s])=>s==='cbp'||s==='cbsa').flatMap(([s,x])=>Object.entries(x.comparable).filter(([,v])=>v.n).map(([k,v])=>({s,k,...v})));
const limited=coverage.filter(v=>v.comparable<v.n);
if(limited.length)items.push(['Inspection coverage',limited.length+'/'+coverage.length+' source/category combinations had some non-comparable evidence. See coverage matrix.']);
if(d?.age_max.n)items.push(['DWT observation age',ageValue(d.age_max.median)+' median maximum age across '+d.age_max.n+' captures; separate from inspection waits.']);
const eligible=a.timeline.filter((r,i)=>r.linked_gap!==null&&rows[i].target!==null),over=eligible.filter(r=>r.linked_gap>rows[a.timeline.indexOf(r)].target);
if(eligible.length)items.push(['Cadence vs recorded target',over.length+'/'+eligible.length+' linked intervals with a recorded target exceed it. This is not proof of missed runs.']);
if(p.missing||p.paired>p.verified||p.native_delivery?.not_verified||p.native_commit_unknown)items.push(['Delivery evidence',publicationText(p,a.captures)]);
for(const [s,x] of Object.entries(a.sources))if(x.rate_limited)items.unshift([SOURCE_LABEL[s]+' rate limits',x.rate_limited+' recorded rate-limit outcomes. Review provider limits.']);
if(a.captures&&!items.length)items.push(['No highlighted exceptions','Review source metrics and the complete findings below; this does not establish operational reliability.']);
$('priorityFindings').replaceChildren(...items.map(([k,v])=>{const e=node('div');e.className='priorityRow';e.append(node('strong',k),node('span',v));return e}));
}
export function presentSources(a){
const target=$('sourceCards'),aux=$('auxCards');target.replaceChildren();aux.replaceChildren();
const primary=P.filter(s=>a.sources[s]),t=node('table'),caption=node('caption','Source comparison · selected evidence'),h=node('thead'),hr=node('tr'),body=node('tbody');
t.append(caption,h,body);const first=node('th','Metric');first.scope='col';hr.append(first);
for(const s of primary){const c=node('th',s.toUpperCase());c.scope='col';hr.append(c)}h.append(hr);
const compared=x=>Object.entries(x.changes).filter(([k])=>k!=='unknown').reduce((n,[k,v])=>n+v,0);
const definitions=[['Median max age',x=>ageValue(x.age_max.median)],['Advanced / known',x=>ratio(x.changes.advanced||0,compared(x))],['Unchanged / known',x=>ratio(x.changes.unchanged||0,compared(x))],['Attempts / known rows',x=>ratio(x.attempts,x.known_request_samples)],['Fetched / cached',x=>x.samples?fmt(x.states.fetched||0)+' / '+fmt(x.states.cached||0):'—'],['Failed / retained',x=>x.samples?fmt(x.states.failed||0)+' / '+fmt(x.states.retained||0):'—']];
for(const [label,value] of definitions){const r=node('tr'),th=node('th',label);th.scope='row';r.append(th,...primary.map(s=>node('td',value(a.sources[s]))));body.append(r)}
if(primary.length)target.append(t);
else target.append(node('p','Primary sources excluded by the current filter.'));
for(const [s,x] of Object.entries(a.sources).filter(([s])=>!P.includes(s))){const e=node('article');e.className='sourceCard';e.append(node('h3',SOURCE_LABEL[s]||s));const dl=node('dl');for(const [label,value] of [['Attempts / known rows',ratio(x.attempts,x.known_request_samples)],['Fetched / cached',x.samples?fmt(x.states.fetched||0)+' / '+fmt(x.states.cached||0):'—'],['Failed / retained',x.samples?fmt(x.states.failed||0)+' / '+fmt(x.states.retained||0):'—']]){const d=node('div');d.append(node('dt',label),node('dd',value));dl.append(d)}e.append(dl);aux.append(e)}
$('sourceSelectionNote').textContent=primary.length?'Age is measured at assembly. DWT is supplementary, not inspection waits.':'';
if(!primary.length&&aux.children.length)$('auxDetails').open=true;
if(!aux.children.length)aux.append(node('p','No auxiliary sources in scope.'));
const matrix=$('coverageMatrix');matrix.replaceChildren();const sources=['cbp','cbsa'].filter(s=>a.sources[s]);
if(!sources.length){matrix.append(node('p','No inspection sources in scope.'));return}
const labels={standard:'Regular passenger',nexus:'NEXUS',ready:'Ready',commercial:'Regular commercial',fast:'FAST'};
const make=(values,header=false)=>{const e=node('div');e.className='coverageRow'+(header?' header':'');e.append(...values.map(v=>node('span',v)));return e};
matrix.append(make(['Category','CBP','CBSA'],true));
for(const k of cats)matrix.append(make([labels[k],...['cbp','cbsa'].map(s=>{const c=a.sources[s]?.comparable[k];return !a.sources[s]?'Filtered':c?ratio(c.comparable,c.n):'—'})]));
}
export function presentScope(a,rows){
const start=$('from').value,end=$('to').value,revision=$('revision').value,trigger=$('trigger').value,source=$('source').value;
$('scopeReadout').textContent=(start||end?(start||'Earliest')+' to '+(end||'Latest')+' UTC':'All loaded dates')+' · '+(source?SOURCE_LABEL[source]||source:'All sources')+' · '+(revision?'Revision '+revision.slice(0,12):'All revisions (descriptive totals)')+' · '+(trigger||'All triggers')+' · '+($('outcome').value||'All outcomes')+' · '+($('epochSelect').value||'All epochs')+' · '+rows.length+' selected captures';
}
export function presentCadenceTarget(a,rows){
const targets=[...new Set(rows.map(r=>r.target).filter(v=>v!==null))].sort((x,y)=>x-y);
const eligible=a.timeline.map((r,i)=>({gap:r.linked_gap,target:rows[i].target})).filter(r=>r.gap!==null&&r.target!==null);
$('cadenceTarget').textContent='Recorded configured target: '+(targets.length?targets.map(v=>v+' min').join(', '):'Unknown')+'. '+(eligible.length?eligible.filter(r=>r.gap>r.target).length+'/'+eligible.length+' linked intervals with known targets exceed them.':'No linked intervals with a known target.')+' Observed interval and provider freshness are separate.';
}
function svgEl(tag,attrs,text){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e}
export function presentCadence(a,rows){
const target=$('cadenceChart');target.replaceChildren();const samples=a.timeline.filter(x=>x.linked_gap!==null);
$('cadenceNote').textContent=samples.length?'Median '+val(a.capture_interval_minutes.median,' min')+' · P95 '+val(a.capture_interval_minutes.p95,' min')+' · '+samples.length+' linked intervals · '+a.unlinked_intervals+' unlinked transitions':'No linked intervals in the selected evidence.';
const markers=EPOCHS.filter(e=>e.status==='verified'&&a.timeline.length&&Date.parse(e.start)<=Date.parse(a.timeline.at(-1).assembled)&&(Date.parse(e.start)>=Date.parse(a.timeline[0].assembled)||a.timeline.some(r=>r.run===e.run&&epochOf(r)===e.id)));if(!samples.length){target.append(node('p','No cadence chart available.'));for(const e of markers)target.append(node('p',e.id+' · '+e.label+' · '+e.start));return}
const svg=svgEl('svg',{viewBox:'0 0 360 190',role:'img','aria-label':'Collection cadence in minutes over UTC time; dashed marks show the recorded target for linked intervals. '+$('cadenceNote').textContent});
const t0=Date.parse(a.timeline[0].assembled),t1=Date.parse(a.timeline.at(-1).assembled),targets=rows.map(r=>r.target).filter(v=>v!==null),max=Math.max(10,...targets,...samples.map(x=>x.linked_gap)),top=14,bottom=150,left=44,right=350;
const px=t=>left+(right-left)*(Date.parse(t)-t0)/Math.max(1,t1-t0),py=v=>bottom-(bottom-top)*v/max;
for(const v of [0,max/2,max]){svg.append(svgEl('line',{x1:left,x2:right,y1:py(v),y2:py(v),class:'chartGrid'}),svgEl('text',{x:left-5,y:py(v)+4,'text-anchor':'end',class:'chartText'},fmt(round(v))))}
let previous=null,priorTarget=null;
for(const [i,r] of a.timeline.entries()){if(r.linked_gap===null){previous=null;priorTarget=null;continue}const p=[px(r.assembled),py(r.linked_gap)],tv=rows[i].target;
if(previous)svg.append(svgEl('line',{x1:previous[0],y1:previous[1],x2:p[0],y2:p[1],class:'chartLine'}));
if(tv!==null){const y=py(tv);if(previous&&priorTarget===tv)svg.append(svgEl('line',{x1:previous[0],x2:p[0],y1:y,y2:y,class:'chartTarget'}));else svg.append(svgEl('line',{x1:Math.max(left,p[0]-5),x2:Math.min(right,p[0]+5),y1:y,y2:y,class:'chartTarget'}))}
svg.append(svgEl('circle',{cx:p[0],cy:p[1],r:2.5,class:'chartPoint'}));previous=p;priorTarget=tv}
for(const e of markers){const x=Math.max(left,Math.min(right,px(e.start)));const line=svgEl('line',{x1:x,x2:x,y1:top,y2:bottom,class:'chartEpoch','data-epoch':e.id});line.append(svgEl('title',{},e.id+' · '+e.label+' · '+e.start));svg.append(line)}
for(let i=1;i<a.timeline.length;i++){const r=a.timeline[i];if(r.revision===a.timeline[i-1].revision)continue;const x=px(r.assembled),line=svgEl('line',{x1:x,x2:x,y1:top,y2:bottom,class:'chartEpoch','data-revision':r.revision||'unknown'});line.append(svgEl('title',{},'Revision '+(r.revision||'unknown')));svg.append(line)}
const tick=t=>t.slice(5,16).replace('T',' ');
svg.append(svgEl('text',{x:left,y:175,class:'chartText'},tick(a.timeline[0].assembled)),svgEl('text',{x:right,y:175,'text-anchor':'end',class:'chartText'},tick(a.timeline.at(-1).assembled)));target.append(svg);
target.append(node('small','UTC · solid: observed linked intervals · dashed: recorded target · vertical: epoch or revision boundary.'));for(const e of markers)target.append(node('p',e.id+' · '+e.label+' · '+e.start))
}
function presentFreshnessGroup(a,element,ids){
const target=$(element);target.replaceChildren();const rows=Object.entries(a.sources).filter(([s])=>ids.includes(s));const max=Math.max(1,...rows.map(([,x])=>x.age_max.max||0));
if(!rows.length){target.append(node('p','No sources in this group selected.'));return}
for(const [s,x] of rows){const e=node('div');e.className='ageRow';const label=node('strong',s.toUpperCase());e.append(label);const track=node('div');track.className='ageTrack';const st=x.age_max;
if(st.n){const bar=node('span');bar.className='ageRange';bar.style.left='0%';bar.style.width=(100*st.max/max)+'%';const p95=node('span');p95.className='ageRange';p95.style.left='0%';p95.style.width=(100*st.p95/max)+'%';p95.style.opacity='1';const dot=node('span');dot.className='ageDot';dot.style.left=(100*st.median/max)+'%';track.append(bar,p95,dot)}
track.setAttribute('aria-hidden','true');e.append(track);const v=node('span',!st.n?'No age evidence':'Median '+ageValue(st.median)+' · P95 '+ageValue(st.p95)+' · max '+ageValue(st.max)+' · n='+st.n);v.className='ageLabel';e.append(v);target.append(e)}
if(rows.some(([,x])=>x.age_max.n))target.append(node('small','Scale: 0–'+ageValue(round(max))+' · dot: median · solid: P95 · pale: max.'))
}
export function presentFreshness(a){presentFreshnessGroup(a,'freshnessChart',['cbp','cbsa']);presentFreshnessGroup(a,'operatorAge',['dwt'])}
export function presentScenarios(a){
const target=$('scenarioSummary');target.replaceChildren();
for(const [s,x] of Object.entries(a.scenarios)){const e=node('div');e.className='scenarioRow';const count=x.recorded_attempts;const savings=count?x.hypothetical_removed_attempts+'/'+count+' attempts removed ('+pct(x.hypothetical_removed_attempts,count)+'%)':'No recorded attempts';e.append(node('strong',s.toUpperCase()),node('span',savings+' · '+x.skipped_non_unchanged_or_unknown+' skipped checks with change/unknown evidence · '+x.unknown_request_rows+' unknown request rows'));target.append(e)}
if(!target.children.length)target.append(node('p','No eligible primary sources selected.'));
}

export function presentTiming(a){
const rows=Object.entries(a.timing);
table('detectionStats',['Source / measure','n','Min','P10','Median','P90','P95','Max','Mode'],rows.flatMap(([s,x])=>[['Detection intervals',x.detection_intervals],['Update window width',x.window_widths],['Elapsed lower bound',x.elapsed_lower_bounds],['Elapsed upper bound',x.elapsed_upper_bounds]].map(([label,v])=>[s.toUpperCase()+' · '+label,v.n,v.min,v.p10,v.median,v.p90,v.p95,v.max,v.mode])));
table('phaseEvidence',['Source','UTC minute bin','Advanced / eligible','Rate','Excluded rows'],rows.flatMap(([s,x])=>x.phase.map(b=>[s.toUpperCase(),String(b.minute).padStart(2,'0')+'–'+String(b.minute+9).padStart(2,'0'),ratio(b.advanced,b.eligible),b.eligible?pct(b.advanced,b.eligible)+'%':'—',x.excluded])));
table('updateWindows',['Source','Old report check UTC','New report check UTC','Width min','Run / attempt'],rows.flatMap(([s,x])=>x.windows.slice(-100).reverse().map(w=>[s.toUpperCase(),w.from,w.through,w.width,w.run+' / '+fmt(w.attempt)])));
$('timingNote').textContent=rows.length?'Exclusions include initial checks and incompatible evidence; cached rows do not count as new checks.':'No primary source selected.';const observation=[],forecast=[],availability=[];
for(const [i,r] of a.imported_reports.entries()){
const label='Report '+(i+1);
for(const [s,x] of Object.entries(r.details?.sources||{})){
for(const [k,v] of Object.entries(x.categories))observation.push([label,s.toUpperCase(),k,v.n,v.min,v.p10,v.median,v.p90,v.p95,v.max]);
for(const [k,m] of Object.entries(x.forecast.models))forecast.push([label,s.toUpperCase(),k,x.forecast.train,x.forecast.holdout,m.evaluated,m.certain_coverage===null?'—':round(m.certain_coverage*100)+'%',m.median_width_minutes,x.forecast.selected||'Abstain']);
}
for(const [k,v] of Object.entries(r.availability))availability.push([label,k,v===null?'—':v+'%']);
}
table('observationStats',['Import','Source','Category','n','Min','P10','Median','P90','P95','Max'],observation);
table('forecastReports',['Import','Source','Model','Train','Holdout','Evaluated','Full coverage','Width min','Selected'],forecast);
table('availabilityReports',['Import','Category','Comparable time'],availability);
table('reportEvidence',['Import','Schema','Snapshots','First UTC','Last UTC','Linked intervals','Linked min','Run IDs'],a.imported_reports.map((r,i)=>['Report '+(i+1),r.schema,r.snapshots,r.first,r.last,r.linked,r.minutes,r.details?.run_ids?.length??null]));
}

export function presentLearn(l){
const root=$('learnCards'),detail=$('learnSources');root.replaceChildren();detail.replaceChildren();
$('learnScope').textContent=l.scope.captures+' captures / '+l.scope.linked+' linked · '+l.scope_gate;
for(const [label,r] of (l.freshness.source===l.efficiency.source&&l.freshness.action===l.efficiency.action?[['L1 / L2 · Freshness and efficiency',l.freshness]]:[['L1 · Data freshness',l.freshness],['L2 · Collection efficiency',l.efficiency]])){const c=node('article');c.className='learnCard';c.append(node('h3',label),node('strong',r.source?r.source.toUpperCase()+' · '+r.action:r.action),node('p',r.next));const m=l.sources.find(s=>s.source===r.source)?.metrics;if(m)c.append(node('small',m.advances+'/'+m.eligible+' advances/checks · '+m.recorded_attempts+' known attempts'));root.append(c)}
$('learnCombined').textContent=l.combined;$('learnLimit').textContent=l.limitations;
for(const s of l.sources.filter(s=>s.metrics.eligible||s.metrics.recorded_attempts||s.metrics.reports||s.source===l.scope.source)){const m=s.metrics,d=node('article');d.className='learnEvidence';d.append(node('h3',s.source.toUpperCase()),node('p',s.freshness.action+' / '+s.efficiency.action),node('p','Advances '+m.advances+'/'+m.eligible+' comparable checks; '+fmt(m.eligible_attempts)+' comparable attempts; '+(m.productivity===null?'productivity unavailable':m.productivity+'% advances per comparable attempt')+'. Total known attempts '+m.recorded_attempts+'; unknown rows '+m.unknown_rows+'; cached '+m.cache+'; unchanged comparable '+fmt(m.unchanged)+'.'));
if(m.detection?.n){const v=m.detection;d.append(node('p','Detection interval min/median/P10/P95: '+[v.min,v.median,v.p10,v.p95].map(fmt).join(' / ')+' min; n='+v.n+'. Not publication intervals.'))}
if(m.phase)d.append(node('p','Observed UTC minute bin '+m.phase.minute+'–'+(m.phase.minute+9)+': '+m.phase.advanced+'/'+m.phase.eligible+' advances/checks; sampling bias, not a recommended phase.'));
if(m.fallbacks||m.repeat)d.append(node('p','Fallbacks '+m.fallbacks+'/'+m.stage_samples+'; normalization failures '+m.normalization_failures+'; suspected repeats '+m.repeat+'.'));
if(m.removed>0)d.append(node('p','Scenario '+m.scenario_floor+'m: '+m.removed+'/'+m.scenario_attempts+' potentially removed attempts; '+m.skipped_changes+' skipped change/unknown checks; availability unverified.'));
if(m.reports)d.append(node('p','Supplied reports '+m.reports+'; matching IDs/dates '+m.matches+'. '+(m.model?'Train '+fmt(m.model.train)+'/12, holdout '+fmt(m.model.holdout)+'/6; thresholds '+(m.model.thresholds?'reported met':'not met')+'. ':'')+'Descriptive only.'));
detail.append(d)}
}
