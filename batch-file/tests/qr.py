"""Synthetic-only screenshot regression, real fallback decoding and native adapter contract."""
from smoke import *
import subprocess
def main():
    with server(functools.partial(Quiet,directory=str(ROOT))) as origin,sync_playwright() as p:
        opts={'headless':True}
        if os.environ.get('CHROMIUM_EXECUTABLE'):opts['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
        b=p.chromium.launch(**opts)
        try:
            for native in (False,True):
                ctx=b.new_context(viewport={'width':393 if not native else 1366,'height':852},accept_downloads=True,color_scheme='dark' if not native else 'light')
                requests=[];errors=[]
                def route(r):
                    if r.request.url.startswith((origin+'/','blob:','data:')):r.continue_()
                    else:requests.append(r.request.url);r.abort()
                ctx.route('**/*',route)
                if not native:ctx.add_init_script("Object.defineProperty(window,'BarcodeDetector',{value:undefined,configurable:true})")
                else:ctx.add_init_script("""window.BarcodeDetector=class{static async getSupportedFormats(){return ['qr_code']}async detect(c){const a=c.getContext('2d').getImageData(0,0,c.width,c.height),r=jsQR(a.data,a.width,a.height);if(!r)return [];const l=r.location;return [{rawValue:r.data,cornerPoints:[l.topLeftCorner,l.topRightCorner,l.bottomRightCorner,l.bottomLeftCorner]}]}}""")
                page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.goto(origin+'/batch-file/screenshots.html')
                # 1080 x 7706, ten QR fixtures near the right edge, source order.
                raw=page.evaluate("""async fixtures=>{const c=document.createElement('canvas');c.width=1080;c.height=7706;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingEnabled=false;for(let i=0;i<fixtures.length;i++){const im=new Image();im.src='data:image/png;base64,'+fixtures[i].png;await im.decode();x.drawImage(im,700,300+i*735,290,290);if(i===4){x.fillStyle='#1474b8';x.fillRect(840,440+i*735,10,10)}x.fillStyle='#183b78';x.font='32px sans-serif';x.fillText('SYNTHETIC TEST PASS',35,390+i*735);x.fillStyle='#fff'}return c.toDataURL().split(',')[1]}""",FIXTURES)
                upload={'name':'synthetic-scroll.png','mimeType':'image/png','buffer':base64.b64decode(raw)}
                page.locator('#expected').fill('10');page.locator('#autoQr').check()
                with page.expect_download(timeout=140000) as event:
                    page.locator('#screens').set_input_files(upload)
                    expect(page.locator('#screens')).to_be_enabled(timeout=130000)
                    print('QR result:',page.locator('#qrCount').inner_text(),page.locator('#qrStatus').inner_text(),flush=True)
                    expect(page.locator('#qrFiles li')).to_have_count(10)
                    expect(page.locator('#saveQr')).to_be_visible()
                with tempfile.TemporaryDirectory() as d:
                    dest=pathlib.Path(d)/'out.pdf';event.value.save_as(dest);data=dest.read_bytes()
                    check(b'/Count 10 /Kids' in data,'ten-page PDF')
                    # Re-decode embedded lossless RGB pixels, not merely page count.
                    images=page.evaluate("""async bytes=>{const raw=Uint8Array.from(atob(bytes),c=>c.charCodeAt(0)),text=new TextDecoder('latin1').decode(raw),start=Number(text.match(/startxref\\n(\\d+)/)[1]),lines=text.slice(start).split('\\n'),out=[];for(let i=0;i<10;i++){const off=Number(lines[2+5+i*3].split(' ')[0]),end=text.indexOf('\\nstream\\n',off),head=text.slice(off,end),w=Number(head.match(/\\/Width (\\d+)/)[1]),h=Number(head.match(/\\/Height (\\d+)/)[1]),len=Number(head.match(/\\/Length (\\d+)/)[1]),rgb=new Uint8Array(await new Response(new Blob([raw.slice(end+8,end+8+len)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()),rgba=new Uint8ClampedArray(w*h*4);for(let a=0,b=0;a<rgb.length;a+=3,b+=4){rgba[b]=rgb[a];rgba[b+1]=rgb[a+1];rgba[b+2]=rgb[a+2];rgba[b+3]=255}out.push(jsQR(rgba,w,h)?.data)}return out}""",base64.b64encode(data).decode())
                    check(images==[f['payload'] for f in FIXTURES],'PDF crops independently decoded in source order')
                expect(page.locator('#qrFiles li')).to_have_count(10)
                expect(page.locator('#decoderStatus')).to_contain_text('Native' if native else 'jsQR')
                with page.expect_download(timeout=30000) as event:page.locator('#vectorQr').click()
                with tempfile.TemporaryDirectory() as d:
                    target=pathlib.Path(d)/'vector.pdf';event.value.save_as(target);raw=target.read_bytes()
                    check(b'/Count 10 /Kids' in raw and b'/Subtype /Image' not in raw,'true ten-page vector PDF')
                    subprocess.run(['pdftoppm','-r','144','-png',str(target),str(pathlib.Path(d)/'page')],check=True,timeout=60)
                    pages=sorted(pathlib.Path(d).glob('page-*.png'));check(len(pages)==10,'independent PDF renderer page count')
                    decoded=[]
                    for image in pages:
                        decoded.append(page.evaluate("""async b=>{const im=new Image();im.src='data:image/png;base64,'+b;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return jsQR(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height)?.data}""",base64.b64encode(image.read_bytes()).decode()))
                    check(decoded==[f['payload'] for f in FIXTURES],'rendered vector PDF pages decode in order')
                check(page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),'responsive QR workspace')
                downloads=[];page.on('download',lambda d:downloads.append(d))
                page.locator('#screens').set_input_files(upload);expect(page.locator('#screens')).to_be_enabled(timeout=120000);expect(page.locator('#qrFiles li')).to_have_count(10);check(not downloads,'duplicate screenshot does not auto-export again')
                page.once('dialog',lambda d:d.accept());page.locator('#clearQr').click();page.locator('#expected').fill('11');page.locator('#autoQr').check()
                page.locator('#screens').set_input_files(upload);expect(page.locator('#screens')).to_be_enabled(timeout=120000);expect(page.locator('#qrFiles li')).to_have_count(10);expect(page.locator('#exportQr')).to_be_enabled();check(not downloads,'incomplete batch blocks automatic export');expect(page.locator('#snackbar')).to_contain_text('10 of 11 expected');expect(page.locator('#snackbar')).to_have_text('',timeout=6000)
                check(page.evaluate('localStorage.length===0 && sessionStorage.length===0'),'no persisted screenshot data')
                # An actual clipped symbol must not be counted as verified.
                page.once('dialog',lambda d:d.accept());page.locator('#clearQr').click()
                page.locator('#expected').fill('1');page.locator('#autoQr').check()
                clipped=page.evaluate("""async f=>{const im=new Image();im.src='data:image/png;base64,'+f.png;await im.decode();const c=document.createElement('canvas');c.width=70;c.height=145;c.getContext('2d').drawImage(im,0,0);return c.toDataURL().split(',')[1]}""",FIXTURES[0])
                page.locator('#screens').set_input_files({'name':'clipped.png','mimeType':'image/png','buffer':base64.b64decode(clipped)})
                expect(page.locator('#screens')).to_be_enabled(timeout=30000);expect(page.locator('#qrFiles li')).to_have_count(0);expect(page.locator('#qrCount')).to_contain_text('no verified QR codes');expect(page.locator('#exportQr')).to_be_disabled()
                check(not downloads,'clipped code does not auto-export')
                page.once('dialog',lambda d:d.accept());page.locator('#clearQr').click()
                page.locator('#expected').fill('10');page.locator('#autoQr').check()
                page.locator('#screens').set_input_files(upload);page.locator('#cancelQr').click()
                expect(page.locator('#screens')).to_be_enabled(timeout=30000);expect(page.locator('#qrCount')).to_contain_text('Scan cancelled');check(not downloads,'cancel prevents automatic export')
                check(not requests and not errors,'no external traffic or runtime errors');ctx.close()
        finally:b.close()
if __name__=='__main__':main()
