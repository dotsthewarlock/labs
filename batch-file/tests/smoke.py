"""Local-only image import and PDF fidelity regression; synthetic fixtures."""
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
    with tempfile.TemporaryDirectory() as tmp,server(functools.partial(Quiet,directory=str(ROOT))) as origin,sync_playwright() as p:
        tmp=pathlib.Path(tmp);opts={'headless':True}
        if os.environ.get('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
        b=p.chromium.launch(**opts)
        try:
            for width,height,theme in [(393,852,'dark'),(1366,768,'light')]:
                ctx=b.new_context(viewport={'width':width,'height':height},color_scheme=theme,has_touch=theme=='dark',is_mobile=theme=='dark',accept_downloads=True)
                external=[];errors=[];requests=[]
                def route(r):
                    requests.append(r.request.url)
                    if r.request.url.startswith((origin+'/', 'blob:','data:')):r.continue_()
                    else:external.append(r.request.url);r.abort()
                ctx.route('**/*',route);page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
                page.goto(origin+'/');expect(page.locator('#projects')).to_be_visible()
                expect(page.get_by_role('link',name='Decathlon Return Manager — open project')).to_be_visible()
                expect(page.get_by_role('link',name='Reimbursement Dashboard — open project')).to_be_visible()
                page.get_by_role('link',name='Batch File Companion — open project').click()
                expect(page.locator('#pick')).to_be_enabled();expect(page.locator('#export')).to_be_disabled()
                check(page.locator('#paste,#direct,#batch,iframe').count()==0,'obsolete acquisition UI absent')
                check(page.evaluate("""async()=>{const m=await import('./core.js?v=20261204-bfc-r13');return !('parse'in m)&&!('mask'in m)}"""),'URL parsing removed')
                csp=page.locator('meta[http-equiv="Content-Security-Policy"]').get_attribute('content')
                check("connect-src 'none'" in csp and 'frame-src' not in csp,'network and frame permission removed')
                check(page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),'responsive layout '+theme)
                def upload(i):
                    f=FIXTURES[i];return {'name':f['name'],'mimeType':'image/png','buffer':base64.b64decode(f['png'])}
                def reset():
                    page.once('dialog',lambda d:d.accept());page.locator('#reset').click();expect(page.locator('#files li')).to_have_count(0)
                # Local images can be exported without an expected count, even offline.
                ctx.set_offline(True)
                page.locator('#pick').set_input_files([upload(i) for i in range(10)]);expect(page.locator('#files li')).to_have_count(10)
                page.get_by_role('button',name='Move image 1 down',exact=True).click()
                with page.expect_download(timeout=30000) as event:page.locator('#export').click()
                out=tmp/f'{theme}-export.pdf';event.value.save_as(out);check_pdf(out.read_bytes(),[FIXTURES[1],FIXTURES[0],*FIXTURES[2:]])
                expect(page.locator('#saveImages')).to_be_visible()
                qa=pathlib.Path(os.environ.get('BFC_QA_DIR',str(tmp)));qa.mkdir(parents=True,exist_ok=True);page.screenshot(path=str(qa/f'bfc-r13-{theme}.png'),full_page=True)
                reset();downloads=[];page.on('download',lambda d:downloads.append(d))
                page.locator('#expectedImages').fill('2');page.locator('#auto').check()
                page.locator('#pick').set_input_files(upload(0));expect(page.locator('#files li')).to_have_count(1);expect(page.locator('#export')).to_be_enabled();expect(page.locator('#snackbar')).to_contain_text('1 of 2 expected')
                page.locator('#pick').set_input_files({'name':'invalid.png','mimeType':'image/png','buffer':b'bad'});expect(page.locator('#importStatus')).to_contain_text('invalid.png')
                page.locator('#pick').set_input_files(upload(1));expect(page.locator('#files li')).to_have_count(2);page.wait_for_timeout(250);check(not downloads,'invalid import blocks automatic export');expect(page.locator('#export')).to_be_enabled()
                expect(page.locator('#snackbar')).to_contain_text('Review import notices');expect(page.locator('#snackbar')).to_have_text('',timeout=6000)
                reset();page.locator('#expectedImages').fill('2');page.locator('#auto').check()
                page.locator('#pick').set_input_files([upload(0),upload(0)]);expect(page.locator('#validation')).to_contain_text('duplicate');expect(page.locator('#export')).to_be_enabled();check(not downloads,'duplicate blocks auto export')
                reset();page.locator('#expectedImages').fill('2');page.locator('#auto').check()
                with page.expect_download(timeout=30000) as event:page.locator('#pick').set_input_files([upload(1),upload(0)])
                out=tmp/f'{theme}-auto.pdf';event.value.save_as(out);check_pdf(out.read_bytes(),[FIXTURES[1],FIXTURES[0]])
                page.get_by_role('button',name='Remove image 2',exact=True).click();expect(page.locator('#saveImages')).to_be_hidden()
                page.locator('#pick').set_input_files(upload(0));expect(page.locator('#files li')).to_have_count(2);page.wait_for_timeout(300);check(len(downloads)==1,'same ordered set auto-exported once')
                check(page.evaluate('localStorage.length===0 && sessionStorage.length===0'),'session only')
                check(not external and not errors,'no external traffic or runtime errors')
                ctx.close()
        finally:b.close()
if __name__=='__main__':main()
