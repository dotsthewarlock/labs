import importlib.util,pathlib,unittest
p=pathlib.Path(__file__).with_name('nexus-recovery-correlation.py')
spec=importlib.util.spec_from_file_location('correlation',p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Test(unittest.TestCase):
 def test_match(self):
    d={'from':'2026-12-09T00:00:00Z','to':'2026-12-09T00:10:00Z','decisions':[{'request_id':'a','version':'v','scheduled_at':'2026-12-09T00:01:00Z','reason':'dispatch_requested'}],'cpu':[{'request_id':'a','version':'v','at':'2026-12-09T00:01:08Z','cpu_ms':8,'outcome':'ok'}],'runs':[{'id':1,'run_attempt':1,'event':'workflow_dispatch','created_at':'2026-12-09T00:01:07Z','head_sha':'a'*40,'head_branch':'main','workflow_id':422950649}]}
    r=m.summarize(d);self.assertEqual((r['matched'],r['cpu_n'],r['median']),(1,1,8))
    d['runs'].append({**d['runs'][0],'id':2});r=m.summarize(d);self.assertEqual((r['matched'],r['ambiguous'],r['unattributed']),(0,1,2))
    d['runs']=[];self.assertEqual(m.summarize(d)['unmatched'],1)
    d['cpu'].append({'request_id':'terminated','version':'v','at':'2026-12-09T00:02:00Z','outcome':'exceededCpu','cpu_ms':25});self.assertEqual(m.summarize(d)['cpu_failures'],1)
if __name__=='__main__':unittest.main()
