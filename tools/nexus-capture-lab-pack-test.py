"""Synthetic archive packer tests; no external requests."""
import importlib.util, json, hashlib, tempfile, zipfile
from datetime import datetime, timezone
from pathlib import Path
spec=importlib.util.spec_from_file_location('packer',Path(__file__).with_name('nexus-capture-lab-pack.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);rev='a'*40;t='2026-12-09T00:00:00Z';now=datetime(2026,12,9,1,tzinfo=timezone.utc)
    def artifact(kind,id,run,docs):
        p=root/(kind+str(id)+'.zip')
        with zipfile.ZipFile(p,'w') as z:
            for k,v in docs.items():z.writestr(k,json.dumps(v))
        return {'path':str(p),'metadata':{'name':f'nexus-{kind}-{run}-1','id':id,'expired':False,'size_in_bytes':p.stat().st_size,'digest':'sha256:'+hashlib.sha256(p.read_bytes()).hexdigest(),'workflow_run':{'id':int(run),'head_sha':rev}}}
    s={'schema':'nexus-live-v2','generated_at':t,'collection':{'run_id':'9','previous_snapshot_at':None},'directions':{'ca':{'tunnel':{'standard':{'status':'reported','minutes':5,'observation_at':'2026-12-08T23:55:00Z'},'notice':'DO NOT EXPORT'}}}}
    c={'schema':'nexus-capture-diagnostics-v1','run_id':'9','revision':rev,'assembled_at':t,'previous_snapshot_at':None,'trigger':'workflow_dispatch','sources':{'cbsa':{'state':'fetched','retrieval_path':[{'endpoint':'csv','transport':'ok','normalization':'invalid_payload','normalization_reason':'insufficient_structure'}],'url':'DO NOT EXPORT'}}}
    sa=artifact('snapshot',1,'9',{'live.json':s});da=artifact('diagnostics',2,'9',{'nexus-collection-diagnostics.json':c})
    pair={'snapshot':sa,'diagnostics':da};r=m.prepare(pair)
    assert r['observations'][0]['at']=='2026-12-08T23:55:00Z'
    assert r['collection']['sources']['cbsa']['retrieval_path'][0]['normalization_reason']=='insufficient_structure'
    assert 'DO NOT EXPORT' not in json.dumps(r)
    dwt={'supplemental':{'dwt':{'ca':{'observation_at':t,'lane_counts':{}},'us':{'observation_at':t,'lane_counts':{'car':2}}}}}
    assert m.observation_clocks(dwt,t)==[dict(source='dwt',crossing='us',category='observation',at=t)]
    assert m.pack([pair],root/'out',now)==(1,1)
    assert json.loads((root/'out/2026-12-09.json').read_text())['entries']==[r]
    assert m.prepare({'snapshot':sa})['collection'] is None
    def rejected(fn):
        try:fn()
        except (ValueError,KeyError):return
        raise AssertionError('expected rejection')
    rejected(lambda:m.pack([pair,pair],root/'dupe',now))
    wrong=artifact('snapshot',3,'10',{'live.json':s});rejected(lambda:m.prepare({'snapshot':wrong,'diagnostics':da}))
    altered=json.loads(json.dumps(sa));altered['metadata']['digest']='sha256:'+'0'*64;rejected(lambda:m.prepare({'snapshot':altered}))
    bad=artifact('snapshot',4,'9',{'live.json':s,'../unexpected':{}});rejected(lambda:m.prepare({'snapshot':bad}))
    rejected(lambda:m.pack([pair],root/'expired',datetime(2027,2,1,tzinfo=timezone.utc)))
print('PASS artifact identity, hash, bounded ZIP, exact clocks, reason preservation, privacy and expiry')
