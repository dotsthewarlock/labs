"""R1 regression: real isolated Chromium, synthetic attachments, no external services.
Run: python batch-file/tests/smoke.py (optional CHROMIUM_EXECUTABLE, BFC_QA_DIR).
Only Playwright is required beyond the standard library. QR source fixtures are
synthetic; PDF image pixel hashes verify lossless transfer of the known codes.
"""
import base64, contextlib, functools, hashlib, http.server, json, os, pathlib, re, tempfile, threading, urllib.parse, zlib
from playwright.sync_api import sync_playwright, expect
ROOT=pathlib.Path(__file__).resolve().parents[2]
FIXTURES=json.loads(pathlib.Path(__file__).with_name('fixtures.json').read_text())
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
@contextlib.contextmanager
def server(handler):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',0),handler); t=threading.Thread(target=s.serve_forever,daemon=True); t.start()
    try: yield 'http://127.0.0.1:'+str(s.server_port)
    finally:s.shutdown();s.server_close();t.join()
def check(ok,msg):
    if not ok:raise AssertionError(msg)
    print('PASS',msg,flush=True)
def check_pdf(raw,order):
    check(raw.startswith(b'%PDF-1.4\n') and raw.endswith(b'%%EOF\n'),'PDF header/trailer')
    start=int(re.search(rb'startxref\n(\d+)\n%%EOF',raw)[1]);xref=raw[start:].splitlines();check(xref[0]==b'xref','xref offset')
    count=int(xref[1].split()[1]);check(count==3+3*len(order),'PDF object count')
    def obj(n):
        off=int(xref[2+n].split()[0]);end=int(xref[3+n].split()[0]) if n<count-1 else start
        data=raw[off:end];assert data.startswith(f'{n} 0 obj\n'.encode());return data
    check(f'/Count {len(order)}'.encode() in obj(2),'PDF page count')
    for i,f in enumerate(order):
        page,cmd,image=[obj(3+i*3+j) for j in range(3)];head,tail=image.split(b'\nstream\n',1);length=int(re.search(rb'/Length (\d+)',head)[1]);pixels=zlib.decompress(tail[:length]);
        check(hashlib.sha256(pixels).hexdigest()==f['sha256RGB'],f'QR pixels exact, page {i+1}')
        check(f"/Width {f['width']} /Height {f['height']}".encode() in head and b'/Interpolate false' in head,'image dimensions and interpolation')
        assert b'/MediaBox [0 0 612 792]' in page
        m=re.search(rb'([\d.]+) 0\.0000 0\.0000 ([\d.]+) ([\d.]+) ([\d.]+) cm',cmd);assert m
        w,h,x,y=map(float,m.groups());assert x>=35.99 and y>=35.99 and x+w<=576.01 and y+h<=756.01 and abs(w/h-f['width']/f['height'])<0.001
    print('PASS centered, aspect-preserving pages and no clipping',flush=True)
def main():
    with tempfile.TemporaryDirectory() as tmp:
        tmp=pathlib.Path(tmp); png=[]
        for f in FIXTURES:
            p=tmp/f['name'];p.write_bytes(base64.b64decode(f['png']));png.append(p)
        bad=tmp/'corrupt.png';bad.write_bytes(b'\x89PNG\r\n\x1a\ninvalid'); unsupported=tmp/'not-image.txt';unsupported.write_text('synthetic')
        requests=[]
        class Download(http.server.BaseHTTPRequestHandler):
            def log_message(self,*args):pass
            def do_GET(self):
                if not self.path.startswith('/qr?'):self.send_error(404);return
                i=int(urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)['id'][0]);requests.append((i,self.headers.get('Referer')));data=png[i].read_bytes();self.send_response(200);self.send_header('Content-Type','image/png');self.send_header('Content-Disposition',f'attachment; filename="qr-{i:02}.png"');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
        with server(functools.partial(Quiet,directory=str(ROOT))) as origin,server(Download) as source,sync_playwright() as p:
            opts={'headless':True};exe=os.environ.get('CHROMIUM_EXECUTABLE')
            if exe:opts['executable_path']=exe
            b=p.chromium.launch(**opts)
            try:
                print('Chromium',b.version,flush=True)
                for width,height,theme in [(393,852,'dark'),(1366,768,'light')]:
                    ctx=b.new_context(viewport={'width':width,'height':height},color_scheme=theme,has_touch=theme=='dark',is_mobile=theme=='dark',accept_downloads=True)
                    external=[];errors=[]
                    def route(r):
                        if r.request.url.startswith((origin+'/',source+'/', 'blob:','data:')):r.continue_()
                        else:external.append(r.request.url);r.abort()
                    ctx.route('**/*',route);page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
                    page.goto(origin+'/');expect(page.locator('#projects')).to_be_visible();check(page.locator('#projects .project').count()>=3,'root manifest retains existing apps');expect(page.get_by_role('link',name='Decathlon Return Manager — open project')).to_be_visible();expect(page.get_by_role('link',name='Reimbursement Dashboard — open project')).to_be_visible();page.get_by_role('link',name='Batch File Companion — open project').click();page.get_by_role('link',name='Download links').click();expect(page.locator('#batch')).to_be_disabled()
                    urls=[source+f'/qr?id={i}&token=TEST%2B{i}#fragment' for i in range(10)]
                    text='Synthetic email.\n'+'\n\n'.join('QR Code Link: '+u for u in urls)+'\n'+urls[0]
                    count_before=len(requests);page.locator('#paste').fill(text);expect(page.locator('#stats .metric strong')).to_have_text(['11','10','0/10','0/10']);page.locator('#details summary').click();expect(page.locator('#links li')).to_have_count(10);check('TEST%2B' not in page.locator('#links').inner_text(),'masked previews');page.locator('#links button').first.click();expect(page.locator('#links li').first).to_contain_text(urls[0]);page.locator('#links button').first.click();check(len(requests)==count_before,'no prefetch on paste/reveal')
                    parsed=page.evaluate("async t => (await import('./core.js?v=20261203-bfc-r11')).parse(t)",text);check(parsed['urls']==urls,'exact URL fidelity, order and deduplication');check(page.evaluate("async t => (await import('./core.js?v=20261203-bfc-r11')).parse(t).urls",'('+urls[0]+') '+urls[1]+')')==[urls[0],urls[1]+')'],'wrapped punctuation and literal query/fragment fidelity')
                    check(page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),'responsive layout '+theme)
                    downloads=[];page.on('download',lambda d:downloads.append(d));page.locator('#batch').click();expect(page.locator('#stats .metric strong').nth(2)).to_have_text('10/10',timeout=15000);expect(page.locator('#stop')).to_be_hidden(timeout=15000)
                    # Downloads are verified by the test, not by the production app.
                    page.wait_for_timeout(1000);check([i for i,_ in requests[count_before:]]==list(range(10)),'ordered ten native cross-origin requests');check(all(ref is None for _,ref in requests[count_before:]),'no referrer to download origin');check(len(downloads)==10,'ten actual attachment downloads');check(page.locator('#batch').is_disabled(),'no duplicate batch execution')
                    actual=[]
                    for d in downloads:
                        dest=tmp/(theme+'-'+d.suggested_filename);d.save_as(dest);actual.append(dest)
                    actual.sort();page.locator('#details summary').click();page.locator('#pick').set_input_files([str(x) for x in actual]);expect(page.locator('#files li')).to_have_count(10);expect(page.locator('#validation')).to_contain_text('Count matched');expect(page.locator('#export')).to_be_enabled()
                    page.get_by_role('button',name='Remove image 10',exact=True).click();expect(page.locator('#validation')).to_contain_text('Count mismatch');expect(page.locator('#export')).to_be_disabled();page.locator('#partial').check();expect(page.locator('#export')).to_be_enabled()
                    page.locator('#pick').set_input_files([str(bad),str(unsupported),str(actual[9]),str(actual[0])]);expect(page.locator('#files li')).to_have_count(11);expect(page.locator('#importStatus')).to_contain_text('corrupt.png');expect(page.locator('#importStatus')).to_contain_text('not-image.txt');expect(page.locator('#validation')).to_contain_text('1 duplicate');expect(page.locator('#export')).to_be_disabled();page.get_by_role('button',name='Remove image 11',exact=True).click();expect(page.locator('#validation')).to_contain_text('Count matched');expect(page.locator('#export')).to_be_enabled()
                    page.get_by_role('button',name='Move image 1 down',exact=True).click();expect(page.locator('#files li').first).to_contain_text(theme+'-qr-01.png');check(page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),'imported thumbnail layout '+theme)
                    ctx.set_offline(True)
                    with page.expect_download(timeout=30000) as event:page.locator('#export').click()
                    out=tmp/f'{theme}-export.pdf';event.value.save_as(out);check_pdf(out.read_bytes(),[FIXTURES[1],FIXTURES[0],*FIXTURES[2:]])
                    check(page.evaluate('localStorage.length===0 && sessionStorage.length===0'),'no browser storage');check(not external,'no unauthorized external requests');check(not errors,'no uncaught browser errors')
                    qa=pathlib.Path(os.environ.get('BFC_QA_DIR',str(tmp)));qa.mkdir(parents=True,exist_ok=True);page.screenshot(path=str(qa/f'bfc-{theme}.png'),full_page=True);(qa/f'bfc-{theme}.pdf').write_bytes(out.read_bytes())
                    page.once('dialog',lambda d:d.accept());page.locator('#reset').click();expect(page.locator('#paste')).to_have_value('');expect(page.locator('#files li')).to_have_count(0);expect(page.locator('#frames iframe')).to_have_count(0);ctx.close()
                ctx=b.new_context(accept_downloads=True);pg=ctx.new_page();pg.goto(origin+'/batch-file/links.html');pg.locator('#paste').fill(source+'/qr?id=0');pg.locator('#details summary').click();count=len(requests);pg.get_by_role('button',name='Download',exact=True).click();pg.wait_for_timeout(1000);check(len(requests)==count+1 and requests[-1]==(0,None),'individual native request fallback');expect(pg.locator('#links li').first).to_contain_text('initiated');ctx.close()
            finally:b.close()
if __name__=='__main__':main()
