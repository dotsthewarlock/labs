"""Prepare bounded daily Nexus archive imports from explicitly selected downloaded artifacts.

No network or credentials. Input manifest entries contain snapshot/diagnostics objects
with GitHub artifact metadata and a local zip path. Never extract archive members.
Existing Nexus snapshot replay remains the source of assembly-proxy availability.
"""
import argparse, hashlib, json, re, zipfile
from pathlib import Path
from datetime import datetime, timezone, timedelta

MAX_ZIP=1024*1024
MAX_MEMBER=256*1024
MAX_SIDE=16384
MAX_DAY=8*1024*1024
MAX_SESSION=64*1024*1024
SOURCES=('cbp','cbsa','dwt','ontario511','ontario511_alerts','ontario511_road_conditions','ontario511_construction','cbsa_hours')
CATS=('standard','nexus','ready','commercial','fast')
REASONS=('insufficient_structure','no_matching_crossing','invalid_timestamp','duplicate_conflict','mixed_rejections','other')
def clock(x):
    if not isinstance(x,str): raise ValueError('timestamp')
    d=datetime.fromisoformat(x.replace('Z','+00:00'))
    if d.tzinfo is None: raise ValueError('timezone')
    return d.astimezone(timezone.utc)
def obj(x): return x if isinstance(x,dict) else {}
def pick(x,keys): return {k:x[k] for k in keys if k in x}
def enc(x): return json.dumps(x,separators=(',',':'),allow_nan=False).encode()+b'\n'
def read_artifact(spec,kind):
    m=spec['metadata']; name=m['name']
    match=re.fullmatch(r'nexus-'+kind+r'-(\d{1,20})-([1-9]\d{0,5})',name)
    if not match or m.get('expired') is not False: raise ValueError('artifact name or expiry')
    run,attempt=match.group(1),int(match.group(2)); wr=m['workflow_run']; revision=wr['head_sha']
    if str(wr['id'])!=run or not re.fullmatch(r'[a-f0-9]{40}',revision) or not re.fullmatch(r'\d{1,20}',str(m['id'])): raise ValueError('artifact provenance')
    path=Path(spec['path']); size=path.stat().st_size
    if size>MAX_ZIP or size!=m['size_in_bytes']: raise ValueError('artifact byte count')
    raw=path.read_bytes()
    if m.get('digest') and 'sha256:'+hashlib.sha256(raw).hexdigest()!=m['digest']: raise ValueError('digest mismatch')
    with zipfile.ZipFile(path) as z:
        allowed={'live.json'} if kind=='snapshot' else {'nexus-collection-diagnostics.json','nexus-publication-diagnostics.json'}
        names=z.namelist()
        if len(names)!=len(set(names)) or set(names)-allowed: raise ValueError('unexpected members')
        out={}
        for n in names:
            inf=z.getinfo(n)
            if inf.file_size>(MAX_MEMBER if kind=='snapshot' else MAX_SIDE): raise ValueError('member size')
            out[n]=json.loads(z.read(n))
    return run,attempt,revision,{'id':str(m['id']),'name':name,'revision':revision},out
def sanitize_collection(c):
    # Collector diagnostics are already an allowlisted contract. Keep only the
    # fields consumed by Capture Lab and the existing bounded reason enum.
    r=pick(c,('schema','run_id','revision','trigger','assembled_at','started_at','previous_snapshot_at','configured_interval_minutes','duration_ms'))
    r['sources']={}
    for s in SOURCES:
        a=obj(obj(c.get('sources')).get(s))
        if not a: continue
        b=pick(a,('state','retrieved_at','last_success_at','min_check_minutes','request_count','change','timestamped_recent','timestamped_historical','timestamped_unavailable'))
        if 'attempts' in a: b['attempts']=[pick(obj(x),('outcome','duration_ms')) for x in a['attempts'][:3]]
        if 'observation_age_minutes' in a: b['observation_age_minutes']=pick(obj(a['observation_age_minutes']),('n','min','max'))
        if 'comparison' in a: b['comparison']=pick(obj(a['comparison']),('previous_successful_check_at','gap_minutes','matched','advanced','regressed','missing','new'))
        if 'inspection_coverage' in a: b['inspection_coverage']={k:pick(obj(a['inspection_coverage'][k]),('current','comparable')) for k in CATS if k in a['inspection_coverage']}
        if s=='cbsa' and 'retrieval_path' in a:
            b['retrieval_path']=[]
            for x in a['retrieval_path'][:2]:
                v=pick(obj(x),('endpoint','transport','normalization','duration_ms','fallback_reason'))
                if x.get('normalization_reason') in REASONS: v['normalization_reason']=x['normalization_reason']
                b['retrieval_path'].append(v)
        r['sources'][s]=b
    if len(enc(r))>MAX_SIDE: raise ValueError('diagnostic size')
    return r
def observation_clocks(s,assembled):
    out=[]
    def add(source,crossing,category,at):
        if at is None: return
        try: t=clock(at)
        except (ValueError,TypeError): return
        if t<=clock(assembled): out.append(dict(source=source,crossing=crossing,category=category,at=t.isoformat().replace('+00:00','Z')))
    for source,side,cats in (('cbp','us',CATS),('cbsa','ca',('standard','commercial'))):
        for crossing in ('ambassador','tunnel','gordie'):
            port=obj(obj(obj(s.get('directions')).get(side)).get(crossing))
            for cat in cats:
                a=obj(port.get(cat)); n=a.get('minutes')
                if a.get('status')=='reported' and type(n) is int and 0<=n<=720: add(source,crossing,cat,a.get('observation_at'))
    for side in ('ca','us'):
        a=obj(obj(obj(s.get('supplemental')).get('dwt')).get(side))
        counts=obj(a.get('lane_counts'))
        if any(type(counts.get(k)) is int and 0<=counts[k]<=20 for k in ('car','nexus','truck')) or isinstance(a.get('travel_time_category'),str):
            add('dwt',side,'observation',a.get('observation_at'))
    return out
def prepare(spec):
    sa=read_artifact(spec['snapshot'],'snapshot') if spec.get('snapshot') else None
    da=read_artifact(spec['diagnostics'],'diagnostics') if spec.get('diagnostics') else None
    if not sa and not da: raise ValueError('no artifacts')
    run,attempt,revision=(sa or da)[:3]
    if sa and da and sa[:3]!=da[:3]: raise ValueError('artifact pair mismatch')
    c=da[4].get('nexus-collection-diagnostics.json') if da else None
    p=da[4].get('nexus-publication-diagnostics.json') if da else None
    s=sa[4].get('live.json') if sa else None
    if sa and (not s or s.get('schema')!='nexus-live-v2' or obj(s.get('collection')).get('run_id')!=run): raise ValueError('snapshot identity')
    if da and (not c or c.get('schema')!='nexus-capture-diagnostics-v1' or c.get('run_id')!=run or c.get('revision')!=revision): raise ValueError('collection identity')
    assembled=s['generated_at'] if s else c['assembled_at'];previous=obj(s.get('collection')).get('previous_snapshot_at') if s else c.get('previous_snapshot_at')
    if c and (clock(c['assembled_at'])!=clock(assembled) or c.get('previous_snapshot_at')!=previous): raise ValueError('snapshot/diagnostic mismatch')
    if previous is not None and clock(previous)>=clock(assembled): raise ValueError('invalid link')
    if p:
        if p.get('schema')!='nexus-publication-diagnostics-v1' or p.get('run_id')!=run or p.get('revision')!=revision or clock(p['snapshot_at'])!=clock(assembled) or clock(p['checked_at'])<clock(assembled): raise ValueError('publication identity')
        p=pick(p,('schema','run_id','revision','snapshot_at','checked_at','verified','attempts','assembly_to_verified_minutes'))
    return dict(run_id=run,attempt=attempt,revision=revision,snapshot_at=clock(assembled).isoformat().replace('+00:00','Z'),previous_snapshot_at=previous,snapshot_artifact=sa[3] if sa else None,diagnostics_artifact=da[3] if da else None,collection=sanitize_collection(c) if c else None,publication=p,observations=observation_clocks(s,assembled) if s else [])
def pack(manifest,out,now):
    if not isinstance(manifest,list) or len(manifest)>6144: raise ValueError('manifest cap')
    rows={}; seen=set()
    for spec in manifest:
        r=prepare(spec); t=clock(r['snapshot_at']); k=(r['run_id'],r['attempt'])
        if k in seen or not now-timedelta(days=30)<=t<=now: raise ValueError('duplicate or outside retention')
        seen.add(k); day=t.date().isoformat(); rows.setdefault(day,[]).append(r)
    files={}
    for day,entries in rows.items():
        if len(entries)>512: raise ValueError('daily cap')
        b=enc(dict(schema='nexus-capture-archive-day-v1',day=day,entries=sorted(entries,key=lambda x:(x['snapshot_at'],x['run_id'],x['attempt']))))
        if len(b)>MAX_DAY: raise ValueError('daily byte cap')
        files[day+'.json']=b
    if sum(map(len,files.values()))>MAX_SESSION: raise ValueError('session byte cap')
    out.mkdir(parents=True,exist_ok=True)
    if any((out/k).exists() for k in files): raise ValueError('existing partition; use new output directory')
    for k,v in files.items(): (out/k).write_bytes(v)
    return len(seen),len(files)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('manifest',type=Path);p.add_argument('output',type=Path)
    a=p.parse_args();print('records, days:',pack(json.loads(a.manifest.read_text()),a.output,datetime.now(timezone.utc)))
