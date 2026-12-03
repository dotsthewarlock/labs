"""Isolated browser acceptance for exact GiftCash candidate; synthetic data only."""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from threading import Thread
from pathlib import Path
import json, time
from datetime import datetime, timezone
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
ROOT=Path.cwd()
def tier(lo,hi,std,bulk):
    return dict(min_amount=lo,max_amount=hi,standard_rate_percent=std,bulk_rate_percent=bulk)
def card(id,name,market,currency,tiers,days=None,physical=False):
    return dict(card_type_id=id,name=name,country_code=market,currency=currency,require_physical=physical,estimated_payout_days=days,tiers=tiers)
FIXTURE=dict(schema_version=1,countries=["CA","US"],rates=[
    card("a","Alpha","CA","CAD",[tier(5,25,0,None),tier(25,100,70,75)],78,True),
    card("b","Beta","CA","CAD",[tier(5,500,55,60)]),
    card("c","Currency mismatch","CA","USD",[tier(5,100,60,61)]),
    card("u","US Synthetic","US","USD",[tier(5,500,80,81)],3)])
MODE="ok"
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path=urlsplit(self.path).path
        headers={}
        if path=="/rates":
            if MODE=="expired":
                status,content=403,{"error":"access_required"}
            elif MODE=="failed":
                status,content=503,{"error":"upstream_network"}
            else:
                status,content=200,{**FIXTURE,"fetched_at":datetime.now(timezone.utc).isoformat()}
                if MODE=="stale": headers["X-Rates-Stale"]="1"
            body=json.dumps(content).encode();mime="application/json"
        else:
            assets={"/":("giftcash/dashboard.html","text/html"),"/app.js":("giftcash/app.js","application/javascript"),"/style.css":("giftcash/style.css","text/css"),"/shared/m3.css":("shared/m3.css","text/css")}
            if path not in assets:
                self.send_error(404);return
            file,mime=assets[path];body=(ROOT/file).read_bytes();status=200
        self.send_response(status);self.send_header("Content-Type",mime);self.send_header("Cache-Control","no-store");self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        for k,v in headers.items(): self.send_header(k,v)
        self.end_headers();self.wfile.write(body)
    def log_message(self,*args): pass
def assert_eq(a,b): assert a==b,(a,b)
def test(browser,width,theme):
    global MODE
    MODE="ok"
    context=browser.new_context(viewport={"width":width,"height":900},color_scheme=theme,accept_downloads=True)
    page=context.new_page()
    errors=[];page.on("pageerror",lambda e: errors.append(str(e)))
    page.goto(URL);page.locator(".data-row").first.wait_for()
    def cells(id):
        return page.locator('[data-card="'+id+'"]').locator("xpath=ancestor::tr").locator("td").all_text_contents()
    def click(s):page.locator(s).click()
    def no_overflow():assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    assert_eq(page.locator("body").get_attribute("data-view"),"compare" if width>=900 else "lookup")
    assert_eq(page.locator(".data-row").count(),3);assert page.locator("body").get_attribute("aria-pressed") is None;no_overflow()
    click('button[data-view="compare"]');assert_eq(page.locator("#head th").count(),8);no_overflow()
    assert_eq(cells("a")[2],"75%");assert_eq(cells("a")[1],"N/A");assert_eq(cells("a")[5],"—");assert_eq(cells("c")[1],"N/A")
    click('[data-sort="d500"]');assert_eq(page.locator(".data-row button[data-card]").first.get_attribute("data-card"),"b")
    click('[data-profile="standard"]');assert_eq(cells("a")[1],"0%")
    click('[data-card="a"]');assert page.locator("#detail-a").is_visible();assert_eq(page.locator('[data-card="a"]').get_attribute("aria-expanded"),"true")
    page.locator('[data-card="a"]').focus();page.keyboard.press("Enter");assert not page.locator("#detail-a").is_visible();assert_eq(page.evaluate("document.activeElement.dataset.card"),"a")
    click('button[data-view="lookup"]');click('[data-profile="bulk"]');click('[data-amount="25"]')
    assert_eq(cells("a")[1],"75%");assert "18.75" in cells("a")[2]
    page.locator("#amount").fill("25.01");assert_eq(cells("a")[1],"75%")
    page.locator("#amount").fill("501");assert_eq(cells("a")[1],"—")
    page.locator("#amount").fill("0");assert_eq(cells("a")[1],"N/A")
    page.locator("#search").fill("Beta");assert_eq(page.locator("body").get_attribute("data-view"),"lookup");assert_eq(page.locator(".data-row").count(),1)
    page.locator("#search").fill("no match");assert page.locator("#empty").is_visible()
    page.locator("#search").fill("");click('[data-market="US"]');assert_eq(page.locator(".data-row").count(),1)
    click('[data-amount="100"]');assert "81.00" in cells("u")[2];no_overflow()
    page.locator("#sort").select_option("name:1")
    with page.expect_download() as d:click("#export")
    data=json.loads(Path(d.value.path()).read_text());assert_eq(len(data["rates"]),4)
    page.reload();page.locator(".data-row").first.wait_for();assert_eq(page.locator("body").get_attribute("data-view"),"lookup")
    assert_eq(page.locator('[data-market="US"]').get_attribute("aria-pressed"),"true");assert_eq(page.locator("#sort").input_value(),"name:1");assert_eq(page.locator("#amount").input_value(),"100")
    # Real browser reload exercises last-good snapshot; no artificial clock or production requests.
    MODE="stale";page.reload();page.wait_for_function("document.querySelector('#status').textContent.includes('Backend returned stale data')");assert_eq(page.locator(".data-row").count(),1)
    MODE="failed";page.reload();page.wait_for_function("document.querySelector('#status').textContent.includes('503')");assert_eq(page.locator(".data-row").count(),1)
    MODE="expired";page.reload();page.wait_for_function("document.querySelector('#status').textContent.includes('Session expired')");assert_eq(page.locator(".data-row").count(),0);assert page.locator("#export").is_disabled();assert page.evaluate("localStorage.getItem('labs.giftcash.rates.v1')===null")
    assert_eq(errors,[]);context.close()
    print(f"PASS Chromium {width}px {theme}: module, matrix, lookup, keyboard, preferences, export, stale, failure, auth expiry, overflow",flush=True)
server=ThreadingHTTPServer(("127.0.0.1",0),Handler);Thread(target=server.serve_forever,daemon=True).start();URL=f"http://127.0.0.1:{server.server_port}/"
try:
    with sync_playwright() as p:
        browser=p.chromium.launch()
        for width,theme in [(1280,"light"),(768,"dark"),(360,"dark")]: test(browser,width,theme)
        browser.close()
finally:server.shutdown()
