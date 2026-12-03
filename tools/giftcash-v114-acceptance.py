"""Targeted GiftCash v1.1.3 independent-market Chromium acceptance. Synthetic, loopback-only."""
from pathlib import Path
from datetime import datetime, timezone, timedelta
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
import json
root=Path.cwd()
def accepted(c, stale=False, expired=False):
    ts=(datetime.now(timezone.utc)-timedelta(hours=25 if expired else 0,minutes=6 if stale else 0)).isoformat()
    return dict(status='stale' if stale else 'available',coverage='guarded_unverified',fetched_at=ts,error='upstream_http_503' if stale else None,rates=[dict(card_type_id=c+'1',name='Synthetic '+c,country_code=c,currency='CAD' if c=='CA' else 'USD',require_physical=False,estimated_payout_days=None,tiers=[dict(tier_id=c+'a',min_amount=5,max_amount=25,standard_rate_percent=0,bulk_rate_percent=None,effective_rate_percent=0),dict(tier_id=c+'b',min_amount=25,max_amount=500,standard_rate_percent=80,bulk_rate_percent=81,effective_rate_percent=81)])])
def unavailable(c): return dict(status='unavailable',coverage='suspected_incomplete',fetched_at=None,error='upstream_saturated_'+c.lower(),rates=[])
def response(ca,us): return dict(schema_version=2,retrieval_version=4,markets={'CA':ca,'US':us})
payload=response(accepted('CA'),unavailable('US'));code=200;checks=[]
def check(name): checks.append(name);print('PASS '+name,flush=True)
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=='/rates':
            body=json.dumps(payload).encode();status=code;mime='application/json'
        else:
            f={'/':('giftcash/dashboard.html','text/html'),'/style.css':('giftcash/style.css','text/css'),'/app.js':('giftcash/app.js','application/javascript'),'/shared/m3.css':('shared/m3.css','text/css')}.get(path)
            if not f:self.send_error(404);return
            body=(root/f[0]).read_bytes();status=200;mime=f[1]
        self.send_response(status);self.send_header('Content-Type',mime+'; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers();self.wfile.write(body)
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
origin='http://127.0.0.1:'+str(server.server_port)
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        print('Chromium',browser.version,flush=True)
        page=browser.new_page(viewport={'width':360,'height':800},accept_downloads=True,color_scheme='dark');errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
        page.add_init_script("localStorage.setItem('labs.giftcash.rates.v2',JSON.stringify({schema_version:1,retrieval_version:2,rates:[{name:'Legacy'}]}))")
        page.goto(origin+'/');expect(page.locator('#count')).to_have_text('1 card types');expect(page.locator('#market-summary')).to_have_text('CA: available · US: unavailable');expect(page.locator('#status')).to_contain_text('Catalogue completeness unverified');expect(page.get_by_text('Synthetic CA',exact=True)).to_be_visible();check('mobile CA available and explicit coverage')
        page.get_by_role('button',name='US',exact=True).click();expect(page.locator('#empty')).to_contain_text('upstream_saturated_us');expect(page.locator('#table-wrap')).to_be_hidden();expect(page.locator('#export')).to_be_enabled();check('US withheld; independent CA export remains enabled')
        with page.expect_download() as d:page.locator('#export').click()
        data=json.loads(d.value.path().read_text());assert data['retrieval_version']==4 and data['markets']['US']['rates']==[] and len(data['markets']['CA']['rates'])==1 and data['markets']['CA']['fetched_at'];check('export has per-market timestamp and unavailable metadata')
        page.get_by_role('button',name='CA',exact=True).click();page.locator('#amount').fill('25');expect(page.locator('.rate-cell')).to_have_text('81%');check('shared boundary chooses highest bulk rate')
        page.set_viewport_size({'width':1280,'height':800});page.get_by_role('button',name='Compare',exact=True).click();expect(page.locator('#head')).to_contain_text('$500');assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');check('desktop compare still works; no document overflow')
        payload=response(unavailable('CA'),accepted('US',stale=True));page.reload();expect(page.locator('#market-summary')).to_have_text('CA: unavailable · US: stale');page.get_by_role('button',name='US',exact=True).click();expect(page.locator('#status')).to_contain_text('Stale');expect(page.locator('#status')).to_contain_text('upstream_http_503');check('reverse failure and stale state')
        payload=response(unavailable('CA'),unavailable('US'));code=503;page.reload();expect(page.locator('#market-summary')).to_have_text('CA: unavailable · US: unavailable');expect(page.locator('#export')).to_be_disabled();check('typed 503 clears prior accepted rates')
        payload=response(accepted('CA',expired=True),unavailable('US'));code=200;page.reload();page.get_by_role('button',name='CA',exact=True).click();expect(page.locator('#empty')).to_contain_text('snapshot_expired');expect(page.locator('#export')).to_be_disabled();check('expired snapshot withheld')
        payload=response(accepted('CA'),accepted('US'));page.reload();expect(page.locator('#export')).to_be_enabled();code=403;payload={'error':'access_required'};page.reload();expect(page.locator('#export')).to_be_disabled();expect(page.locator('#status')).to_contain_text('Session expired');assert page.evaluate("localStorage.getItem('labs.giftcash.rates.v4')===null && localStorage.getItem('labs.giftcash.rates.v2')!==null");check('auth expiry clears v4 and preserves rollback namespace')
        code=200;ca=accepted('CA');ca['fetched_at']=(datetime.now(timezone.utc)+timedelta(seconds=30)).isoformat();payload=response(ca,unavailable('US'));page.reload();page.get_by_role('button',name='CA',exact=True).click();expect(page.locator('#count')).to_have_text('1 card types');expect(page.locator('#status')).not_to_contain_text('invalid response');check('bounded future timestamp accepted')
        ca=accepted('CA');ca['fetched_at']=(datetime.now(timezone.utc)+timedelta(seconds=120)).isoformat();payload=response(ca,unavailable('US'));page.reload();expect(page.locator('#status')).to_contain_text('ca_timestamp_future');expect(page.locator('#status')).to_contain_text('Stale');check('excessive future timestamp rejected; old cache retained')
        with page.expect_download() as d:page.locator('#diagnostics').click()
        diag=json.loads(d.value.path().read_text());assert diag['app_version']=='1.1.4' and diag['events'][-1]['code']=='ca_timestamp_future' and diag['events'][-1]['snapshot_age_ms']['CA']< -60000
        assert all(set(e)=={'at','source','code','status','snapshot_age_ms'} for e in diag['events']);assert 'Synthetic CA' not in json.dumps(diag);check('sanitized diagnostics export')
        payload=response(accepted('CA'),unavailable('US'));page.reload();expect(page.locator('#count')).to_have_text('1 card types');expect(page.locator('#status')).not_to_contain_text('invalid response');check('recovery after invalid response')
        us=accepted('US');us['coverage']='partial_known_ids';us['known_count']=350;us['validated_count']=1;us['rates'][0]['fetched_at']=us['fetched_at'];payload=response(accepted('CA'),us);payload['retrieval_diagnostics']=[dict(market='US',type='filtered',requested_count=25,returned_count=25,tier_count=104,missing_count=0,next_batch_size=50,code='accepted',duration_ms=429,secret='must-not-export')]
        page.reload();page.get_by_role('button',name='US',exact=True).click();expect(page.locator('#status')).to_contain_text('Partial coverage');expect(page.locator('#status')).to_contain_text('1 / 350 discovered card types');expect(page.locator('#market-summary')).to_contain_text('US: available (partial)');expect(page.get_by_text('Synthetic US',exact=True)).to_be_visible();check('partial coverage label in compare')
        page.get_by_role('button',name='Lookup',exact=True).click();page.locator('#amount').fill('1');expect(page.locator('.rate-cell')).to_have_text('N/A');expect(page.locator('.rate-cell')).to_have_attribute('title','Denomination not in retrieved tiers');check('missing denomination not treated as unsupported')
        with page.expect_download() as d:page.locator('#export').click()
        exported=json.loads(d.value.path().read_text());assert exported['markets']['US']['coverage']=='partial_known_ids' and exported['markets']['US']['rates'][0]['fetched_at'];check('partial export preserves batch timestamp')
        with page.expect_download() as d:page.locator('#diagnostics').click()
        diag=json.loads(d.value.path().read_text());assert diag['retrieval_events'][0]['requested_count']==25 and 'must-not-export' not in json.dumps(diag);check('retrieval diagnostic allowlist')
        assert not errors,errors;check('no page errors');browser.close()
finally:
    server.shutdown();server.server_close()
print(f'{len(checks)}/{len(checks)} targeted Chromium checks passed',flush=True)
