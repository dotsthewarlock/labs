import {T,gap,stats} from './evidence.mjs?v=061';
export const isNative=r=>r?.origin==='nexus-n1';
export const basis=r=>isNative(r)?'native_commit':'verified_publication';
export const basisLabel=b=>b==='native_commit'?'Native commit':'Verified publication';
export function nativeClock(r){
 const c=T(r?.commit_completed);
 return isNative(r)&&Number.isSafeInteger(r.evidence_sequence)&&r.evidence_sequence>0&&c&&T(r.assembled)&&gap(r.assembled,c)>=0?c:null;
}
export function publicationRecord(r,p){
 if(!p||typeof p.verified!=='boolean'||!T(p.checked)||!T(r.assembled)||gap(r.assembled,p.checked)<0)return null;
 if(isNative(r)&&(!(p.revision===r.revision&&p.snapshot===r.assembled)||!nativeClock(r)||gap(nativeClock(r),p.checked)<0))return null;
 return p;
}
export function evidenceClock(r,p){
 if(isNative(r)){const checked=nativeClock(r);return checked?{checked,basis:'native_commit'}:null}
 const q=publicationRecord(r,p);
 return q?.verified===true&&q.revision===r.revision&&q.snapshot===r.assembled?{checked:q.checked,basis:'verified_publication'}:null;
}
export function clockContinuity(a,b){
 if(isNative(a)!==isNative(b))return false;
 if(!isNative(a))return true;
 const x=nativeClock(a),y=nativeClock(b);
 return !!x&&!!y&&b.evidence_sequence===a.evidence_sequence+1&&gap(x,y)>0;
}
export function publicationSummary(rows,pubs){
 let legacy=0,paired=0,verified=0,native=0,nativePaired=0,nativeVerified=0,nativeInvalid=0;
 const latencies=[];
 for(const r of rows){const p=publicationRecord(r,pubs.get(r.id));
  if(isNative(r)){native++;if(!nativeClock(r))nativeInvalid++;if(p){nativePaired++;if(p.verified)nativeVerified++}continue}
  legacy++;if(p){paired++;if(p.verified)verified++;latencies.push(p.latency)}
 }
 const out={paired,verified,missing:legacy-paired,latency_minutes:stats(latencies)};
 if(native)Object.assign(out,{legacy_captures:legacy,native_captures:native,native_commits:native-nativeInvalid,native_commit_unknown:nativeInvalid,native_delivery:{paired:nativePaired,verified:nativeVerified,not_verified:nativePaired-nativeVerified,unmeasured:native-nativePaired}});
 return out;
}
export function publicationText(p,captures){
 if(!captures)return 'No selected evidence';
 const native=p.native_captures||0,legacy=p.legacy_captures??captures,parts=[];
 if(native){const d=p.native_delivery;parts.push(p.native_commits+' native commits recorded');if(p.native_commit_unknown)parts.push(p.native_commit_unknown+' commit clocks unknown');parts.push(d.paired?'Native independent delivery: '+d.verified+'/'+d.paired+' checks verified · '+d.not_verified+' not verified · '+d.unmeasured+' unmeasured':'Independent delivery verification: not measured')}
 if(legacy)parts.push((native?'Legacy: ':'')+p.verified+'/'+legacy+' independently verified · '+(p.paired-p.verified)+' not verified · '+p.missing+' missing');
 return parts.join(' · ');
}
// Exact category clocks. Absent category in a valid direction is not delivered;
// invalid/future reported timestamps remain uncertain.
export function nativeLifetime(r,x,k,clock,span,threshold=20){
 if(!clock||clock.basis!=='native_commit'||!Number.isFinite(span)||span<0||!x)return null;
 if(['failed','retained'].includes(x.state))return [0,0];
 if(!['fetched','cached'].includes(x.state))return null;
 const raw=x.native_clocks?.[k];if(!raw||!Array.isArray(raw.timestamps)||!Number.isInteger(raw.uncertain)||raw.uncertain<0)return null;
 const lag=gap(r.assembled,clock.checked),retr=gap(x.retrieved,clock.checked);
 if(!x.retrieved||lag===null||retr===null||lag<0||retr<0||gap(x.retrieved,r.assembled)<0)return null;
 const cap=Math.max(0,Math.min(span,threshold-lag,threshold-retr));
 if(!cap)return [0,0];
 const times=raw.timestamps.filter(at=>T(at)&&gap(at,r.assembled)>=0).map(at=>Math.max(0,Math.min(cap,threshold-gap(at,clock.checked)))).sort((a,b)=>b-a);
 const need=k==='operator'?1:2,unknown=raw.uncertain+raw.timestamps.length-times.length;
 if(times.length<need)return times.length+unknown<need?[0,0]:null;
 const lo=times[need-1],upper=[...times,...Array(unknown).fill(cap)].sort((a,b)=>b-a)[need-1];
 return [lo,upper];
}

// Capture-based freshness uses the same native clock and coverage contract, inclusive at the exact threshold.
export function nativeFreshness(r,x,k,clock,threshold=20){
 if(!clock||clock.basis!=='native_commit'||!T(clock.checked)||!x)return null;
 if(['failed','retained'].includes(x.state))return false;
 if(!['fetched','cached'].includes(x.state))return null;
 const raw=x.native_clocks?.[k];if(!raw||!Array.isArray(raw.timestamps)||!Number.isInteger(raw.uncertain)||raw.uncertain<0)return null;
 const lag=gap(r.assembled,clock.checked),retr=gap(x.retrieved,clock.checked);
 if(!x.retrieved||lag===null||retr===null||lag<0||retr<0||gap(x.retrieved,r.assembled)<0)return null;
 if(lag>threshold||retr>threshold)return false;
 const times=raw.timestamps.filter(at=>T(at)&&gap(at,r.assembled)>=0),need=k==='operator'?1:2,known=times.filter(at=>gap(at,clock.checked)<=threshold).length,unknown=raw.uncertain+raw.timestamps.length-times.length;
 return known>=need?true:known+unknown<need?false:null;
}
