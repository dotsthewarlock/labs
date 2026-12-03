import json, pathlib, threading, http.server, functools
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright, expect
root=pathlib.Path('nexus-capture-lab').resolve()
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin=f'http://127.0.0.1:{server.server_port}/'
def stamp(i): return (datetime(2026,12,3,12,tzinfo=timezone.utc)+timedelta(minutes=i*10)).isoformat().replace('+00:00','Z')
def row(i):
    return {'schema':'nexus-capture-diagnostics-v1','run_id':str(100+i),'revision':'a'*40,'trigger':'schedule','assembled_at':stamp(i),'previous_snapshot_at':stamp(i-1) if i else None,'configured_interval_minutes':10,'sources':{'dwt':{'state':'fetched','retrieved_at':stamp(i),'request_count':1,'attempts':[{'outcome':'ok','duration_ms':25}],'change':'unchanged' if i else 'unknown','observation_age_minutes':{'n':1,'min':10,'max':10}}}}
def payload(name,value): return {'name':name,'mimeType':'application/json','buffer':json.dumps(value).encode()}
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        assert browser.version=='159.0.8154.6',browser.version
        context=browser.new_context(viewport={'width':390,'height':844},accept_downloads=True)
        req=[];errors=[]
        def route(r):
            req.append(r.request.url)
            if r.request.url==origin:r.continue_()
            else:r.abort()
        context.route('**/*',route)
        page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
        assert page.goto(origin).status==200
        expect(page.locator('h1')).to_have_text('Capture Diagnostics Lab')
        def fit():
            for w in [320,390,1280]:
                page.set_viewport_size({'width':w,'height':844})
                for size in ['16px','32px']:
                    page.evaluate("(size)=>document.documentElement.style.fontSize=size",size)
                    actual=page.evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth})')
                    assert actual['scroll']<=w+1,(w,size,actual)
            page.evaluate("document.documentElement.style.fontSize='16px'")
        fit()
        recs=[row(i) for i in range(3)]
        pub={'schema':'nexus-publication-diagnostics-v1','run_id':'101','checked_at':'2026-12-03T12:11:00Z','verified':True,'attempts':1,'assembly_to_verified_minutes':1}
        page.locator('#files').set_input_files([payload(str(i)+'.json',r) for i,r in enumerate(recs)])
        expect(page.locator('#status')).to_contain_text('Processed 3 files')
        page.locator('#files').set_input_files([payload('pub.json',pub),payload('dup.json',recs[0])])
        expect(page.locator('#status')).to_contain_text('Processed 5 files')
        expect(page.locator('#integrity')).to_contain_text('3 captures')
        expect(page.locator('#integrity')).to_contain_text('1 duplicates')
        with page.expect_download() as d: page.locator('#export').click()
        report=json.loads(pathlib.Path(d.value.path()).read_text())
        assert report['captures']==3 and report['linked_minutes']==20 and report['capture_interval_minutes']['median']==10
        assert report['publication']['verified']==1 and report['publication']['missing']==2
        assert report['sources']['dwt']['attempts']==3 and report['scenarios']['dwt']['hypothetical_removed_attempts']==1
        assert report['scenarios']['dwt']['delay'] is None and report['scenarios']['dwt']['availability'] is None
        fit()
        conflict=dict(recs[1],duration_ms=99)
        page.locator('#files').set_input_files([payload('conflict.json',conflict),payload('bad.json',{'schema':'<script>alert(1)</script>'})])
        expect(page.locator('#status')).to_contain_text('Processed 7 files')
        expect(page.locator('#integrity')).to_contain_text('1 conflicts quarantined')
        expect(page.locator('#integrity')).to_contain_text('1 rejected')
        expect(page.locator('#integrity')).to_contain_text('0 linked')
        page.locator('#reset').click();expect(page.locator('#integrity')).to_contain_text('0 captures')
        expect(page.locator('#export')).to_be_disabled()
        assert page.evaluate('localStorage.length===0 && sessionStorage.length===0')
        assert req==[origin],req
        assert not errors,errors
        print('PASS standalone HTTP origin; 320/390/1280px and 200% text; cumulative import, duplicate/conflict, stats, scenario abstention, export, reset, no network or storage')
        browser.close()
finally:server.shutdown();server.server_close()
