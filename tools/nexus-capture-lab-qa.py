import json, pathlib, threading, http.server, functools
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright, expect
root=pathlib.Path('nexus-capture-lab').resolve()
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}/'
feed_url=origin+'nexus/data/capture-history.json'
NOW=datetime.now(timezone.utc).replace(microsecond=0)-timedelta(hours=1)
def stamp(i):return (NOW+timedelta(minutes=i*10)).isoformat().replace('+00:00','Z')
def row(i):
    return {'schema':'nexus-capture-diagnostics-v1','run_id':str(100+i),'revision':'a'*40,'trigger':'schedule','assembled_at':stamp(i),'previous_snapshot_at':stamp(i-1) if i else None,'configured_interval_minutes':10,'sources':{'dwt':{'state':'fetched','retrieved_at':stamp(i),'request_count':1,'attempts':[{'outcome':'ok','duration_ms':25}],'change':'unchanged' if i else 'unknown','observation_age_minutes':{'n':1,'min':10,'max':10}}}}
def pub(c):
    return {'schema':'nexus-publication-diagnostics-v1','run_id':c['run_id'],'revision':c['revision'],'snapshot_at':c['assembled_at'],'checked_at':c['assembled_at'],'verified':True,'attempts':1,'assembly_to_verified_minutes':0}
def payload(name,value):return {'name':name,'mimeType':'application/json','buffer':json.dumps(value).encode()}
def feed(rows):
    return {'schema':'nexus-capture-history-v1','updated_at':stamp(4),'retention_days':7,'recovery':'ok','truncated':0,'conflicts':0,'entries':rows}
recs=[row(i) for i in range(3)]
entries=[{'attempt':1,'collection':r,'publication':pub(r) if i<2 else None} for i,r in enumerate(recs)]
state={'data':feed(entries),'fail':False}
try:
    with sync_playwright() as p:
        browser=p.chromium.launch();assert browser.version=='159.0.8154.6'
        context=browser.new_context(viewport={'width':390,'height':844},accept_downloads=True)
        req=[];errors=[]
        def route(r):
            req.append(r.request.url)
            if r.request.url==origin:r.continue_()
            elif r.request.url==feed_url:
                assert 'authorization' not in r.request.headers and 'cookie' not in r.request.headers
                r.fulfill(status=503 if state['fail'] else 200,content_type='application/json',body=json.dumps(state['data']))
            else:r.abort()
        context.route('**/*',route)
        page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
        assert page.goto(origin).status==200
        expect(page.locator('#serverStatus')).to_contain_text('Loaded.')
        expect(page.locator('#serverCoverage')).to_contain_text('Coverage ')
        assert not errors, errors
        expect(page.locator('#integrity')).to_contain_text('3 captures')
        assert req==[origin,feed_url],req
        def fit():
            for w in [320,390,1280]:
                page.set_viewport_size({'width':w,'height':844})
                for size in ['16px','32px']:
                    page.evaluate("(size)=>document.documentElement.style.fontSize=size",size)
                    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(w,size)
            page.evaluate("document.documentElement.style.fontSize='16px'")
        fit()
        expect(page.locator('#metrics')).to_contain_text('10 min')
        expect(page.locator('#metrics')).to_contain_text('2 / 3')
        expect(page.locator('#metrics')).to_contain_text('Verified 2 · not verified 0 · missing 1')
        expect(page.locator('#sourceCards')).to_contain_text('DWT')
        expect(page.locator('#cadenceChart svg')).to_have_attribute('role','img')
        expect(page.locator('#operatorAge')).to_contain_text('10 min')
        expect(page.locator('#freshnessChart')).not_to_contain_text('10 min')
        expect(page.locator('#cadenceTarget')).to_contain_text('10 min')
        expect(page.locator('#policyAssessment')).to_contain_text('Insufficient continuous evidence')
        assert page.locator('.assessment').bounding_box()['y'] < page.locator('.scope').bounding_box()['y']
        assert not page.locator('#auxDetails').evaluate('e=>e.open')
        page.locator('[data-range=week]').click()
        expect(page.locator('[data-range=week]')).to_have_attribute('aria-pressed','true')
        assert page.locator('#from').input_value() and page.locator('#to').input_value()
        expect(page.locator('#integrity')).to_contain_text('3 captures')
        page.locator('[data-range=custom]').click()
        assert page.locator('#customFilters').evaluate('e=>e.open')
        assert page.locator('#from').evaluate('e=>e===document.activeElement')
        page.locator('#from').fill('2000-01-01');page.locator('#to').fill('2000-01-02')
        expect(page.locator('#policyAssessment')).to_contain_text('No captures in scope')
        page.locator('#clearFilters').click()
        expect(page.locator('#integrity')).to_contain_text('3 captures')
        expect(page.locator('#findings')).to_contain_text('Insufficient continuous evidence')
        assert not page.locator('#advanced').evaluate('e=>e.open')
        page.locator('#source').select_option('dwt')
        expect(page.locator('#sourceCards article')).to_have_count(1)
        page.locator('#clearFilters').click()
        expect(page.locator('#sourceCards article')).to_have_count(3)
        expect(page.locator('#auxCards article')).to_have_count(5)
        def report():
            with page.expect_download() as d:page.locator('#export').click()
            return json.loads(pathlib.Path(d.value.path()).read_text())
        v=report();assert v['captures']==3 and v['linked_minutes']==20 and v['publication']['missing']==1
        assert v['sources']['dwt']['attempts']==3 and v['scenarios']['dwt']['hypothetical_removed_attempts']==1
        assert v['scenarios']['dwt']['delay'] is None
        # Compare complete exported report to the deployed baseline in separate controlled context.
        import subprocess
        baseline=subprocess.check_output(['git','show','2ca7ef889e032295869f0f61afbd82b83662c1b6:nexus-capture-lab/index.html'])
        bc=browser.new_context(accept_downloads=True)
        def baseline_route(r):
            if r.request.url==origin:r.fulfill(status=200,content_type='text/html',body=baseline)
            elif r.request.url==feed_url:r.fulfill(status=200,content_type='application/json',body=json.dumps(state['data']))
            else:r.abort()
        bc.route('**/*',baseline_route);bp=bc.new_page();bp.goto(origin)
        expect(bp.locator('#serverStatus')).to_contain_text('Loaded.')
        with bp.expect_download() as d:bp.locator('#export').click()
        assert json.loads(pathlib.Path(d.value.path()).read_text())==v
        bc.close()
        # Actual viewport geometry in light and dark; primary comparison is a row on desktop.
        page.set_viewport_size({'width':1280,'height':900})
        boxes=page.locator('#sourceCards article').evaluate_all('es=>es.map(e=>({x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,w:e.getBoundingClientRect().width}))')
        assert len({round(b['y']) for b in boxes})==1 and boxes[0]['x']<boxes[1]['x']<boxes[2]['x']
        page.set_viewport_size({'width':390,'height':844});page.emulate_media(color_scheme='dark')
        boxes=page.locator('#sourceCards article').evaluate_all('es=>es.map(e=>e.getBoundingClientRect().y)')
        assert boxes[0]<boxes[1]<boxes[2]
        fit();page.emulate_media(color_scheme='light')
        # Manual overlap does not duplicate a server attempt; manual older records survive refresh.
        old=row(-1)
        page.locator('#advanced summary').click()
        page.locator('#files').set_input_files([payload('dup.json',recs[0]),payload('old.json',old)])
        expect(page.locator('#integrity')).to_contain_text('4 captures')
        state['data']=feed(entries+[{'attempt':2,'collection':dict(recs[2],assembled_at=stamp(3)), 'publication':None}])
        page.locator('#reloadHistory').click();expect(page.locator('#serverStatus')).to_contain_text('4 captures')
        expect(page.locator('#integrity')).to_contain_text('5 captures')
        assert {x['attempt'] for x in report()['timeline'] if x['run']=='102'}=={1,2}
        state['fail']=True;page.locator('#reloadHistory').click();expect(page.locator('#serverStatus')).to_contain_text('retained')
        expect(page.locator('#integrity')).to_contain_text('5 captures')
        state['fail']=False;state['data']=feed(entries+[entries[0]])
        page.locator('#reloadHistory').click();expect(page.locator('#serverStatus')).to_contain_text('retained')
        expect(page.locator('#integrity')).to_contain_text('5 captures')
        fit()
        page.locator('#reset').click();expect(page.locator('#integrity')).to_contain_text('0 captures')
        expect(page.locator('#export')).to_be_disabled()
        assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
        assert req==[origin,feed_url,feed_url,feed_url,feed_url],req
        assert not errors,errors
        print('PASS functional dashboard assessment, UTC presets, publication denominators, primary/aux separation, independent age scales, rendered geometry, complete baseline report parity, direct feed, refresh, imports, export, responsive, no storage')
        browser.close()
finally:server.shutdown();server.server_close()
