"""Bounded offline correlation, no network. Input: from/to UTC; decisions
[{request_id,version,scheduled_at,dispatch_at?,reason}], cpu [{request_id,
version,at,cpu_ms,outcome}], runs [{id,run_attempt,event,created_at,head_sha,
head_branch,workflow_id}]. Project existing logs and native platform events
by request identity; supply complete run history for interval. 15-second
unique temporal matches are proxies, not causal proof."""
import argparse,json,math,re
from datetime import datetime
from pathlib import Path
CAP=4096
def clock(s):
    d=datetime.fromisoformat(s.replace('Z','+00:00'))
    if d.tzinfo is None: raise ValueError('timezone')
    return d.timestamp()
def rows(d,k):
    x=d[k]
    if not isinstance(x,list) or len(x)>CAP: raise ValueError('cap')
    return x
def key(r):
    a,b=r['request_id'],r['version']
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,128}',a) or not re.fullmatch(r'[A-Za-z0-9_-]{1,80}',b): raise ValueError('identity')
    return a,b
def unique(xs,k):
    out={};bad=set()
    for x in xs:
        a=k(x)
        if a in out and out[a]!=x: bad.add(a)
        else: out[a]=x
    return {a:x for a,x in out.items() if a not in bad},bad
def summarize(d):
    lo,hi=clock(d['from']),clock(d['to'])
    if not 0<=hi-lo<=30*86400: raise ValueError('scope')
    ds,db=unique(rows(d,'decisions'),key);cs,cb=unique(rows(d,'cpu'),key)
    rs,rb=unique(rows(d,'runs'),lambda r:(str(r['id']),r['run_attempt']))
    runs={k:r for k,r in rs.items() if r['workflow_id']==422950649 and r['head_branch']=='main' and re.fullmatch(r'[a-f0-9]{40}',r['head_sha']) and lo<=clock(r['created_at'])<=hi}
    dispatch={k:r for k,r in ds.items() if r['reason']=='dispatch_requested' and lo<=clock(r['scheduled_at'])<=hi}
    times={k:clock(r.get('dispatch_at') or r['scheduled_at']) for k,r in dispatch.items()}
    rt={k:clock(r['created_at']) for k,r in runs.items() if r['event']=='workflow_dispatch' and k[1]==1}
    edges={k:[rk for rk,t2 in rt.items() if 0<=t2-t<=15] for k,t in times.items()}
    incoming={}
    for matches in edges.values():
        for k in matches: incoming[k]=incoming.get(k,0)+1
    matched={k:v[0] for k,v in edges.items() if len(v)==1 and incoming[v[0]]==1 and lo<=times[k]<=hi-15}
    ambiguous=sum(bool(v) and k not in matched for k,v in edges.items())+len(db)+len(rb)
    cp=[];failures=sum(r.get('outcome')=='exceededCpu' for r in cs.values() if lo<=clock(r['at'])<=hi)
    for k in dispatch:
        r=cs.get(k)
        if not r or not lo<=clock(r['at'])<=hi: continue
        n=r.get('cpu_ms')
        if type(n) in (int,float) and math.isfinite(n) and 0<=n<=600000: cp.append(n)
    cp.sort()
    def q(p):
        if not cp:return None
        i=(len(cp)-1)*p;j=math.floor(i)
        return round(cp[j]+(cp[math.ceil(i)]-cp[j])*(i-j),2)
    return dict(schema='nexus-recovery-summary-v1',**{'from':d['from'],'to':d['to']},matched=len(matched),native=sum(r['event']=='schedule' for r in runs.values()),unattributed=sum(r['event']=='workflow_dispatch' and k not in matched.values() for k,r in runs.items()),ambiguous=min(CAP,ambiguous),unmatched=sum(not v for v in edges.values()),cpu_n=len(cp),cpu_failures=failures,median=q(.5),p95=q(.95),max=max(cp) if cp else None)
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('input',type=Path);a=p.parse_args()
    if a.input.stat().st_size>8*1024*1024: raise SystemExit('input cap')
    print(json.dumps(summarize(json.loads(a.input.read_text())),separators=(',',':'),allow_nan=False))
