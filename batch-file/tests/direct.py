"""R1.1 direct acquisition: synthetic HTTPS server and real CORS enforcement."""
import ssl, subprocess
from smoke import *

@contextlib.contextmanager
def secure_server(handler,tmp):
    cert=tmp/'cert.pem';key=tmp/'key.pem'
    subprocess.run(['openssl','req','-x509','-newkey','rsa:2048','-nodes','-keyout',str(key),'-out',str(cert),'-days','1','-subj','/CN=localhost'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    s=http.server.ThreadingHTTPServer(('127.0.0.1',0),handler)
    tls=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);tls.load_cert_chain(cert,key);s.socket=tls.wrap_socket(s.socket,server_side=True)
    t=threading.Thread(target=s.serve_forever,daemon=True);t.start()
    try:yield 'https://127.0.0.1:'+str(s.server_port)
    finally:s.shutdown();s.server_close();t.join()

def main():
    with tempfile.TemporaryDirectory() as d:
        tmp=pathlib.Path(d);png=[base64.b64decode(f['png']) for f in FIXTURES];requests=[]
        class Source(http.server.BaseHTTPRequestHandler):
            def log_message(self,*args):pass
            def do_GET(self):
                path=urllib.parse.urlsplit(self.path).path;requests.append((path,self.headers.get('Cookie'),self.headers.get('Referer'),self.headers.get('Authorization')))
                if path=='/redirect':
                    self.send_response(302);self.send_header('Location','/image/0');self.send_header('Access-Control-Allow-Origin','*');self.end_headers();return
                if path=='/slow':
                    import time;time.sleep(3)
                data=png[int(path.split('/')[-1])] if path.startswith('/image/') else png[0]
                if path=='/corrupt':data=b'not an image'
                self.send_response(200)
                if path!='/denied':self.send_header('Access-Control-Allow-Origin','*')
                self.send_header('Content-Type','image/png')
                if path=='/oversize':self.send_header('Content-Length',str(26*1024*1024))
                else:self.send_header('Content-Length',str(len(data)))
                self.end_headers()
                try:self.wfile.write(data)
                except (BrokenPipeError,ConnectionResetError,ssl.SSLError):pass
        with server(functools.partial(Quiet,directory=str(ROOT))) as origin,secure_server(Source,tmp) as source,sync_playwright() as p:
            opts={'headless':True}
            if os.environ.get('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
            b=p.chromium.launch(**opts)
            try:
                for width,height,theme in [(393,852,'dark'),(1366,768,'light')]:
                    ctx=b.new_context(viewport={'width':width,'height':height},color_scheme=theme,accept_downloads=True,ignore_https_errors=True)
                    external=[];errors=[]
                    def route(r):
                        if r.request.url.startswith((origin+'/',source+'/','blob:','data:')):r.continue_()
                        else:external.append(r.request.url);r.abort()
                    ctx.route('**/*',route);page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
                    def fresh(paths):
                        page.goto(origin+'/batch-file/links.html');page.locator('#paste').fill('\n'.join(source+x for x in paths))
                    fresh(['/image/'+str(i) for i in range(10)])
                    check(page.locator('#direct').is_enabled(),'direct available for HTTPS')
                    n=len(requests);page.wait_for_timeout(100);check(len(requests)==n,'no speculative requests')
                    ctx.add_cookies([{'name':'private','value':'synthetic','url':source}])
                    with page.expect_download(timeout=30000) as e:page.locator('#direct').click()
                    out=tmp/(theme+'-direct.pdf');e.value.save_as(out);check_pdf(out.read_bytes(),FIXTURES)
                    check([r[0] for r in requests[n:]]==['/image/'+str(i) for i in range(10)],'direct ordered requests exactly once')
                    check(all(r[1:]==(None,None,None) for r in requests[n:]),'no cookies, referrer or authorization')
                    expect(page.locator('#direct')).to_be_disabled();expect(page.locator('#batch')).to_be_disabled()
                    check(page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),'responsive direct controls '+theme)
                    qa=pathlib.Path(os.environ.get('BFC_QA_DIR',str(tmp)));qa.mkdir(parents=True,exist_ok=True);page.screenshot(path=str(qa/f'bfc-r11-{theme}.png'),full_page=True)
                    for failure in ['/denied','/redirect','/corrupt','/oversize']:
                        fresh(['/image/1',failure,'/image/2']);n=len(requests);page.locator('#direct').click()
                        expect(page.locator('#stop')).to_be_hidden(timeout=15000);expect(page.locator('#files li')).to_have_count(1)
                        check([r[0] for r in requests[n:]]==['/image/1',failure],'stop without retry or redirect: '+failure)
                        expect(page.locator('#batch')).to_have_text('Download remaining 1');expect(page.locator('#direct')).to_be_disabled()
                        expect(page.locator('#export')).to_be_disabled()
                        page.locator('#details summary').click();expect(page.locator('#links li').nth(1)).to_contain_text('outcome uncertain')
                    fresh(['/slow','/image/2']);n=len(requests);page.locator('#direct').click()
                    for _ in range(100):
                        if len(requests)>n:break
                        page.wait_for_timeout(20)
                    check(len(requests)==n+1,'slow request started');page.locator('#stop').click();expect(page.locator('#stop')).to_be_hidden(timeout=5000)
                    check([r[0] for r in requests[n:]]==['/slow'],'cancel prevents subsequent requests');expect(page.locator('#batch')).to_have_text('Download remaining 1')
                    fresh(['/image/0','/image/1']);page.locator('#auto').check()
                    def upload(i,name=None):
                        return {'name':name or f'qr-{i}.png','mimeType':'image/png','buffer':png[i]}
                    downloads=[];page.on('download',lambda d:downloads.append(d))
                    page.locator('#pick').set_input_files(upload(0));expect(page.locator('#files li')).to_have_count(1);check(not downloads,'incomplete import suppresses auto export')
                    page.locator('#pick').set_input_files({'name':'invalid.png','mimeType':'image/png','buffer':b'bad'});expect(page.locator('#importStatus')).to_contain_text('invalid.png')
                    page.locator('#pick').set_input_files(upload(1));expect(page.locator('#files li')).to_have_count(2);page.wait_for_timeout(300);check(not downloads,'unresolved invalid import suppresses auto export')
                    fresh(['/image/0','/image/1']);expect(page.locator('#auto')).not_to_be_checked();page.locator('#auto').check()
                    page.locator('#pick').set_input_files([upload(0),upload(0,'copy.png')]);expect(page.locator('#validation')).to_contain_text('duplicate');page.wait_for_timeout(300);check(not downloads,'duplicates suppress auto export')
                    fresh(['/image/0','/image/1']);page.locator('#auto').check()
                    with page.expect_download(timeout=15000) as e:page.locator('#pick').set_input_files([upload(1),upload(0)])
                    out=tmp/(theme+'-auto.pdf');e.value.save_as(out);check_pdf(out.read_bytes(),[FIXTURES[1],FIXTURES[0]])
                    expect(page.locator('#export')).to_be_enabled()
                    page.get_by_role('button',name='Remove image 2',exact=True).click();page.locator('#pick').set_input_files(upload(0));expect(page.locator('#files li')).to_have_count(2);page.wait_for_timeout(500)
                    check(len(downloads)==1,'same ordered set automatically exported exactly once')
                    check(page.evaluate('localStorage.length===0 && sessionStorage.length===0'),'session only')
                    check(not external and not errors,'no unexpected network or runtime errors')
                    ctx.close()
            finally:b.close()
if __name__=='__main__':main()
