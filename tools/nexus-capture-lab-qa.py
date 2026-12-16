import json,pathlib,threading,http.server,functools,subprocess,time,re,sys
from datetime import datetime,timedelta,timezone
from playwright.sync_api import sync_playwright,expect
root=pathlib.Path('nexus-capture-lab').resolve()
out=pathlib.Path('/tmp/capture-lab-qa');out.mkdir(exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}/'
feed_url=origin+'nexus/data/capture-history.json'
NOW=datetime.now(timezone.utc).replace(microsecond=0)-timedelta(hours=2)
# Keep legacy parity fixtures within one epoch; the dedicated boundary fixture
# below intentionally crosses the actual marker.
RECOVERY_BOUNDARY=datetime(2026,12,10,17,31,14,tzinfo=timezone.utc)
E2_BOUNDARY=datetime(2026,12,11,3,52,31,tzinfo=timezone.utc)
for boundary in [RECOVERY_BOUNDARY,E2_BOUNDARY]:
    if NOW<=boundary<=NOW+timedelta(minutes=120):NOW=boundary-timedelta(hours=3)
def stamp(i,step=20):return (NOW+timedelta(minutes=i*step)).isoformat().replace('+00:00','Z')
def row(i,step=20,revision='a'*40):
    change='unknown' if i==0 else 'advanced' if i%2 else 'unchanged'
    return {'schema':'nexus-capture-diagnostics-v1','run_id':str(100+i),'revision':revision,'trigger':'schedule','assembled_at':stamp(i,step),'previous_snapshot_at':stamp(i-1,step) if i else None,'configured_interval_minutes':10,'duration_ms':10,'sources':{'dwt':{'state':'fetched','retrieved_at':stamp(i,step),'request_count':1,'attempts':[{'outcome':'ok','duration_ms':25}],'change':change,'comparison':{'previous_successful_check_at':stamp(i-1,step),'gap_minutes':step,'matched':1,'advanced':int(change=='advanced'),'regressed':0,'missing':0,'new':0},'observation_age_minutes':{'n':1,'min':10,'max':10}}}}
def pub(c):
    return {'schema':'nexus-publication-diagnostics-v1','run_id':c['run_id'],'revision':c['revision'],'snapshot_at':c['assembled_at'],'checked_at':c['assembled_at'],'verified':True,'attempts':1,'assembly_to_verified_minutes':0}
def entry(c,attempt=1,paired=True):return {'attempt':attempt,'collection':c,'publication':pub(c) if paired else None}
def payload(name,value):return {'name':name,'mimeType':'application/json','buffer':json.dumps(value).encode()}
def feed(entries):
    return {'schema':'nexus-capture-history-v1','updated_at':entries[-1]['collection']['assembled_at'] if entries else stamp(0),'retention_days':7,'recovery':'ok','truncated':0,'conflicts':0,'entries':entries}
recs=[row(i) for i in range(5)]
entries=[entry(r,paired=i<4) for i,r in enumerate(recs)]
state={'data':feed(entries),'fail':False}
baseline=subprocess.check_output(['git','show','399943ce40fa0aea84b1852ceb369d54504d8ff0:nexus-capture-lab/index.html'])
metrics={}
try:
 with sync_playwright() as p:
    browser=p.chromium.launch();assert browser.version=='159.0.8154.6',browser.version
    context=browser.new_context(viewport={'width':390,'height':844},accept_downloads=True)
    req=[];errors=[]
    allowed={origin,origin+'comparison-trace.mjs?v=082',origin+'source-evidence.mjs?v=082',origin+'cbp-parser.mjs?v=082',origin+'cbp-parser-common.mjs?v=082',origin+'evidence-clock.mjs?v=081',origin+'evidence-clock.mjs?v=084a',origin+'app.mjs?v=084a',origin+'discovery-evidence.mjs?v=084',origin+'discovery-ontario.mjs?v=084',origin+'category-research.mjs?v=083',origin+'evidence-clock.mjs?v=083',origin+'native-evidence.mjs?v=084a',origin+'intelligence.mjs?v=081',origin+'epochs.mjs?v=080',origin+'evidence.mjs?v=061',origin+'evidence.mjs?v=084a',origin+'archive.mjs?v=080',origin+'styles.css?v=084a',origin+'views.mjs?v=084a',origin+'phase-report.mjs?v=060',origin+'timing.mjs?v=082',origin+'recommend.mjs?v=082',origin+'analysis.mjs?v=082',origin+'epochs.mjs?v=064',origin+'evidence.mjs?v=031',origin+'cohorts.mjs?v=082'}
    def route(r):
        req.append(r.request.url)
        if r.request.url in allowed:r.continue_()
        elif r.request.url==feed_url:
            assert 'authorization' not in r.request.headers and 'cookie' not in r.request.headers
            r.fulfill(status=503 if state['fail'] else 200,content_type='application/json',body=json.dumps(state['data']))
        else:r.abort()
    context.route('**/*',route)
    page=context.new_page();page.on('pageerror',lambda e:(errors.append(str(e)),print('BROWSER_ERROR',str(e))))
    page.on('requestfailed',lambda r:print('REQUEST_FAILED',r.url,r.failure))
    start=time.perf_counter();assert page.goto(origin).status==200
    expect(page.locator('#serverStatus')).to_contain_text('Loaded.')
    metrics['candidate_initial_ms']=round((time.perf_counter()-start)*1000,2)
    expect(page.locator('#epochSelect')).to_have_value('unknown')
    expect(page.locator('#integrity')).to_contain_text('5 captures')
    expect(page.locator('#epochSelect option[value=E2]')).to_be_enabled()
    expect(page.locator('#epochSelect option[value=E3]')).to_be_disabled()
    assert not errors,errors
    def nav(name):
        page.locator('[data-view='+name+']').click()
        expect(page.locator('[data-panel='+name+']')).to_be_visible()
        assert page.locator('[data-panel]:visible').count()==1
        assert page.locator('[data-panel='+name+'] h2').first.evaluate('e=>e===document.activeElement')
    def report(pg=page):
        with pg.expect_download() as d:pg.locator('#export').click()
        return json.loads(pathlib.Path(d.value.path()).read_text())
    if '--080' in sys.argv:
        from urllib.parse import urlparse,parse_qs
        native_origin='https://nexus-collector-n1.dotsthewarlock.workers.dev'
        revision='adb9b778d81300c4a3969721d3cae6d6d51165bf'
        def native(i,base=datetime(2026,12,14,10,tzinfo=timezone.utc)):
            t=(base+timedelta(minutes=i*11)).isoformat().replace('+00:00','Z')
            prev=(base+timedelta(minutes=(i-1)*11)).isoformat().replace('+00:00','Z') if i>1 else None
            r={'status':'reported','minutes':0,'observation_at':t,'lanes_open':1}
            return {'id':i,'snapshot':{'schema':'nexus-live-v2','generated_at':t,'collection':{'engine':'nexus-n1','run_id':str(int(datetime.fromisoformat(t.replace('Z','+00:00')).timestamp()*1000)),'revision':revision,'previous_snapshot_at':prev,'configured_interval_minutes':11},'sources':{'cbp':{'status':'ok','retrieved_at':t}},'directions':{'us':{'ambassador':{'standard':r},'tunnel':{'standard':r}},'ca':{}},'supplemental':{}},'diagnostics':{'schema':'nexus-n1-diagnostics-v1','run_id':str(int(datetime.fromisoformat(t.replace('Z','+00:00')).timestamp()*1000)),'revision':revision,'trigger':'schedule','started_at':t,'completed_at':t,'duration_ms':1,'attempts':[{'source':'cbp','outcome':'ok','at':t}]}}
        # Fixed cutover ordering: legacy ends before the native activation boundary.
        # Keep this independent of the hosted runner's current date.
        original_now=NOW
        NOW=datetime(2026,12,13,10,tzinfo=timezone.utc)
        state['data']=feed([entry(row(i),paired=i<4) for i in range(5)])
        NOW=original_now
        data=[native(i) for i in range(1,33)]
        fail_native=False
        native_requests=[]
        nc=browser.new_context(viewport={'width':390,'height':844},accept_downloads=True)
        def native_route(r):
            u=r.request.url
            if u in allowed or u==feed_url:return route(r)
            assert u.startswith(native_origin+'/'),u
            assert 'authorization' not in r.request.headers and 'cookie' not in r.request.headers
            native_requests.append(u)
            if fail_native:return r.fulfill(status=503,body='unavailable')
            if u==native_origin+'/status':v={'schema':'nexus-cold-status-v1','sequence':data[-1]['id'] if data else 0,'runtime_revision':revision,'mode':'active'}
            else:
                path=urlparse(u);assert path.path=='/evidence'
                q=parse_qs(path.query);assert q['limit']==['4']
                es=[e for e in data if e['id']>int(q['after'][0])][:4]
                v={'schema':'nexus-n1-evidence-v1','entries':es,'next_after':es[-1]['id'] if es else None}
            r.fulfill(status=200,content_type='application/json',headers={'Access-Control-Allow-Origin':'*'},body=json.dumps(v))
        nc.route('**/*',native_route);np=nc.new_page();np.on('pageerror',lambda e:errors.append(str(e)));np.clock.set_fixed_time(datetime(2026,12,15,12,tzinfo=timezone.utc));np.goto(origin)
        expect(np.locator('#feedBrief')).to_contain_text('Window covered');expect(np.locator('#serverStatus')).to_contain_text('Native 32 captures')
        expect(np.locator('#revision')).to_have_value(revision)
        expect(np.locator('#epochSelect')).to_have_value('N21')
        got=report(np)
        assert got['diagnostics']['sources']['cbp']['reconciled'] and got['diagnostics']['sources']['cbp']['qualified']==31 and got['diagnostics']['sources']['cbp']['dispositions']['initial_baseline']==1
        assert got['diagnostics']['native_traces']['included']==32 and got['diagnostics']['sources']['cbp']['advanced']==31
        assert got['category_research']['sources']['cbp']['overlapping']['qualified']==31 and got['category_research']['sources']['cbp']['categories']['standard']['advanced']==31
        assert got['category_research']['sources']['cbp']['observations']['ambassador.standard']['reconciled']
        assert got['category_research']['sources']['cbp']['sensitivity']['20']['standard']['lower_percent']==100
        assert got['captures']==32 and got['linked_intervals']==31 and got['publication']['verified']==0 and got['publication']['missing']==0 and got['publication']['native_commits']==32
        expect(np.locator('#publicationBrief')).to_contain_text('32 native commits selected')
        expect(np.locator('#publicationBrief')).not_to_contain_text('0/32')
        expect(np.locator('#availabilityBrief')).to_contain_text('Native commit availability')
        av=got['research']['partitions'][0]['sources']['cbp']['availability']
        assert av['basis']=='native_commit' and av['commit_minutes']==341 and av['categories']['standard']['lower_percent']==100 and av['verified_minutes']==0
        expect(np.locator('#heroKpis')).to_contain_text('100%')
        prof=got['intelligence']['profiles'][0]
        assert prof['source']=='cbp' and prof['samples']==32 and prof['eligible']==31 and prof['advances']==31
        assert got['native_evidence']['records']==32 and got['native_evidence']['captures'][0]['origin']=='nexus-n1'
        assert got['native_evidence']['captures'][0]['evidence_sequence']==1 and len(got['native_evidence']['captures'][0]['run'])==13
        assert len(native_requests)<=9
        np.locator('[data-view=timing]').click();expect(np.locator('#diagnosticSources')).to_contain_text('31/31 qualified advances')
        np.locator('[data-view=logs]').click();np.locator('#logFilter').select_option('diagnostic:initial_baseline');expect(np.locator('#logCount')).to_have_text('1–1 of 1');np.locator('#timeline button').first.click();expect(np.locator('#logDetail')).to_contain_text('initial baseline');np.locator('#logFilter').select_option('all')
        import base64,hashlib
        body=json.dumps([{'port_name':'Detroit','crossing_name':'Ambassador Bridge','date':'12/14/2026','time':'10:00','extra':'unmapped','passenger_vehicle_lanes':{'standard_lanes':{'delay_minutes':'0','operational_status':'Lanes Open','update_time':'At 10:00 am EST','lanes_open':'1'}}}]).encode()
        ts='2026-12-14T15:00:00Z'
        meta={'schema':'nexus-cbp-capture-v1','sequence':1,'run':'1797260400000','revision':revision,'parser':'7c0465bda1ee554623bb24add5c2c2aac06f518c:ec10c20277bc2284468de1b21238e6438e0a75c1','bytes':len(body),'capture':'complete','encoding':'base64','fingerprint':hashlib.sha256(body).hexdigest(),'started_at':ts,'received_at':ts,'committed_at':ts,'snapshot_at':ts,'duration_ms':0,'status':200,'headers':{},'transport':'ok','normalized_state':'ok','normalized_retrieved_at':ts}
        bundle={'schema':'nexus-source-evidence-v1','source':'cbp','entries':[{'meta':meta,'body':base64.b64encode(body).decode(),'normalized':None}],'next_after':1}
        np.locator('#files').set_input_files({'name':'private-source.json','mimeType':'application/json','buffer':json.dumps(bundle).encode()})
        expect(np.locator('#status')).to_contain_text('0 rejected')
        np.locator('[data-view=timing]').click();np.locator('summary').filter(has_text='Private CBP source evidence').click();expect(np.locator('#sourceEvidenceStatus')).to_contain_text('1 private capture records');np.locator('#analyzeSource').click();expect(np.locator('#sourceAnalysis')).to_contain_text('replayed');expect(np.locator('#sourceAnalysis')).to_contain_text('recognized Detroit records');got_private=report(np);assert got_private['diagnostics']['private_source_evidence']['records']==1 and 'body' not in got_private['diagnostics']['selected_source_analysis'];assert base64.b64encode(body).decode() not in json.dumps(got_private)
        with np.expect_download() as private_download:np.locator('#exportSource').click()
        assert json.loads(pathlib.Path(private_download.value.path()).read_text())['entries'][0]['body']==base64.b64encode(body).decode()
        import hashlib
        body2=b'[{"Direction":"Windsor to Detroit","DetailsDate":"12/14/2026 11:05:00 AM","CarLaneCount":4,"NexusLaneCount":2,"TruckLaneCount":1,"DetailsTravelTime":"Slow"}]'
        h2=hashlib.sha256(body2).hexdigest();start=1797264000000
        trial={'id':'d'*40,'start':start,'end':start+48*3600000,'expires':start+9*86400000,'sources':['dwt']}
        m={'schema':'nexus-source-capture-v2','trial':trial['id'],'source':'dwt','sequence':1,'attempt':1,'revision':'a'*40,'run':'12345','started':start+1,'received':start+2,'bytes':len(body2),'http':200,'transport':'ok','normalization':'ok','reason':'complete','hash':h2,'parser':'7c0465bda1ee554623bb24add5c2c2aac06f518c:ec10c20277bc2284468de1b21238e6438e0a75c1'}
        manifest={'schema':'nexus-source-manifest-v2','trial':trial,'entries':[{'id':1,'meta':m}]}
        np.locator('#files').set_input_files({'name':'discovery.json','mimeType':'application/json','buffer':json.dumps(manifest).encode()})
        expect(np.locator('#discoveryStatus')).to_contain_text('1 imported retrievals')
        np.locator('#discoveryPanel > summary').click()
        np.locator('#discoveryChunks').set_input_files({'name':'dwt-'+h2+'-0.bin','mimeType':'application/octet-stream','buffer':body2})
        expect(np.locator('#discoveryAnalysis')).to_contain_text('replayed')
        with np.expect_download() as d2:np.locator('#discoveryExport').click()
        assert pathlib.Path(d2.value.path()).read_bytes()==body2
        assert report(np)['diagnostics']['comprehensive_discovery']['records']==1
        for mode in ['light','dark']:
            np.emulate_media(color_scheme=mode)
            for width in [390,768,1280]:
                height=844 if width==390 else 900
                np.set_viewport_size({'width':width,'height':height})
                panel=np.locator('#discoveryPanel')
                expect(panel).to_be_visible()
                assert panel.evaluate('e=>e.open')
                expect(np.locator('#discoveryAnalysis')).to_contain_text('replayed')
                assert np.evaluate('innerWidth')==width
                for font in ['16px','32px']:
                    np.evaluate('(s)=>document.documentElement.style.fontSize=s',font)
                    assert np.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(width,mode,font)
                    assert panel.evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(width,mode,font,'panel')
                np.evaluate("document.documentElement.style.fontSize='16px'")
                panel.scroll_into_view_if_needed()
                np.screenshot(path=str(out/f'084-discovery-{width}-{mode}.png'))
        if '--084-targeted' in sys.argv:
            assert not errors,errors
            assert np.evaluate('localStorage.length===0 && sessionStorage.length===0')
            print('PASS 084 discovery open, imported and replayed at exact 390/768/1280 viewports in light/dark, 100/200 percent text, no horizontal overflow, no private retrieval')
            browser.close();sys.exit(0)
        np.locator('#discoveryPanel > summary').click();np.locator('[data-view=compare]').click();np.set_viewport_size({'width':1280,'height':900});np.emulate_media(color_scheme='light')
        np.locator('#freshnessPanel > summary').click();np.locator('#freshnessThreshold').select_option('30');expect(np.locator('#categoryFreshness')).to_contain_text('30-minute research threshold')
        np.locator('#phasePanel > summary').click();expect(np.locator('#categoryPhase')).to_contain_text('hourly phase evidence')
        assert report(np)['category_research']['selected_threshold']==30
        np.locator('#freshnessPanel > summary').click();np.locator('#phasePanel > summary').click()
        fail_native=True
        np.locator('#reloadHistory').click();expect(np.locator('#serverStatus')).to_contain_text('retained evidence')
        assert report(np)['captures']==32
        expect(np.locator('#feedBrief')).to_contain_text('Partial / unverified scope')
        fail_native=False
        np.locator('#reloadHistory').click();expect(np.locator('#feedBrief')).to_contain_text('Window covered')
        for mode in ['light','dark']:
            np.emulate_media(color_scheme=mode)
            for w in [390,768,1280]:
                np.set_viewport_size({'width':w,'height':900})
                for view in ['assess','timing','compare','logs']:
                    np.locator('[data-view='+view+']').click()
                    expect(np.locator('[data-panel='+view+']')).to_be_visible()
                    assert np.locator('[data-panel]:visible').count()==1
                    for size in ['16px','32px']:
                        np.evaluate('(s)=>document.documentElement.style.fontSize=s',size)
                        assert np.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(mode,w,view,size)
                    np.evaluate("document.documentElement.style.fontSize='16px';scrollTo(0,0)")
                    if view=='assess':
                        assert np.locator('#heroKpis .metric strong').evaluate_all("es=>es.filter(e=>e.textContent==='Unknown').every(e=>e.getBoundingClientRect().height<=parseFloat(getComputedStyle(e).lineHeight)+1)")
                    np.screenshot(path=str(out/f'083-{view}-{w}-{mode}.png'))
                    if view=='timing':
                        np.locator('#categoryPanel > summary').click();np.locator('#categorySources > details').first.locator('summary').first.click();np.locator('#categoryPanel').scroll_into_view_if_needed();np.screenshot(path=str(out/f'083-category-{w}-{mode}.png'));np.locator('#categoryPanel > summary').click()
                    if view=='compare':
                        np.locator('#freshnessPanel > summary').click();np.locator('#categoryFreshness > details').first.locator('summary').click();np.locator('#freshnessPanel').scroll_into_view_if_needed();np.screenshot(path=str(out/f'083-freshness-{w}-{mode}.png'));np.locator('#freshnessPanel > summary').click()
        np.locator('[data-view=logs]').click();expect(np.locator('#logOverview')).to_contain_text('0 missing legacy verification')
        np.locator('#logFilter').select_option('pending');expect(np.locator('#logCount')).to_have_text('No captures')
        assert not errors,errors
        assert np.evaluate('localStorage.length===0 && sessionStorage.length===0')
        # Larger complete seven-date window, actual browser acquisition and incremental refresh.
        base=datetime(2026,12,14,23,49,tzinfo=timezone.utc)
        data=[native(i,base) for i in range(1,917)]
        native_requests.clear()
        large=nc.new_page();large.on('pageerror',lambda e:errors.append(str(e)))
        large.clock.set_fixed_time(datetime(2026,12,21,23,59,tzinfo=timezone.utc))
        t0=time.monotonic();large.goto(origin)
        expect(large.locator('#feedBrief')).to_contain_text('Window covered',timeout=180000)
        expect(large.locator('#publicationBrief')).to_contain_text('916 native commits selected')
        elapsed=time.monotonic()-t0
        full=report(large)
        assert full['native_evidence']['records']==916 and full['native_evidence']['window']['complete']
        assert full['native_evidence']['window']['available']==916 and full['native_evidence']['selected']==916
        assert full['publication']['native_commits']==916 and full['linked_intervals']==915
        assert full['diagnostics']['sources']['cbp']['qualified']==915
        assert len(native_requests)<=320 and full['native_evidence']['window']['decoded_bytes']<=32*1024*1024
        large.screenshot(path=str(out/'084-full-window-390-light.png'))
        prior=len(native_requests);data.append(native(917,base))
        large.locator('#reloadHistory').click()
        expect(large.locator('#feedBrief')).to_contain_text('917 native loaded',timeout=20000)
        expect(large.locator('#feedBrief')).to_contain_text('Window covered')
        assert len(native_requests)-prior==2
        assert report(large)['native_evidence']['records']==917
        large.close()
        assert not errors,errors
        print('PASS 916-record browser enumeration, selected and qualified coverage, incremental refresh; elapsed %.3fs'%elapsed)
        print('PASS native pagination, selected revision, epoch, profiles, export, failure retention, four workspaces responsive and session-only privacy')
        browser.close();sys.exit(0)
    if '--revision-only' in sys.argv:
        from zoneinfo import ZoneInfo
        def local(t):
            d=datetime.fromisoformat(t.replace('Z','+00:00')).astimezone(ZoneInfo('America/Toronto'))
            return d.strftime('%b %-d, %Y, %-I:%M %p %Z')
        a=row(0,revision='a'*40);b=row(1,revision='b'*40);c=row(2,revision='a'*40);d=row(3,revision='c'*40)
        state['data']=feed([entry(x) for x in [a,b,c,d]])
        # The initial feed was newer, so use a fresh context for this fixture.
        rc=browser.new_context(viewport={'width':390,'height':844},accept_downloads=True)
        rc.route('**/*',route);rp=rc.new_page();rp.on('pageerror',lambda e:errors.append(str(e)));rp.goto(origin)
        expect(rp.locator('#serverStatus')).to_contain_text('Loaded.')
        expect(rp.locator('#revision')).to_have_value('c'*40)
        assert rp.locator('#revision option').evaluate_all('(os)=>os.map(o=>o.value)')==['','c'*40,'b'*40,'a'*40]
        expect(rp.locator('#revisionStamp')).to_have_text('First loaded capture · '+local(d['assembled_at']))
        rp.locator('#revision').select_option('a'*40)
        expect(rp.locator('#revisionStamp')).to_have_text('First loaded capture · '+local(a['assembled_at']))
        rp.locator('#reloadHistory').click();expect(rp.locator('#serverStatus')).to_contain_text('Loaded.')
        expect(rp.locator('#revision')).to_have_value('a'*40)
        assert report(rp)['scope']['revision']=='a'*40
        rp.locator('#filterSheet > summary').click();rp.locator('#currentScope').click()
        expect(rp.locator('#revision')).to_have_value('c'*40)
        rp.locator('#filterSheet > summary').click()
        for mode in ['light','dark']:
            rp.emulate_media(color_scheme=mode)
            for w in [320,390,1280]:
                rp.set_viewport_size({'width':w,'height':844})
                for size in ['16px','32px']:
                    rp.evaluate('(s)=>document.documentElement.style.fontSize=s',size)
                    assert rp.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(mode,w,size)
                    expect(rp.locator('#revisionStamp')).to_be_visible()
                    rp.screenshot(path=str(out/f'072-revision-{w}-{mode}-{size}.png'))
        assert not errors,errors
        print('PASS targeted revision timestamp, ordering, manual retention, current selection, UTC scope export and responsive light/dark 200% text')
        browser.close();sys.exit(0)
    def legacy(value):
        value.pop('epoch_context',None)
        value.pop('cohorts',None)
        return value
    def fit():
        for mode in ['light','dark']:
            page.emulate_media(color_scheme=mode)
            for w in [320,390,768,1280]:
                page.set_viewport_size({'width':w,'height':844})
                for size in ['16px','32px']:
                    page.evaluate("(size)=>document.documentElement.style.fontSize=size",size)
                    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(mode,w,size)
        page.evaluate("document.documentElement.style.fontSize='16px'")
        page.emulate_media(color_scheme='light')
    # Exact v1 legacy summary parity after choosing matching all-revision scope.
    page.locator('#filterSheet > summary').click()
    page.locator('#clearFilters').click();v=report()
    assert v['captures']==5 and v['linked_intervals']==4 and v['publication']['missing']==1
    assert v['timing']['dwt']['detection_intervals']['median']==40
    assert v['timing']['dwt']['window_widths']['median']==20
    assert v['timing']['dwt']['elapsed_lower_bounds']['median']==20
    l=v['learn'];d=next(x for x in l['sources'] if x['source']=='dwt')
    assert (d['metrics']['eligible'],d['metrics']['advances'],d['metrics']['eligible_attempts'],d['metrics']['productivity'])==(4,2,4,50)
    assert l['freshness']['code']=='sparse' and l['efficiency']['code']=='redundancy'
    assert l['combined'].startswith('HOLD')
    expect(page.locator('#learnCards')).to_contain_text('L1')
    expect(page.locator('#learnCards')).to_contain_text('L2')
    assert page.locator('#heroTitle').bounding_box()['y'] < page.locator('#learnTitle').bounding_box()['y']
    expect(page.locator('#researchStatus')).to_contain_text('G2/G3 not established')
    assert report()['research']['decision']=='HOLD'
    # Inspect actual computed text and input border contrast in both themes.
    for mode in ['light','dark']:
        page.emulate_media(color_scheme=mode)
        contrast=page.evaluate("""() => {
         const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);
         const lum=s=>rgb(s).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
         const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
         const css=s=>getComputedStyle(document.querySelector(s)),card=css('.learnCard'),input=css('#source');
         return [ratio(css('.learnCard h3').color,card.backgroundColor),ratio(css('.learnCard strong').color,card.backgroundColor),ratio(input.borderTopColor,input.backgroundColor)]
        }""")
        assert contrast[0]>=4.5 and contrast[1]>=4.5 and contrast[2]>=3,(mode,contrast)
        for w in [320,390]:
            page.set_viewport_size({'width':w,'height':844})
            assert page.locator('#source').bounding_box()['width']>=150
    page.emulate_media(color_scheme='light')
    page.set_viewport_size({'width':390,'height':844})
    page.locator('#source').select_option('cbp')
    expect(page.locator('#learnCards')).to_contain_text('No supported change')
    page.locator('#source').select_option('')
    expect(page.locator('#learnCards')).to_contain_text('DWT')

    bc=browser.new_context(accept_downloads=True,viewport={'width':390,'height':844})
    def baseline_route(r):
        if r.request.url==origin:r.fulfill(status=200,content_type='text/html',body=baseline)
        elif r.request.url==feed_url:r.fulfill(status=200,content_type='application/json',body=json.dumps(state['data']))
        else:r.abort()
    bc.route('**/*',baseline_route);bp=bc.new_page()
    start=time.perf_counter();bp.goto(origin);expect(bp.locator('#serverStatus')).to_contain_text('Loaded.')
    metrics['baseline_initial_ms']=round((time.perf_counter()-start)*1000,2)
    prior040=legacy(json.loads(json.dumps(v)));prior040.pop('archive')
    b=report(bp);legacy(v);v.pop('timing');v.pop('learn');v.pop('research');v.pop('archive');v['scope'].pop('outcome');assert v==b,(v,b)
    metrics['baseline_bytes']=len(baseline);metrics['candidate_bytes']=sum(x.stat().st_size for x in root.iterdir() if x.is_file())
    bc.close()
    # Exact v0.5.0 matched rendering and report parity.
    oldrev050='e494bb73fee0ca7c09f2f2c76015d6ad102c5dac'
    assets050={origin:('index.html','text/html')}
    for f in ['styles.css','evidence.mjs','analysis.mjs','views.mjs','recommend.mjs','app.mjs','timing.mjs','archive.mjs']:
        tag='050' if f in ('app.mjs','archive.mjs') else '040' if f=='timing.mjs' else '031'
        assets050[origin+f+'?v='+tag]=(f,'text/css' if f.endswith('.css') else 'application/javascript')
    bytes050={u:(subprocess.check_output(['git','show',oldrev050+':nexus-capture-lab/'+f]),mime) for u,(f,mime) in assets050.items()}
    c050=browser.new_context(accept_downloads=True,viewport={'width':390,'height':844})
    def route050(r):
        if r.request.url in bytes050:
            content,mime=bytes050[r.request.url];r.fulfill(status=200,body=content,content_type=mime)
        elif r.request.url==feed_url:r.fulfill(status=200,content_type='application/json',body=json.dumps(state['data']))
        else:r.abort()
    c050.route('**/*',route050);p050=c050.new_page();p050.goto(origin)
    expect(p050.locator('#serverStatus')).to_contain_text('Loaded.')
    p050.locator('#clearFilters').click()
    assert report(p050)==legacy(report(page))
    page.locator('#filterSheet > summary').click()
    for mode in ['light','dark']:
        for w in [320,390,768,1280]:
            for pg,label in [(p050,'050'),(page,'060')]:
                pg.emulate_media(color_scheme=mode);pg.set_viewport_size({'width':w,'height':900});pg.evaluate('scrollTo(0,0)')
                pg.screenshot(path=str(out/(label+'-overview-'+str(w)+'-'+mode+'.png')))
    page.locator('#filterSheet > summary').click()
    page.emulate_media(color_scheme='light');page.set_viewport_size({'width':390,'height':844})
    c050.close()
    print('PASS exact v0.5.0 matched report parity and 16 matched overview screenshots')
    # Meaningful matched KPI evidence uses a separate context and exact same feed in both versions.
    import copy
    inspection=copy.deepcopy(entries)
    for e in inspection:
        c=e['collection']
        for source,cats in [('cbp',['standard','nexus','ready','commercial','fast']),('cbsa',['standard','commercial'])]:
            v=copy.deepcopy(c['sources']['dwt'])
            v.update(timestamped_recent=2,timestamped_historical=0,timestamped_unavailable=0,observation_age_minutes={'n':2,'min':3,'max':5},inspection_coverage={k:{'current':2,'comparable':True} for k in cats})
            c['sources'][source]=v
    state['data']=feed(inspection)
    kc=browser.new_context(accept_downloads=True,viewport={'width':390,'height':844})
    kc.route('**/*',route);kp=kc.new_page();kp.on('pageerror',lambda e:errors.append(str(e)));kp.goto(origin)
    expect(kp.locator('#serverStatus')).to_contain_text('Loaded.')
    kp.locator('#epochSelect').select_option('')
    kp.locator('#filterSheet > summary').click()
    kp.locator('#customFilters > summary').click()
    kp.locator('#revision').select_option('a'*40)
    kp.locator('#filterSheet > summary').click()
    expect(kp.locator('#heroKpis .metric').nth(1).locator('strong')).not_to_have_text('Unknown')
    kbc=browser.new_context(accept_downloads=True,viewport={'width':390,'height':844})
    kbc.route('**/*',route050);kbp=kbc.new_page();kbp.goto(origin)
    expect(kbp.locator('#serverStatus')).to_contain_text('Loaded.')
    assert legacy(report(kp))==report(kbp)
    for mode in ['light','dark']:
        for w in [320,390,768,1280]:
            for pg,label in [(kbp,'050'),(kp,'060')]:
                pg.emulate_media(color_scheme=mode);pg.set_viewport_size({'width':w,'height':900});pg.evaluate('scrollTo(0,0)')
                pg.screenshot(path=str(out/(label+'-kpi-'+str(w)+'-'+mode+'.png')))
                if label=='060':
                    assert pg.locator('#heroKpis .metric').count()==4
                    bottom=pg.locator('#heroKpis').bounding_box();navbox=pg.locator('.workspaceNav').bounding_box()
                    assert bottom['y']< (navbox['y'] if w<760 else 900),(w,mode,bottom,navbox)
                    if w>=390:assert bottom['y']+bottom['height']<= (navbox['y'] if w<760 else 900),(w,mode,bottom,navbox)
    kp.set_viewport_size({'width':390,'height':844});kp.emulate_media(color_scheme='light')
    kp.locator('[data-view=timing]').click()
    kp.locator('[data-source-choice=cbp]').click()
    expect(kp.locator('#source')).to_have_value('cbp')
    expect(kp.locator('#sourceQuick')).to_contain_text('CBP')
    expect(kp.locator('#sourceQuick')).not_to_contain_text('CBSA')
    kp.locator('[data-source-choice=""]').click()
    expect(kp.locator('#source')).to_have_value('')
    expect(kp.locator('#phaseVisual')).to_contain_text('Unknown')
    # Exact v0.6.4 matched explicit-scope parity and visual fixtures.
    b064=browser.new_context(accept_downloads=True,viewport={'width':390,'height':900})
    assets064={origin:('index.html','text/html')}
    for u in allowed:
        if u==origin or 'cohorts.mjs' in u:continue
        name=u.removeprefix(origin).split('?')[0];tag=u.split('?v=')[-1]
        if name in ('app.mjs','styles.css','views.mjs'):tag='064'
        assets064[origin+name+'?v='+tag]=(name,'text/css' if name.endswith('.css') else 'application/javascript')
    bytes064={u:(subprocess.check_output(['git','show','01a30399ac68e8130b45d5b80ada668723f80695:nexus-capture-lab/'+f]),mime) for u,(f,mime) in assets064.items()}
    def route064(r):
        if r.request.url in bytes064:
            content,mime=bytes064[r.request.url];r.fulfill(status=200,body=content,content_type=mime)
        elif r.request.url==feed_url:r.fulfill(status=200,content_type='application/json',body=json.dumps(state['data']))
        else:r.abort()
    b064.route('**/*',route064);p064=b064.new_page();p064.goto(origin)
    expect(p064.locator('#serverStatus')).to_contain_text('Loaded.')
    p064.locator('#epochSelect').select_option('')
    p064.locator('#filterSheet > summary').click();p064.locator('#customFilters > summary').click()
    p064.locator('#revision').select_option('a'*40);p064.locator('#filterSheet > summary').click()
    candidate_report=report(kp);candidate_report.pop('cohorts');assert candidate_report==report(p064)
    for name in ['assess','timing','compare','logs']:
        for pg in [p064,kp]:
            pg.locator('[data-view='+name+']').click()
            if name=='logs':pg.locator('#timeline button').first.click()
        for mode in ['light','dark']:
            for vw in [390,1280]:
                for pg,label in [(p064,'064'),(kp,'070')]:
                    pg.emulate_media(color_scheme=mode);pg.set_viewport_size({'width':vw,'height':900});pg.evaluate('scrollTo(0,0)')
                    pg.screenshot(path=str(out/(label+'-matched-'+name+'-'+str(vw)+'-'+mode+'.png')))
                    if name=='logs':
                        pg.locator('#logDetail').scroll_into_view_if_needed();pg.screenshot(path=str(out/(label+'-matched-detail-'+str(vw)+'-'+mode+'.png')))
        candidate_report=report(kp);candidate_report.pop('cohorts');assert candidate_report==report(p064)
        for pg,label in [(p064,'064'),(kp,'070')]:
            pg.set_viewport_size({'width':390,'height':900});pg.emulate_media(color_scheme='dark');pg.evaluate("document.documentElement.style.fontSize='32px';scrollTo(0,0)")
            assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            pg.screenshot(path=str(out/(label+'-matched-'+name+'-390-dark-200.png')))
            if label=='070':
                assert pg.evaluate("Array.from(document.querySelectorAll('.workspaceNav button,.appbar button')).every(b=>b.scrollWidth<=b.clientWidth+1)")
            pg.locator('[data-panel='+name+'] h2').first.scroll_into_view_if_needed()
            pg.screenshot(path=str(out/(label+'-matched-'+name+'-content-390-dark-200.png')))
            pg.evaluate("document.documentElement.style.fontSize='16px'")
    b064.close()
    print('PASS exact v0.6.4 matched analytical export and visual capture across four destinations')
    kc.close();kbc.close();state['data']=feed(entries)
    print('PASS populated inspection KPI parity, source drill-down and matched screenshots')
    # Exact v0.4.0 module baseline, same controlled history and scope.
    oldrev='d380072289d15532fa207492cb11dec92c071ecb'
    old_assets={origin:('index.html','text/html')}
    for f in ['styles.css','evidence.mjs','analysis.mjs','views.mjs','recommend.mjs','app.mjs','timing.mjs']:
        vtag='040' if f in ('app.mjs','timing.mjs') else '031'
        old_assets[origin+f+'?v='+vtag]=(f,'text/css' if f.endswith('.css') else 'application/javascript')
    old_bytes={url:(subprocess.check_output(['git','show',oldrev+':nexus-capture-lab/'+f]),mime) for url,(f,mime) in old_assets.items()}
    oldc=browser.new_context(accept_downloads=True,viewport={'width':390,'height':844})
    def oldroute(r):
        if r.request.url in old_bytes:
            content,mime=old_bytes[r.request.url];r.fulfill(status=200,body=content,content_type=mime)
        elif r.request.url==feed_url:r.fulfill(status=200,content_type='application/json',body=json.dumps(state['data']))
        else:r.abort()
    oldc.route('**/*',oldroute);oldp=oldc.new_page();oldp.goto(origin)
    expect(oldp.locator('#serverStatus')).to_contain_text('Loaded.')
    oldp.locator('#clearFilters').click()
    oldreport=report(oldp);assert prior040==oldreport,(prior040,oldreport)
    oldc.close()
    print('PASS exact v0.4.0 synthetic KPI and report parity')
    nav('timing');expect(page.locator('#detectionStats')).to_contain_text('DWT')
    expect(page.locator('#phaseEvidence')).to_contain_text('Advanced / eligible')
    nav('compare');expect(page.locator('#phasePlan .plannedCell')).to_have_count(60);expect(page.locator('#referenceScenarios')).to_contain_text('Removed at 20m')
    expect(page.locator('#researchCandidates')).to_contain_text('fixed_60')
    page.locator('#dwt').fill('40');page.locator('#dwt').press('Tab')
    assert report()['scenarios']['dwt']['minimum']==40
    nav('assess');expect(page.locator('#learnCards')).to_contain_text('Evaluate bounded interval scenario')
    assert report()['learn']['combined'].startswith('HOLD')
    nav('logs');page.locator('#timeline button').first.click();expect(page.locator('#logDetail')).to_contain_text('recorded attempts')
    page.locator('#filterSheet > summary').click()
    for name in ['assess','timing','compare','logs']:
        nav(name);fit()
        page.set_viewport_size({'width':390,'height':844});page.screenshot(path=str(out/(name+'-390.png')),full_page=True)
    nav('assess');page.set_viewport_size({'width':1280,'height':900});page.emulate_media(color_scheme='dark');page.screenshot(path=str(out/'assess-1280-dark.png'),full_page=True)
    page.emulate_media(color_scheme='light');page.set_viewport_size({'width':390,'height':844})
    nav('compare');assert page.locator('#dwt').input_value()=='40'
    page.locator('#filterSheet > summary').click()
    # Source filter, no evidence, recovery, imported reports and conflicts.
    page.locator('#source').select_option('dwt')
    expect(page.locator('#scopeReadout')).to_contain_text('DWT')
    page.locator('#importOpen').click()
    expect(page.locator('#files')).to_be_focused()
    report_data={'schema':'nexus-capture-analysis-v1','snapshots':5,'first':recs[0]['assembled_at'],'last':recs[-1]['assembled_at'],'run_ids':[r['run_id'] for r in recs],'sources':{'dwt':{'category_observation_intervals_minutes':{'nexus':{'n':2,'median':30,'p95':40,'max':45}},'forecast':{'train':12,'holdout':6,'selected':'rolling_median','metrics':{'rolling_median':{'evaluated':6,'holdout':6,'certain_coverage':.75,'median_width_minutes':30}}}}}}
    page.locator('#files').set_input_files([payload('report.json',report_data),payload('overlap.json',recs[0]),payload('bad.json',{'schema':'bad'})])
    expect(page.locator('#status')).to_contain_text('1 rejected')
    expect(page.locator('#integrity')).to_contain_text('5 captures')
    nav('timing');expect(page.locator('#observationStats')).to_contain_text('30')
    assert report()['imported_reports'][0]['details']['sources']['dwt']['categories']['nexus']['min'] is None
    nav('compare');expect(page.locator('#forecastReports')).to_contain_text('rolling_median')
    nav('assess')
    d=next(x for x in report()['learn']['sources'] if x['source']=='dwt')
    assert d['metrics']['matches']==1 and d['metrics']['model']['thresholds'] is True
    assert report()['learn']['combined'].startswith('HOLD')
    report_data['sources']['dwt']['forecast']['selected']='hour_phase'
    page.locator('#importOpen').click();page.locator('#files').set_input_files(payload('conflicting-report.json',report_data))
    expect(page.locator('#status')).to_contain_text('Processed 4 files')
    d=next(x for x in report()['learn']['sources'] if x['source']=='dwt')
    assert d['metrics']['matches']==2 and d['metrics']['model'] is None

    # Exact refresh identity and rerun retention.
    rr=row(5,revision='b'*40);rr['sources']['dwt'].update(state='failed',change='unknown',attempts=[{'outcome':'rate_limited','duration_ms':25}])
    state['data']=feed(entries+[entry(rr,attempt=2,paired=False)])
    page.locator('#reloadHistory').click();expect(page.locator('#serverStatus')).to_contain_text('6 captures')
    expect(page.locator('#integrity')).to_contain_text('6 captures')
    nav('assess');expect(page.locator('#assessmentStatus')).to_contain_text('Mixed revisions')
    expect(page.locator('#heroKpis .metric')).to_have_count(1)
    nav('logs');page.locator('#logFilter').select_option('exceptions');expect(page.locator('#logCount')).to_have_text('1–1 of 1');page.locator('#timeline button').first.click();expect(page.locator('#logDetail')).to_contain_text('rate_limited');page.locator('#logFilter').select_option('pending');expect(page.locator('#logCount')).to_have_text('1–2 of 2');page.locator('#logFilter').select_option('all');assert report()['captures']==6;nav('assess')
    expect(page.locator('#learnCombined')).to_contain_text('BLOCK')
    expect(page.locator('#learnCards')).to_contain_text('Investigate provider protection')
    page.locator('#customFilters summary').click()
    expect(page.locator('#revision')).to_be_visible()
    page.locator('#revision').select_option('b'*40);expect(page.locator('#integrity')).to_contain_text('1 captures')
    state['fail']=True;page.locator('#reloadHistory').click();expect(page.locator('#serverStatus')).to_contain_text('retained')
    expect(page.locator('#integrity')).to_contain_text('1 captures')
    state['fail']=False;state['data']=feed(entries+[entries[0]])
    page.locator('#reloadHistory').click();expect(page.locator('#serverStatus')).to_contain_text('retained')
    page.locator('#clearFilters').click()
    # Session-only historical snapshot import and scope.
    day=NOW.date().isoformat();snap=NOW.isoformat().replace('+00:00','Z');rev='a'*40
    ar={'schema':'nexus-capture-archive-day-v1','day':day,'entries':[{'run_id':'999999','attempt':1,'revision':rev,'snapshot_at':snap,'previous_snapshot_at':None,'snapshot_artifact':{'id':'999','name':'nexus-snapshot-999999-1','revision':rev},'diagnostics_artifact':None,'collection':None,'publication':None,'observations':[{'source':'cbp','crossing':'tunnel','category':'standard','at':snap}]}]}
    page.locator('#importOpen').click();page.locator('#files').set_input_files(payload('archive.json',ar));expect(page.locator('#archiveStatus')).to_contain_text('1 imported UTC days')
    page.locator('[data-range=month]').click();expect(page.locator('#archiveStatus')).to_contain_text('1 archive records')
    assert report()['archive']['partitions'][rev]['snapshot_only']==1
    page.locator('#clearFilters').click()
    # Supplied shadow report integrity, sparse evidence, conflicting identities and reset.
    phase_start=NOW.replace(hour=0,minute=0,second=0)
    ts=lambda d:(phase_start+timedelta(days=d)).isoformat().replace('+00:00','Z')
    m=dict(opportunities=0,requests=0,skipped_requests=0,advances=0,skipped_advances=0,known_utility=0,unknown_utility=0,unknown_skipped_utility=0,probability_scored=0,observed_utility=0,skipped_observed_utility=0,brier=None,constant_brier_on_same_rows=None,counterfactual_availability=None,counterfactual_detection_delay=None)
    ph={'schema':'nexus-phase-experiment-v1','revision':rev,'start':ts(0),'freeze':ts(5),'end':ts(7),'decision':'HOLD','sources':{s:{'model':{'revision':rev,'frozen_through':ts(5),'training_n':0,'training_sha256':'0'*64,'baseline':.5},'experimental_train':0,'holdout':0,'training_phase_counts':[0]*6,'holdout_phase_counts':[0]*6,'coverage_pass':False,'models':{k:dict(m) for k in ['M0','M1_20','M1_30','M1_60','M2','M3','M4','M5']}} for s in ['cbp','cbsa','dwt']}}
    page.locator('#importOpen').click();page.locator('#files').set_input_files(payload('phase.json',ph))
    expect(page.locator('#phaseReportStatus')).to_contain_text('1 supplied reports')
    nav('compare');expect(page.locator('#phaseReports')).to_contain_text('Insufficient')
    assert report()['phase_reports']['supplied'][0]['decision']=='HOLD'
    ph['sources']['cbp']['models']['M2']['counterfactual_availability']=100
    page.locator('#importOpen').click();page.locator('#files').set_input_files(payload('bad-phase.json',ph))
    expect(page.locator('#status')).to_contain_text('2 rejected')
    ph['sources']['cbp']['models']['M2']['counterfactual_availability']=None
    ph['sources']['cbp']['model']['baseline']=.6
    page.locator('#importOpen').click();page.locator('#files').set_input_files(payload('conflict-phase.json',ph))
    expect(page.locator('#phaseReportStatus')).to_contain_text('1 conflicting identities')
    assert report()['phase_reports']['supplied']==[]
    # Nonzero report with matched request and utility totals, and phase coverage.
    full=copy.deepcopy(ph)
    full['revision']='b'*40
    for s,a in full['sources'].items():
        a.update(experimental_train=120,holdout=30,training_phase_counts=[20]*6,holdout_phase_counts=[5]*6,coverage_pass=True,rejected={'cached':2,'unqualified_or_discontinuous':3})
        a['model'].update(revision=full['revision'],training_n=120,baseline=.5)
        cost=2 if s=='cbsa' else 1
        for k,v in a['models'].items():
            v.update(opportunities=30,requests=30*cost,advances=15,known_utility=30,observed_utility=150)
            if k=='M2':
                v.update(opportunities=20,requests=20*cost,skipped_requests=10*cost,advances=10,skipped_advances=5,known_utility=20,observed_utility=100,skipped_observed_utility=50,probability_scored=30,brier=.2,constant_brier_on_same_rows=.25)
    page.locator('#importOpen').click();page.locator('#files').set_input_files(payload('full-phase.json',full))
    expect(page.locator('#phaseReportStatus')).to_contain_text('1 supplied reports')
    expect(page.locator('#phaseReports')).to_contain_text('Reported thresholds met')
    expect(page.locator('#phaseSupplied .phaseCell')).to_have_count(18)
    page.locator('#phaseSupplied').scroll_into_view_if_needed();page.screenshot(path=str(out/'070-supplied-phase.png'))
    got=report()['phase_reports']['supplied'][0]
    assert got['sources']['cbsa']['models']['M2']['skipped_requests']==20
    assert got['sources']['cbsa']['rejected']['unqualified_or_discontinuous']==3
    bad=copy.deepcopy(full);bad['sources']['cbp']['models']['M2']['unknown_utility']=1
    page.locator('#importOpen').click();page.locator('#files').set_input_files(payload('bad-total.json',bad))
    expect(page.locator('#status')).to_contain_text('4 rejected')
    # Maximum entry window, near 8 MiB; controlled response, no external network.
    large=[entry(row(i,step=6),paired=i<1535) for i in range(1536)]
    data=feed(large);data['padding']='x'*(8*1024*1024-len(json.dumps(data).encode())-64)
    state['data']=data
    start=time.perf_counter();page.locator('#reloadHistory').click();expect(page.locator('#serverStatus')).to_contain_text('1536 captures',timeout=20000)
    metrics['candidate_max_history_refresh_ms']=round((time.perf_counter()-start)*1000,2)
    nav('logs');expect(page.locator('#logCount')).to_contain_text('1–50 of 1536')
    page.locator('#logNext').click();expect(page.locator('#logCount')).to_contain_text('51–100')
    page.locator('#logPrev').click();expect(page.locator('#logCount')).to_contain_text('1–50')
    start=time.perf_counter();nav('timing');metrics['candidate_max_timing_navigation_ms']=round((time.perf_counter()-start)*1000,2)
    state['data']['padding']+='x'*1024
    page.locator('#reloadHistory').click();expect(page.locator('#serverStatus')).to_contain_text('retained')
    assert '1536 captures' in page.locator('#integrity').text_content()
    nav('assess');expect(page.locator('#learnCombined')).to_contain_text('HOLD')
    assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
    assert all(u in allowed or u==feed_url for u in req),req
    assert not errors,errors
    recovery={'schema':'nexus-recovery-summary-v1','from':'2026-12-09T00:00:00Z','to':'2026-12-09T12:00:00Z','matched':2,'native':1,'unattributed':1,'ambiguous':1,'unmatched':1,'cpu_n':2,'cpu_failures':0,'median':5,'p95':8,'max':9}
    page.locator('#files').set_input_files({'name':'recovery.json','mimeType':'application/json','buffer':json.dumps(recovery).encode()})
    expect(page.locator('#status')).to_contain_text('Processed')
    nav('assess')
    page.locator('summary',has_text='Recovery health').click()
    expect(page.locator('#recoverySummary')).to_contain_text('2 unique temporal matches')
    assert report()['recovery']['matched']==2
    page.set_viewport_size({'width':390,'height':844});page.screenshot(path=str(out/'061-recovery-390.png'),full_page=True)
    # Actual-origin mixed endpoint-order evidence, no network other than controlled history.
    def stage(ep,normal='ok',fallback=None,transport='ok'):
        return {'endpoint':ep,'transport':transport,'normalization':normal,'fallback_reason':fallback,'duration_ms':4}
    paths=[[stage('csv','invalid_payload','normalization_failure'),stage('html')],
           [stage('html')],
           [stage('html','invalid_payload','normalization_failure'),stage('csv')],
           [stage('html','not_attempted','transport_failure','timeout'),stage('csv','invalid_payload')]]
    mixed=[]
    for j,path in enumerate(paths):
        c=row(j)
        c['sources']['cbsa']={'state':'fetched' if j<3 else 'failed','request_count':len(path),'attempts':[{'outcome':p['transport'],'duration_ms':4} for p in path],'retrieval_path':path,'retrieved_at':stamp(j)}
        mixed.append(entry(c))
    # Reset deliberately: the previous maximum-window fixture is newer.
    page.locator('#reset').click();expect(page.locator('#integrity')).to_contain_text('0 captures')
    state['data']=feed(mixed);state['fail']=False
    page.locator('#reloadHistory').click();expect(page.locator('#serverStatus')).to_contain_text('4 captures')
    page.locator('#clearFilters').click();nav('assess')
    expect(page.locator('#priorityFindings')).to_contain_text('1/3 single-request successes')
    expect(page.locator('#priorityFindings')).to_contain_text('2/3 recorded fallbacks followed primary normalization failure')
    cb=report()['sources']['cbsa'];assert cb['html_first']==3 and cb['html_single']==1 and cb['normalization_failures']==2 and cb['attempts']==7
    page.screenshot(path=str(out/'062-html-first-390.png'),full_page=True)
    assert all(u in allowed or u==feed_url for u in req),req
    assert not errors,errors
    print('PASS HTML-first mixed endpoint assessment and request-count presentation')
    # Operational import stays outside capture denominators and reports partial coverage.
    page.locator('#importOpen').click()
    op={'schema':'nexus-operations-v1','run_id':'900','attempt':'1','revision':'c'*40,'at':stamp(0),'stage':'admission','reason':'metadata_scan_inconsistent','provider_eligible':False}
    page.locator('#files').set_input_files({'name':'ops.jsonl','mimeType':'application/x-ndjson','buffer':json.dumps(op).encode()})
    expect(page.locator('#status')).to_contain_text('Processed')
    assert any(c['operations']['failed']==1 for c in report()['cohorts']['cohorts'])
    nav('compare');expect(page.locator('#cohortTable')).to_contain_text('cccccccccccc')
    page.screenshot(path=str(out/'071-cohorts.png'),full_page=True)
    # Exact boundary, deliberately same-revision pre/post rows, unknown future
    # revisions and planned markers. This context tests the new default itself.
    mark_rev='fcaac36560b7e38744b16c91e89a6e9d61248be0'
    times=['2026-12-10T17:20:00Z','2026-12-10T17:31:18Z','2026-12-10T17:51:30Z','2026-12-10T18:12:30Z','2026-12-11T03:52:33Z','2026-12-11T04:05:40Z','2026-12-11T05:30:00Z','2026-12-11T05:43:00Z']
    ids=['48600000000','48605106685','48609315524','48613535689','48709013199','48710610284','48720000000','48720000001']
    revisions=[mark_rev]*3+['c'*40,'08572e549a5aab2d40948bed0c9b42c76c6bfd14','08572e549a5aab2d40948bed0c9b42c76c6bfd14','6146729102be310765631ee36d7f0f2d043690fa','c'*40]
    cross=[]
    for i,t in enumerate(times):
        c=row(i,revision=revisions[i])
        c.update(run_id=ids[i],assembled_at=t,previous_snapshot_at=times[i-1] if i else None)
        c['sources']['dwt']['retrieved_at']=t
        cross.append(entry(c))
    state['data']=feed(cross)
    ec=browser.new_context(accept_downloads=True,viewport={'width':390,'height':844})
    ec.route('**/*',route);ep=ec.new_page();ep.on('pageerror',lambda e:errors.append(str(e)));ep.goto(origin)
    expect(ep.locator('#serverStatus')).to_contain_text('8 captures')
    expect(ep.locator('#epochSelect')).to_have_value('unknown')
    expect(ep.locator('#revision')).to_have_value('c'*40)
    expect(ep.locator('#integrity')).to_contain_text('2 captures')
    assert report(ep)['epoch_context']['counts']=={'unknown':2}
    ep.locator('#epochSelect').select_option('E2')
    ep.locator('#revision').select_option('6146729102be310765631ee36d7f0f2d043690fa')
    expect(ep.locator('#heroKpis .metric')).to_have_count(4)
    ep.locator('#revision').select_option('')
    expect(ep.locator('#integrity')).to_contain_text('3 captures')
    ep.locator('#filterSheet > summary').click()
    expect(ep.locator('#epochNote')).to_be_visible()
    expect(ep.locator('#epochNote')).to_contain_text('48709013199')
    ep.locator('#filterSheet > summary').click()
    cur=report(ep);assert cur['captures']==3 and cur['linked_intervals']==1
    assert cur['epoch_context']['counts']=={'E2':3}
    assert cur['epoch_context']['markers'][2]['status']=='verified'
    assert cur['epoch_context']['markers'][3]['start'] is None
    assert len(cur['research']['partitions'])==2
    # Epoch control fits and is readable above workspace, including at 200%.
    for mode in ['light','dark']:
        ep.emulate_media(color_scheme=mode)
        for w in [320,390,768,1280]:
            ep.set_viewport_size({'width':w,'height':900})
            for fs in ['16px','32px']:
                ep.evaluate('(size)=>document.documentElement.style.fontSize=size',fs)
                assert ep.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(mode,w,fs)
                assert ep.locator('#epochSelect').bounding_box()['height']>=44
            ep.evaluate("document.documentElement.style.fontSize='16px'")
            ep.evaluate('scrollTo(0,0)')
            ep.screenshot(path=str(out/('064-epoch-'+str(w)+'-'+mode+'.png')))
    ep.locator('#epochSelect').select_option('')
    all_epochs=report(ep);assert all_epochs['captures']==8 and all_epochs['linked_intervals']==2 and all_epochs['unlinked_intervals']==5
    assert len(all_epochs['research']['partitions'])==5 and all_epochs['epoch_context']['counts']=={'E0':1,'E1':2,'E2':3,'unknown':2}
    assert all_epochs['research']['decision']=='HOLD'
    ep.locator('[data-view=timing]').click()
    expect(ep.locator('#cadenceChart [data-epoch=E1]')).to_have_count(1)
    expect(ep.locator('#cadenceChart [data-epoch=E2]')).to_have_count(1)
    ep.locator('#cadenceChart').scroll_into_view_if_needed()
    ep.screenshot(path=str(out/'064-epoch-chart.png'))
    ep.locator('[data-view=logs]').click()
    expect(ep.locator('#timeline .epochMarker',has_text='Recovery baseline begins')).to_have_count(1)
    expect(ep.locator('#timeline .epochMarker',has_text='Consolidated operation begins')).to_have_count(1)
    ep.locator('#timeline button',has_text='48605106685').click()
    expect(ep.locator('#logDetail')).to_contain_text('E1 · Recovery baseline')
    ep.screenshot(path=str(out/'064-epoch-log.png'))
    ep.locator('#epochSelect').select_option('E0');expect(ep.locator('#integrity')).to_contain_text('1 captures')
    ep.locator('#epochSelect').select_option('unknown');expect(ep.locator('#integrity')).to_contain_text('2 captures')
    ep.locator('#epochSelect').select_option('E1');expect(ep.locator('#integrity')).to_contain_text('2 captures')
    ep.locator('#epochSelect').select_option('E2');ep.locator('#reloadHistory').click();expect(ep.locator('#integrity')).to_contain_text('3 captures')
    ep.locator('#filterSheet > summary').click();ep.locator('#currentScope').click();expect(ep.locator('#integrity')).to_contain_text('2 captures')
    ep.locator('#reloadHistory').click();expect(ep.locator('#serverStatus')).to_contain_text('Loaded.');expect(ep.locator('#revision')).to_have_value('c'*40)
    assert ep.evaluate('localStorage.length===0 && sessionStorage.length===0')
    assert not errors,errors
    ec.close()
    print('PASS exact epoch boundary, default and history filters, no cross-epoch linking, independent research partitions, export, planned markers, accessible responsive cadence/log markers and refresh')
    # Deterministic standalone offline representation, no new dependency or deployed asset.
    html=(root/'index.html').read_text().replace("script-src 'self'; style-src 'self' 'unsafe-inline'","script-src 'unsafe-inline'; style-src 'unsafe-inline'")
    html=html.replace('<link rel="stylesheet" href="styles.css?v=070">','<style>'+ (root/'styles.css').read_text()+'</style>')
    js=[]
    for name in ['epochs','evidence','analysis','recommend','views','timing','archive','phase-report','cohorts','app']:
        s=(root/(name+'.mjs')).read_text()
        s=re.sub(r'^import .*?;\n','',s,flags=re.M).replace('export const ','const ').replace('export function ','function ').replace('export async function ','async function ')
        js.append(s)
    html=html.replace('<script type="module" src="app.mjs?v=072a"></script>','<script>\n'+'\n'.join(js)+'</script>')
    offline=out/'capture-lab-offline.html';offline.write_text(html)
    oc=browser.new_context(accept_downloads=True);op=oc.new_page();op.on('pageerror',lambda e:errors.append(str(e)));op.goto(offline.as_uri())
    expect(op.locator('#serverStatus')).to_contain_text('Offline mode')
    op.locator('#epochSelect').select_option('')
    op.locator('#importOpen').click();op.locator('#files').set_input_files(payload('row.json',recs[0]));expect(op.locator('#integrity')).to_contain_text('1 captures')
    assert not errors,errors
    page.locator('#reset').click();expect(page.locator('#integrity')).to_contain_text('0 captures');expect(page.locator('#export')).to_be_disabled()
    nav('assess');expect(page.locator('#learnScope')).to_contain_text('No selected evidence')
    metrics['controlled_requests']=len(req);metrics['validation_environment']='same hosted Chromium; synthetic fixtures; one timing sample per measurement'
    (out/'measurements.json').write_text(json.dumps(metrics,indent=2))
    print('PASS v1 summary parity, 4 destinations, phase/censor statistics, report import, navigation and focus, responsive light/dark 200% text, pagination, revision and refresh recovery, 1536/8 MiB bound, session-only privacy, offline packaging')
    print('PASS L1/L2 dynamic advisory rules, scoped productivity, optional export, conflicting report abstention, combined protection and mobile selector/contrast checks')
    print('R6_MEASUREMENTS',json.dumps(metrics))
    browser.close()
finally:server.shutdown();server.server_close()
