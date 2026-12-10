import {O,I,T,id,rev,gap,normalize,stats} from './evidence.mjs?v=031';
export const ARCHIVE_CAP=6144, ARCHIVE_BYTES=64*1024*1024, ARCHIVE_PART_BYTES=8*1024*1024;
const archiveKey=r=>r.run+':'+r.attempt;
const archiveJSON=x=>JSON.stringify(x);
const archiveSize=x=>new TextEncoder().encode(archiveJSON(x)).length;
function archiveMeta(x,kind,run,attempt,revision){
 if(!O(x)||!id(x.id)||x.name!=='nexus-'+kind+'-'+run+'-'+attempt||x.revision!==revision)throw Error('artifact identity');
 return {id:x.id,name:x.name,revision};
}
const archiveReasonList=['insufficient_structure','no_matching_crossing','invalid_timestamp','duplicate_conflict','mixed_rejections','other'];
function archiveReasons(c){
 const a={};for(const [i,x] of (c?.sources?.cbsa?.path||[]).entries())if(x.reason)a[i]=x.reason;return a;
}
function archiveCore(c){if(!c)return null;const a=JSON.parse(archiveJSON(c));for(const s of Object.values(a.sources))for(const p of s.path)delete p.reason;return a}
function archiveEnrich(a,b){
 const c=JSON.parse(archiveJSON(a)),ar=archiveReasons(a),br=archiveReasons(b);
 for(const [i,r] of Object.entries(br)){if(ar[i]&&ar[i]!==r)throw Error('reason conflict');c.sources.cbsa.path[i].reason=r;}return c;
}
export function parseArchive(d,bytes,now){
 if(!O(d)||d.schema!=='nexus-capture-archive-day-v1'||typeof d.day!=='string'||T(d.day+'T00:00:00Z')?.slice(0,10)!==d.day||!T(now)||!I(bytes,ARCHIVE_PART_BYTES)||!Array.isArray(d.entries)||d.entries.length>512)throw Error('partition');
 const end=Date.parse(now),start=end-30*86400000,seen=new Set(),rows=[];
 for(const x of d.entries){
  if(!O(x)||!id(x.run_id)||!I(x.attempt,999999)||!rev(x.revision)||!T(x.snapshot_at))throw Error('identity');
  const run=x.run_id,attempt=x.attempt,revision=x.revision,assembled=T(x.snapshot_at),key=run+':'+attempt;
  if(assembled.slice(0,10)!==d.day||Date.parse(assembled)<start||Date.parse(assembled)>end||seen.has(key))throw Error('date or duplicate');seen.add(key);
  const sa=x.snapshot_artifact?archiveMeta(x.snapshot_artifact,'snapshot',run,attempt,revision):null,da=x.diagnostics_artifact?archiveMeta(x.diagnostics_artifact,'diagnostics',run,attempt,revision):null;
  if(!sa&&!da)throw Error('artifact missing');
  const c=x.collection?normalize(x.collection,archiveSize(x.collection)):null,p=x.publication?normalize(x.publication,archiveSize(x.publication)):null;
  if(!!c!==!!da||c&&(c.kind!=='collection'||c.id!==run||c.revision!==revision||c.assembled!==assembled))throw Error('collection identity');
  if(p&&(!c||p.kind!=='publication'||p.id!==run||p.revision!==revision||p.snapshot!==assembled||gap(assembled,p.checked)<0))throw Error('publication identity');
  const previous=x.previous_snapshot_at==null?null:T(x.previous_snapshot_at);
  if(x.previous_snapshot_at!=null&&(!previous||gap(previous,assembled)<=0)||c&&previous!==c.previous)throw Error('link');
  if(!Array.isArray(x.observations)||x.observations.length>23||!sa&&x.observations.length)throw Error('observations');
  const obs={};
  for(const o of x.observations){
   const at=T(o?.at),source=o?.source;
   const valid=source==='dwt'?['ca','us'].includes(o.crossing)&&o.category==='observation':['cbp','cbsa'].includes(source)&&['ambassador','tunnel','gordie'].includes(o.crossing)&&(source==='cbsa'?['standard','commercial']:['standard','nexus','ready','commercial','fast']).includes(o.category);
   if(!valid||!at||gap(at,assembled)<0)throw Error('coordinate');
   const k=source+'.'+o.crossing+'.'+o.category;if(k in obs)throw Error('duplicate clock');obs[k]=at;
  }
  if(c)for(const [i,a] of (x.collection.sources?.cbsa?.retrieval_path||[]).entries()){if(a.transport==='ok'&&['invalid_payload','other'].includes(a.normalization)&&archiveReasonList.includes(a.normalization_reason)&&c.sources.cbsa?.path[i])c.sources.cbsa.path[i].reason=a.normalization_reason;}
  const attribution=c?.trigger==='schedule'?'native':c?.trigger==='workflow_dispatch'?'dispatch_unknown':'unknown';
  rows.push({run,attempt,revision,assembled,previous,collection:c,publication:p,snapshot:sa,diagnostics:da,observations:obs,attribution});
 }
 return {day:d.day,rows,bytes};
}
export function mergeArchive(live,days,now){
 const end=Date.parse(now),cutoff=end-30*86400000,liveMap=new Map(live.map(e=>[e.collection.id+':'+e.attempt,e])),merged=new Map(liveMap),accepted=[],bad=new Set(),seen=new Map();
 for(const d of days.values())for(const r of d.rows){if(Date.parse(r.assembled)<cutoff||Date.parse(r.assembled)>end)continue;const k=archiveKey(r);if(seen.has(k)&&archiveJSON(seen.get(k))!==archiveJSON(r))bad.add(k);else seen.set(k,r);}
 for(const [k,r] of seen){if(bad.has(k))continue;const e=liveMap.get(k);
  if(e){if(r.revision!==e.collection.revision||r.assembled!==e.collection.assembled||r.previous!==e.collection.previous||r.collection&&archiveJSON(archiveCore(r.collection))!==archiveJSON(archiveCore(e.collection))||r.publication&&e.publication&&archiveJSON(r.publication)!==archiveJSON(e.publication)){bad.add(k);continue}
   if(r.collection){try{merged.set(k,{...e,collection:archiveEnrich(e.collection,r.collection),publication:e.publication||r.publication})}catch{bad.add(k);continue}}
  }else if(r.collection)merged.set(k,{attempt:r.attempt,collection:r.collection,publication:r.publication});
  accepted.push(r);
 }
 return {rows:[...merged.values()].sort((a,b)=>a.collection.assembled.localeCompare(b.collection.assembled)||a.collection.id.localeCompare(b.collection.id)),archive:accepted,conflicts:bad.size};
}
export function archiveSummary(merged,selected,scope,days){
 const chosen=new Set(selected.map(r=>r.id)),records=merged.archive.filter(r=>(!scope.revision||scope.revision===r.revision)&&(!scope.from||scope.from<=r.assembled.slice(0,10))&&(!scope.to||scope.to>=r.assembled.slice(0,10))&&(!scope.trigger||scope.trigger===r.collection?.trigger)&&(!scope.outcome||chosen.has(archiveKey(r))));
 const groups={};
 for(const r of records){const g=groups[r.revision]??={snapshots:0,diagnostics:0,snapshot_only:0,paired:0,observations:0,attribution:{},reasons:{},ages:{}};
  g.snapshots+=Number(!!r.snapshot);g.diagnostics+=Number(!!r.diagnostics);g.snapshot_only+=Number(!!r.snapshot&&!r.diagnostics);g.paired+=Number(!!r.snapshot&&!!r.diagnostics);g.attribution[r.attribution]=(g.attribution[r.attribution]||0)+1;
  for(const [k,at] of Object.entries(r.observations)){const [source,,cat]=k.split('.');if(scope.source&&scope.source!==source)continue;g.observations++;(g.ages[source+'.'+cat]??=[]).push(gap(at,r.assembled));}
  if(!scope.source||scope.source==='cbsa')for(const reason of Object.values(archiveReasons(r.collection)))g.reasons[reason]=(g.reasons[reason]||0)+1;
 }
 for(const g of Object.values(groups))g.ages=Object.fromEntries(Object.entries(g.ages).map(([k,a])=>[k,stats(a)]));
 return {schema:'nexus-capture-archive-summary-v1',loaded_days:[...days.keys()].sort(),selected_records:records.length,conflicts:merged.conflicts,partitions:groups,method:'Imported identities are internally checked, not authenticated by the browser. Snapshot-only records never enter diagnostic request or publication denominators. Recorded observation ages are descriptive. Use maintained revision-partitioned replay for snapshot availability.'};
}
