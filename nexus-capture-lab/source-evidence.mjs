// Session-only owner-export consumer. Imported content is untrusted data.
// Parser source provenance is pinned by Git blob identity and checked in CI.
import {cbp,lane} from './cbp-parser.mjs?v=082';
import {object,crossing,words} from './cbp-parser-common.mjs?v=082';
export const PARSER='7c0465bda1ee554623bb24add5c2c2aac06f518c:ec10c20277bc2284468de1b21238e6438e0a75c1';
export const SOURCE_CAP=1048576, SOURCE_BUDGET=8*1048576, SOURCE_ROWS=512;
const enc=new TextEncoder(),size=x=>enc.encode(x).length,hex=(x,n)=>typeof x==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(x),stamp=x=>typeof x==='string'&&x.length<=32&&Number.isFinite(Date.parse(x));
const categories={standard:['passenger_vehicle_lanes','standard_lanes'],nexus:['passenger_vehicle_lanes','NEXUS_SENTRI_lanes'],ready:['passenger_vehicle_lanes','ready_lanes'],commercial:['commercial_vehicle_lanes','standard_lanes'],fast:['commercial_vehicle_lanes','FAST_lanes'],pedestrian:['pedestrian_lanes','standard_lanes']};
export function decodeBody(body){if(typeof body!=='string'||body.length>Math.ceil(SOURCE_CAP/3)*4||body.length%4||/[^A-Za-z0-9+/=]/.test(body))throw Error('body encoding');const binary=atob(body);if(binary.length>SOURCE_CAP||btoa(binary)!==body)throw Error('body bytes');return Uint8Array.from(binary,c=>c.charCodeAt(0))}
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
const permittedHeaders=['content-type','content-length','content-encoding','last-modified','date','etag','cache-control'];
function metadata(x){
 const m=x?.meta;if(!object(m)||m.schema!=='nexus-cbp-capture-v1'||!Number.isSafeInteger(m.sequence)||m.sequence<1||typeof m.run!=='string'||!/^\d{1,20}$/.test(m.run)||!hex(m.revision,40)||typeof m.parser!=='string'||!/^([a-f0-9]{40}:){1}[a-f0-9]{40}$/.test(m.parser)||!Number.isSafeInteger(m.bytes)||m.bytes<0||m.bytes>8000000||!['complete','oversize','sensitive_omitted','incomplete','not_read'].includes(m.capture)||!stamp(m.started_at)||!stamp(m.received_at)||!stamp(m.committed_at)||!stamp(m.snapshot_at)||Date.parse(m.received_at)<Date.parse(m.started_at)||Date.parse(m.committed_at)<Date.parse(m.received_at)||Date.parse(m.snapshot_at)>Date.parse(m.committed_at)||!Number.isFinite(m.duration_ms)||m.duration_ms<0||m.duration_ms>90000)throw Error('metadata');
 const headers={};for(const k of permittedHeaders){const value=m.headers?.[k];if(typeof value==='string'&&value.length<=256)headers[k]=value}
 return {schema:m.schema,sequence:m.sequence,run:m.run,revision:m.revision,parser:m.parser,bytes:m.bytes,capture:m.capture,encoding:m.encoding??null,fingerprint:m.fingerprint??null,started_at:m.started_at,received_at:m.received_at,committed_at:m.committed_at,snapshot_at:m.snapshot_at,duration_ms:m.duration_ms,status:Number.isInteger(m.status)&&m.status>=100&&m.status<=599?m.status:null,headers,transport:typeof m.transport==='string'?m.transport.slice(0,40):null,normalized_state:typeof m.normalized_state==='string'?m.normalized_state.slice(0,30):null,normalized_retrieved_at:stamp(m.normalized_retrieved_at)?m.normalized_retrieved_at:null};
}
export class SourceEvidence{
 constructor(entries=new Map(),bodies=new Map()){this.entries=entries;this.bodies=bodies}
 async ingest(bundle){if(bundle?.schema!=='nexus-source-evidence-v1'||bundle.source!=='cbp'||!Array.isArray(bundle.entries)||bundle.entries.length>32)throw Error('bundle schema');const entries=new Map(this.entries),bodies=new Map(this.bodies);
  for(const row of bundle.entries){const m=metadata(row),body=row.body??null;
   if(m.capture==='complete'){if(m.encoding!=='base64'||!hex(m.fingerprint,64)||body===null)throw Error('body identity');const bytes=decodeBody(body);if(bytes.length!==m.bytes||await digest(bytes)!==m.fingerprint)throw Error('fingerprint mismatch');const old=bodies.get(m.fingerprint);if(old!==undefined&&old!==body)throw Error('body conflict');bodies.set(m.fingerprint,body)}
   else if(body!==null||m.fingerprint!==null||m.encoding!==null)throw Error('omission identity');
   const normalized=row.normalized??null;if(normalized!==null&&(!object(normalized)||normalized.snapshot_at!==m.snapshot_at||!object(normalized.directions)||!object(normalized.source)||size(JSON.stringify(normalized))>65536))throw Error('normalized identity');
   const key=m.revision+':'+m.sequence,record={meta:m,normalized},old=entries.get(key);if(old&&JSON.stringify(old)!==JSON.stringify(record))throw Error('capture conflict');entries.set(key,record);
  }
  const bytes=[...bodies.values()].reduce((n,b)=>n+b.length,0)+[...entries.values()].reduce((n,b)=>n+size(JSON.stringify(b)),0);
  if(entries.size>SOURCE_ROWS||bytes>SOURCE_BUDGET)throw Error('private session cap');return new SourceEvidence(entries,bodies);
 }
 ordered(){return [...this.entries.entries()].sort((a,b)=>a[1].meta.committed_at.localeCompare(b[1].meta.committed_at)||a[1].meta.sequence-b[1].meta.sequence||a[0].localeCompare(b[0]))}
 exportOne(key){const r=this.entries.get(key);if(!r)return null;return {schema:'nexus-source-evidence-v1',source:'cbp',entries:[{...r,body:r.meta.fingerprint?this.bodies.get(r.meta.fingerprint):null}],next_after:null}}
 summary(){return {records:this.entries.size,distinct_bodies:this.bodies.size,metadata:this.ordered().map(([,r])=>r.meta),method:'Owner-imported evidence, body hash verified; provenance not independently authenticated by browser. Original body excluded from ordinary report.'}}
}
const ptr=s=>String(s).slice(0,120).replaceAll('~','~0').replaceAll('/','~1');
const type=x=>x===null?'null':Array.isArray(x)?'array':typeof x;
const short=x=>typeof x==='string'&&x.length>240?x.slice(0,240)+'…':typeof x==='object'&&x!==null?'['+type(x)+']':x??null;
const consumed=new Set(['/[]/port_name','/[]/crossing_name','/[]/date','/[]/time','/[]/hours','/[]/port_status','/[]/construction_notice','/[]/passenger_vehicle_lanes/maximum_lanes','/[]/commercial_vehicle_lanes/maximum_lanes',...Object.values(categories).flatMap(p=>['delay_minutes','operational_status','update_time','lanes_open'].map(k=>'/[]/'+p.join('/')+'/'+k))]);
function inventory(root){const stack=[[root,'',0]],paths=new Map();let visited=0,truncated=false;
 while(stack.length&&visited<100000){const [v,path,depth]=stack.pop();visited++;let item=paths.get(path);if(!item&&paths.size<2048){item={path:path||'/',types:{},count:0,mapped:consumed.has(path)||[...consumed].some(k=>k.startsWith(path+'/'))};paths.set(path,item)}if(item){item.count++;item.types[type(v)]=(item.types[type(v)]||0)+1}else truncated=true;
  if(v&&typeof v==='object'){if(depth>=24){truncated=true;continue}const keys=Object.keys(v);for(let i=keys.length-1;i>=0;i--){const k=keys[i];if(stack.length>=100000){truncated=true;break}stack.push([v[k],path+'/'+(Array.isArray(v)?'[]':ptr(k)),depth+1])}}}
 return {paths:[...paths.values()].sort((a,b)=>a.path.localeCompare(b.path)),visited,truncated:truncated||stack.length>0}
}
function positionalDiff(a,b){const stack=[[a,b,'',0]],changes=[];let count=0,visited=0,truncated=false;
 while(stack.length&&visited<100000){const [x,y,path,depth]=stack.pop();visited++;if(Object.is(x,y))continue;if(x&&y&&typeof x==='object'&&typeof y==='object'&&Array.isArray(x)===Array.isArray(y)&&depth<24){const keys=[...new Set([...Object.keys(x),...Object.keys(y)])];for(let i=keys.length-1;i>=0;i--){if(stack.length>=100000){truncated=true;break}const k=keys[i];stack.push([Object.hasOwn(x,k)?x[k]:undefined,Object.hasOwn(y,k)?y[k]:undefined,path+'/'+ptr(k),depth+1])}continue}count++;if(changes.length<128)changes.push({path:path||'/',before:short(x),after:short(y),before_type:type(x),after_type:type(y)})}
 return {changed_paths:count,changes,visited,truncated:truncated||stack.length>0||count>changes.length,method:'Positional JSON path comparison; array reorder is not a provider observation advance.'};
}
function parseRaw(store,r){if(!r?.meta.fingerprint)return null;const body=store.bodies.get(r.meta.fingerprint);if(body===undefined)return null;return new TextDecoder().decode(decodeBody(body))}
export function analyzeSource(store,key){
 const r=store.entries.get(key);if(!r)return null;const text=parseRaw(store,r),result={meta:r.meta,parser_match:r.meta.parser===PARSER,normalized_association:!!r.normalized,mapping:[],limitations:'Original provider response is owner-imported, untrusted data. Diagnostic parser replay applies only to exact parser identity; does not alter collection or eligibility.'};
 if(text===null)return {...result,status:r.meta.capture};let raw;try{raw=JSON.parse(text)}catch{return {...result,status:'malformed_json'}}
 result.inventory=inventory(raw);if(!Array.isArray(raw))return {...result,status:'unexpected_top_level'};
 let replay=null;if(result.parser_match){try{replay=cbp(text);result.status='replayed'}catch{result.status='parser_rejected'}}else result.status='parser_revision_unknown';
 result.replay=replay;result.projection_matches=replay&&r.normalized&&r.meta.normalized_state==='ok'?JSON.stringify(replay)===JSON.stringify(r.normalized.directions):null;
 let total=0,unrecognized=0,other=0;for(const [index,p] of raw.entries()){if(!object(p)){unrecognized++;continue}let name,port;try{name=words(p.port_name);port=crossing(p.crossing_name)}catch{unrecognized++;continue}if(name!=='detroit'){other++;continue}if(!port){unrecognized++;continue}total++;if(result.mapping.length>=64)continue;
  const fields={};for(const [cat,[group,field]] of Object.entries(categories)){const x=p[group]?.[field];let normalized=null,rejected=false;if(result.parser_match){try{normalized=lane(x,p)}catch{rejected=true}}fields[cat]={path:'/'+index+'/'+group+'/'+field,original:{date:short(p.date),time:short(p.time),update_time:short(x?.update_time),delay_minutes:short(x?.delay_minutes),operational_status:short(x?.operational_status),lanes_open:short(x?.lanes_open)},normalized,rejected,selected:replay?.[port]?.[cat]??null}}
  result.mapping.push({index,port,original_crossing:short(p.crossing_name),selected_projection:!!replay?.[port],fields});
 }
 result.record_counts={total:raw.length,detroit_recognized:total,other_ports:other,unrecognized,omitted_mappings:Math.max(0,total-result.mapping.length)};
 const ordered=store.ordered(),i=ordered.findIndex(([k])=>k===key),previous=i>0?ordered[i-1][1]:null,prior=parseRaw(store,previous);if(prior!==null){try{const p=JSON.parse(prior);result.previous={sequence:previous.meta.sequence,revision:previous.meta.revision,fingerprint_equal:previous.meta.fingerprint===r.meta.fingerprint,...positionalDiff(p,raw)}}catch{result.previous={sequence:previous.meta.sequence,status:'malformed_previous'}}}
 return result;
}
