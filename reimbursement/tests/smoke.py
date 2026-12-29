"""Synthetic R2 Chromium acceptance; reuse maintained Labs toolkit helpers."""
import json, os, pathlib, sys, shutil
from playwright.sync_api import sync_playwright, expect
ROOT=pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools'))
from toolkit import serve
from smoke import context,record,no_overflow,shot,check
KEY='labs.reimbursement.v1'
SHOTS=pathlib.Path('/tmp/labs-smoke')
def fixture():
    base=dict(confirmation='SYNTH-A1',merchant='Delta',event='Example Meeting',location='Example City',category='airfare',route='AAA-BBB',purchase_date='2025-01-01',travel_start='2025-01-02',travel_end='2025-01-02',date_precision='confirmed',amount=125,currency='USD',amount_basis='documented',document_status='available',claim_status='unverified',references=['example.pdf'],identifiers=['Ticket 0000000000000'],details='Example only',notes='')
    return dict(schema_version=1,dataset_id='synthetic-test',records=[dict(base,id='TEST-A'),dict(base,id='TEST-B',confirmation=None,merchant=None,identifiers=[],travel_start='2025-02-01',travel_end='2025-02-03',date_precision='search_window',amount=None,currency=None,amount_basis='unknown',document_status='missing')])
def visual_fixture():
    base=fixture()['records'][0]
    merchants=['Delta','American Airlines','Southwest','Hyatt Example','Hilton Example','Marriott Example','Air Canada','Example Hotel']
    records=[]
    for i in range(20):
        status='placeholder' if i<5 else 'missing' if i<8 else 'available'
        unknown=status=='missing'
        records.append(dict(base,id=f'SYNTH-{i:02}',merchant=None if unknown else merchants[i%len(merchants)],confirmation=None if unknown else f'BOOK{i:02}',identifiers=[] if unknown else ['Ticket 0000000000000'],category='hotel' if i%3==0 else 'airfare',route='' if i%3==0 else 'AAA-BBB',event=f'Example Event {i%7+1}',location=f'Example City {i%7+1}',travel_start=f'2025-03-{i+1:02}',travel_end=f'2025-03-{i+1:02}',amount=None if unknown else 100+i*17.25,currency=None if unknown else ('CAD' if i%2 else 'USD'),amount_basis='unknown' if unknown else 'documented',document_status=status,evidence_status=status,status_origin='source',date_precision='search_window' if unknown else 'confirmed'))
    return dict(schema_version=1,dataset_id='synthetic-visual',records=records)
def filter_by(page,value):
    if not page.locator('#filters').is_visible():page.locator('#toggleFilters').click()
    page.locator('#filter').select_option(value)
    page.locator('#toggleFilters').click()
def inject(page,obj):
    page.wait_for_load_state('load')
    if not page.locator('#workspaceDialog').is_visible():page.locator('#workspace').click()
    page.locator('#importFile').set_input_files(dict(name='synthetic.json',mimeType='application/json',buffer=json.dumps(obj).encode()))
def stored(page):
    return page.evaluate('(key)=>localStorage.getItem(key)',KEY)
def select(page,id):
    row=page.locator(f'[data-record-id="{id}"]')
    group=page.locator('.trip').filter(has=row)
    if not row.is_visible():group.locator('summary').click()
    row.click()
    expect(page.locator('#detailPane')).to_be_visible()
def back(page):
    if page.locator('#back').is_visible():page.locator('#back').click()
def workspace(page):
    if not page.locator('#workspaceDialog').is_visible():page.locator('#workspace').click()
def saved(page,predicate):
    page.wait_for_function(predicate)
def contrast(page):
    check(page.evaluate("""()=>{const s=getComputedStyle(document.documentElement);
    function rgb(v){const e=document.createElement('span');e.style.color=v;document.body.append(e);const a=getComputedStyle(e).color.match(/[\\d.]+/g).slice(0,3).map(Number);e.remove();return a;}
    function lum(v){return rgb(v).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);}
    return [['--ink','--card'],['--muted','--card'],['--primary','--on'],['--warn','--warn-bg'],['--good','--bg'],['--danger','--bg']].every(([a,b])=>{const x=lum(s.getPropertyValue(a)),y=lum(s.getPropertyValue(b));return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)>=4.5;});}"""),'Semantic contrast below 4.5')
def verify_width(page):
    if page.evaluate('document.documentElement.scrollWidth>innerWidth+1'):
        print('OVERFLOW', page.evaluate("""()=>[...document.querySelectorAll('body *')].map(e=>({tag:e.tagName,id:e.id,cls:String(e.className),left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right,scroll:e.scrollWidth,width:e.clientWidth})).filter(x=>x.right>innerWidth+1||x.left< -1).slice(0,20)"""),flush=True)
    no_overflow(page)
def run(browser,url):
    # Include exact public source for offline screenshot diagnostics even when a gate fails.
    source=SHOTS/'r2-source'
    source.mkdir(parents=True,exist_ok=True)
    for folder in ['reimbursement','shared']:
        shutil.copytree(ROOT/folder,source/folder,dirs_exist_ok=True,ignore=shutil.ignore_patterns('__pycache__'))

    with context(browser,url,1200,800,'light') as c:
        page=c.new_page();errors=[];record(page,errors,url);page.goto(url+'reimbursement/tests.html')
        expect(page.locator('#result')).to_contain_text('PASS R21 conflicting local type is retained')
        lines=page.locator('#result').inner_text().splitlines()
        check(len(lines)==58 and all(x.startswith('PASS ') for x in lines),str(lines))
        check(not errors,str(errors));print('PASS 58 browser model tests',flush=True)
    for width,height in [(320,740),(360,800),(390,844),(768,900),(1024,900),(1244,800),(1440,900)]:
      for theme in ['light','dark']:
        with context(browser,url,width,height,theme) as c:
            page=c.new_page();errors=[];record(page,errors,url);page.goto(url+'reimbursement/')
            expect(page.locator('#empty')).to_be_visible();check(stored(page) is None,'Seed data present')
            inject(page,visual_fixture());expect(page.locator('#dashboard')).to_be_visible()
            expect(page.locator('#filter')).to_have_value('all')
            filter_by(page,'collect')
            expect(page.locator('.expense')).to_have_count(8)
            expect(page.locator('#summary')).to_contain_text('12 of 20 acquired')
            expect(page.locator('#summary')).to_contain_text('5 receipts needed · 3 to locate')
            if page.locator('#feedback').is_visible():
                page.locator('#dismissFeedback').click()
                check(page.evaluate("document.activeElement.matches('.trip-head')"),'Notification dismissal did not restore task focus')
            shot(page,SHOTS,f'r2-list-{width}-{theme}')
            verify_width(page);contrast(page)
            check(page.locator('.trip-head').first.bounding_box()['height']>=48,'Small touch target')
            page.keyboard.press('Tab')
            check(page.evaluate("document.activeElement!==document.body"),'Keyboard focus missing')
            select(page,'SYNTH-01')
            if width<900:expect(page.locator('#summary')).not_to_be_visible()
            shot(page,SHOTS,f'r2-detail-{width}-{theme}')
            verify_width(page)
            expect(page.locator('#detail')).to_contain_text('American Airlines')
            expect(page.locator('#detail').get_by_role('button',name='Receipt acquired')).to_be_visible()
            page.get_by_role('button',name='Resolve / edit booking').click()
            shot(page,SHOTS,f'r21-editor-{width}-{theme}')
            page.get_by_role('button',name='Close booking editor').click()
            back(page);page.locator('#toggleFilters').click();page.locator('#sort').select_option('desc')
            expect(page.locator('.expense').first).to_have_attribute('data-record-id','SYNTH-07')
            page.locator('#filter').select_option('missing');expect(page.locator('.expense')).to_have_count(3)
            page.locator('#search').fill('Example Event 7');expect(page.locator('.expense')).to_have_count(1)
            page.locator('#search').fill('');filter_by(page,'all');expect(page.locator('.expense')).to_have_count(20)
            filter_by(page,'review');expect(page.locator('#summary')).to_contain_text('0 reimbursed')
            no_overflow(page);check(not errors,str(errors));print('PASS responsive, contrast, filters, list-detail:',width,theme,flush=True)
    with context(browser,url,1280,900,'light') as c:
        c.grant_permissions(['clipboard-read','clipboard-write'])
        # Intercept the fixed destination without reaching any external service.
        external=[]
        c.route('https://www.delta.com/**',lambda route:(external.append(route.request.url),route.fulfill(status=200,content_type='text/html',body='<title>Synthetic receipt destination</title>')))
        p=c.new_page();p.set_default_timeout(4500);errors=[];record(p,errors,url);p.goto(url+'reimbursement/')
        inject(p,fixture());expect(p.locator('#dashboard')).to_be_visible()
        filter_by(p,'collect');expect(p.locator('.expense')).to_have_count(1);select(p,'TEST-B')
        p.get_by_role('button',name='Resolve / edit booking').click()
        p.locator('#editMerchant').fill('Delta');p.locator('#editConfirmation').fill('SYNTH-NEW')
        p.locator('#editIdentifier').fill('0000000000001');p.locator('#editAmount').fill('123.45')
        p.locator('#editCurrency').select_option('CAD');p.locator('#editPrecision').select_option('confirmed')
        p.get_by_role('button',name='Save booking details').click()
        expect(p.locator('#bookingDialog')).not_to_be_visible()
        expect(p.locator('#detail')).to_contain_text('SYNTH-NEW');expect(p.locator('#detail')).to_contain_text('CAD 123.45')
        expect(p.locator('#detail')).to_contain_text('Receipt needed')
        check(json.loads(stored(p))['records'][1]['merchant'] is None,'Source mutated')
        with p.expect_popup() as popup_info:
            p.get_by_role('link',name='Copy & open Delta · My Receipts').click()
        popup=popup_info.value;popup.wait_for_load_state();popup.close()
        expect(p.locator('#notice')).to_contain_text('Copied Confirmation')
        check(p.evaluate('navigator.clipboard.readText()')=='SYNTH-NEW','Clipboard incorrect')
        check(external and external[0]=='https://www.delta.com/trip-management/receipts' and all('SYNTH-NEW' not in u for u in external),'Unexpected URL or private identifier leak: '+str(external))
        p.get_by_role('button',name='Resolve / edit booking').click()
        p.locator('#editIdentifierKind').select_option('online_booking');p.locator('#editIdentifier').fill('000001');p.locator('#addIdentifier').click()
        p.locator('#editIdentifiers .identifier-edit-row').last.locator('input').fill('000002')
        p.locator('#editIdentifiers .identifier-edit-row').first.get_by_role('button',name='Remove identifier').click()
        p.screenshot(path=str(SHOTS/'r21-identifier-editor-desktop.png'),full_page=True)
        p.get_by_role('button',name='Save booking details').click()
        expect(p.locator('#bookingDialog')).not_to_be_visible();expect(p.locator('#detail')).to_contain_text('000002')
        check('0000000000001' not in [x['value'] for x in json.loads(stored(p))['records'][1]['booking_overrides']['booking_identifiers']],'Removed ticket retained')
        p.get_by_label('Working notes TEST-B',exact=True).fill('Synthetic working note')
        p.get_by_label('Claim status TEST-B',exact=True).select_option('submitted')
        expect(p.get_by_label('Claim status TEST-B',exact=True)).to_have_value('submitted')
        p.get_by_role('button',name='Receipt acquired').click();expect(p.locator('.expense')).to_have_count(0)
        expect(p.locator('#summary')).to_contain_text('0 to collect')
        p.locator('#undo').click();expect(p.locator('.expense')).to_have_count(1)
        expect(p.locator('#detail')).to_contain_text('Receipt needed')
        p.reload();filter_by(p,'collect');expect(p.locator('#detail')).to_contain_text('SYNTH-NEW')
        expect(p.get_by_label('Working notes TEST-B',exact=True)).to_have_value('Synthetic working note')
        expect(p.get_by_label('Claim status TEST-B',exact=True)).to_have_value('submitted')
        original=stored(p);inject(p,{'schema_version':9});expect(p.locator('#error')).to_be_visible();check(stored(p)==original,'Invalid import changed data')
        update=fixture();update['records'][0]['amount']=150
        inject(p,update);expect(p.locator('#review')).to_be_visible();p.locator('#cancelMerge').click();check(stored(p)==original,'Cancelled import changed data')
        inject(p,update);p.locator('#applyMerge').click();expect(p.locator('#notice')).to_contain_text('Saved locally')
        current=json.loads(stored(p));check(current['records'][0]['amount']==150 and current['records'][1]['booking_overrides']['confirmation']=='SYNTH-NEW' and current['records'][1]['notes']=='Synthetic working note' and current['records'][1]['claim_status']=='submitted','Merge lost local work')
        workspace(p)
        with p.expect_download() as d:p.locator('#export').click()
        backup=json.loads(pathlib.Path(d.value.path()).read_text());check(backup==json.loads(stored(p)),'Backup mismatch')
        p.once('dialog',lambda d:d.dismiss());p.locator('#clear').click();check(stored(p) is not None,'Dismiss cleared data')
        p.once('dialog',lambda d:d.accept());p.locator('#clear').click();expect(p.locator('#empty')).to_be_visible();check(stored(p) is None,'Clear failed')
        inject(p,backup);expect(p.locator('#dashboard')).to_be_visible();filter_by(p,'collect')
        expect(p.locator('#detail')).to_contain_text('SYNTH-NEW');check(not errors,str(errors))
        print('PASS resolve, copy and open, notes, independent claim, acquire, undo, reload, merge, backup and restore',flush=True)
    with context(browser,url,1280,900,'light') as c:
        a=c.new_page();a.goto(url+'reimbursement/');inject(a,fixture());expect(a.locator('#dashboard')).to_be_visible()
        b=c.new_page();b.goto(url+'reimbursement/');expect(b.locator('#dashboard')).to_be_visible()
        filter_by(a,'collect');filter_by(b,'collect')
        a.get_by_label('Working notes TEST-B',exact=True).fill('First writer')
        saved(a,"JSON.parse(localStorage.getItem('labs.reimbursement.v1')).records[1].notes==='First writer'")
        expect(b.locator('#error')).to_contain_text('another tab')
        b.get_by_label('Working notes TEST-B',exact=True).fill('Stale writer');expect(b.locator('#error')).to_contain_text('blocked')
        check(json.loads(stored(a))['records'][1]['notes']=='First writer','Stale tab overwrote data')
        print('PASS stale-tab rejection',flush=True)
    with context(browser,url,1280,900,'light') as c:
        p=c.new_page();p.set_default_timeout(4500);p.goto(url+'reimbursement/');inject(p,fixture());expect(p.locator('#dashboard')).to_be_visible();original=stored(p)
        p.evaluate("""()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='labs.reimbursement.v1')throw new DOMException('Synthetic quota','QuotaExceededError');return set.call(this,k,v)}}""")
        filter_by(p,'collect');p.get_by_label('Working notes TEST-B',exact=True).fill('Draft note')
        expect(p.locator('#error')).to_contain_text('unsaved draft')
        check(stored(p)==original,'Failed write replaced state')
        workspace(p)
        with p.expect_download() as d:p.locator('#draftExport').click()
        check(json.loads(pathlib.Path(d.value.path()).read_text())['records'][1]['notes']=='Draft note','Draft not recoverable')
        print('PASS write failure and draft recovery',flush=True)
    with context(browser,url,390,844,'light') as c:
        p=c.new_page();p.set_default_timeout(4500);p.goto(url+'reimbursement/')
        old=fixture();old['records'][0]['references']=['synthetic-EmailReceipt_v01.pdf'];old['records'][0]['notes']='Legacy note'
        inject(p,old);expect(p.locator('#review')).to_be_visible();expect(p.locator('#legacyChoices input')).to_have_count(1);p.locator('#applyMerge').click()
        filter_by(p,'collect');expect(p.locator('.expense')).to_have_count(2);select(p,'TEST-A');expect(p.locator('#detail')).to_contain_text('Receipt needed')
        p.get_by_role('button',name='Receipt acquired').click();expect(p.locator('.expense')).to_have_count(1)
        update=old;update['records'][0].update(document_status='placeholder',evidence_status='placeholder',status_origin='source',details='New synthetic instruction');update['records'][1].update(evidence_status='missing',status_origin='source')
        inject(p,update);expect(p.locator('#review')).to_be_visible();p.locator('#applyMerge').click()
        filter_by(p,'all');select(p,'TEST-A')
        expect(p.get_by_label('Document status TEST-A',exact=True)).to_have_value('available')
        expect(p.get_by_label('Working notes TEST-A',exact=True)).to_have_value('Legacy note')
        print('PASS legacy review and explicit acquisition preservation',flush=True)
    with context(browser,url,1200,800,'light') as c:
        p=c.new_page();p.set_default_timeout(4500);p.goto(url)
        expect(p.get_by_role('link',name='Reimbursement Dashboard — open project')).to_be_visible()
        expect(p.get_by_role('link',name='Decathlon Return Manager — open project')).to_be_visible()
        p.get_by_role('link',name='Reimbursement Dashboard — open project').click();expect(p.locator('#empty')).to_be_visible()
        print('PASS root registration and navigation',flush=True)
    # Same-document navigation: only generic route markers, never record data.
    with context(browser,url,390,480,'light') as c:
        p=c.new_page();p.set_default_timeout(4500);errors=[];record(p,errors,url)
        p.goto(url);p.get_by_role('link',name='Reimbursement Dashboard — open project').click()
        inject(p,visual_fixture());expect(p.locator('#dashboard')).to_be_visible()
        if p.locator('#feedback').is_visible():p.locator('#dismissFeedback').click()
        filter_by(p,'all');p.locator('#toggleFilters').click();p.locator('#sort').select_option('desc');p.locator('#search').fill('Example')
        expect(p.locator('.expense')).to_have_count(20)
        row=p.locator('[data-record-id="SYNTH-10"]');p.locator('.trip').filter(has=row).locator('summary').click();row.scroll_into_view_if_needed()
        y=p.evaluate('scrollY');n=p.evaluate('history.length');address=p.url
        select(p,'SYNTH-10');expect(p.locator('#layout')).to_have_attribute('data-detail','true')
        check(p.evaluate('history.length')==n+1,'Expected one detail history entry')
        check(p.url==address and p.evaluate("JSON.stringify(history.state)")=='{"labs.reimbursement.navigation":"detail"}','Private or unexpected route data')
        p.get_by_label('Working notes SYNTH-10',exact=True).fill('Pending synthetic note')
        p.go_back();expect(p.locator('#listPane')).to_be_visible();expect(p.locator('#detailPane')).to_be_hidden()
        expect(p.locator('#search')).to_have_value('Example');expect(p.locator('#sort')).to_have_value('desc')
        expect(p.locator('#filter')).to_have_value('all')
        check(p.evaluate("document.activeElement.dataset.recordId")=='SYNTH-10','List focus was not restored')
        check(abs(p.evaluate('scrollY')-y)<=3,'List scroll was not restored')
        saved(p,"JSON.parse(localStorage.getItem('labs.reimbursement.v1')).records.find(r=>r.id==='SYNTH-10').notes==='Pending synthetic note'")
        p.go_forward();expect(p.locator('#detailPane')).to_be_visible()
        expect(p.get_by_label('Working notes SYNTH-10',exact=True)).to_have_value('Pending synthetic note')
        p.set_viewport_size({'width':1280,'height':900});expect(p.locator('#listPane')).to_be_visible()
        p.set_viewport_size({'width':390,'height':480});expect(p.locator('#detailPane')).to_be_visible()
        p.locator('#back').click();expect(p.locator('#listPane')).to_be_visible()
        p.go_forward();expect(p.locator('#detailPane')).to_be_visible()
        p.reload();expect(p.locator('#listPane')).to_be_visible()
        p.wait_for_function("history.state?.['labs.reimbursement.navigation']==='list'")
        check(p.url==address,'Reload unexpectedly left the dashboard')
        p.go_back();expect(p.get_by_role('link',name='Reimbursement Dashboard — open project')).to_be_visible()
        check(p.url==url,'Back from list did not leave the dashboard normally')
        check(not errors,str(errors));print('PASS mobile browser Back/Forward, filters, scroll, focus, queued notes, resize, reload and ordinary exit',flush=True)
    with context(browser,url,390,740,'dark') as c:
        p=c.new_page();p.set_default_timeout(4500);p.goto(url);p.get_by_role('link',name='Reimbursement Dashboard — open project').click()
        inject(p,visual_fixture());expect(p.locator('#dashboard')).to_be_visible()
        filter_by(p,'collect');select(p,'SYNTH-01');p.get_by_role('button',name='Receipt acquired').click()
        expect(p.locator('#listPane')).to_be_visible();expect(p.locator('.expense')).to_have_count(7)
        p.wait_for_function("history.state?.['labs.reimbursement.navigation']==='list'")
        p.go_forward();expect(p.locator('#listPane')).to_be_visible()
        p.wait_for_function("history.state?.['labs.reimbursement.navigation']==='list'")
        p.locator('#undo').click();expect(p.locator('.expense')).to_have_count(8)
        select(p,'SYNTH-01');p.locator('#back').click();expect(p.locator('#listPane')).to_be_visible()
        select(p,'SYNTH-02');p.go_back();expect(p.locator('#listPane')).to_be_visible()
        p.go_back();expect(p.get_by_role('link',name='Reimbursement Dashboard — open project')).to_be_visible()
        print('PASS acquisition/Undo, ineligible Forward, repeated selection, no duplicate list entry',flush=True)
    with context(browser,url,1280,900,'light') as c:
        p=c.new_page();p.set_default_timeout(4500);p.goto(url+'reimbursement/');inject(p,fixture());expect(p.locator('#dashboard')).to_be_visible()
        n=p.evaluate('history.length');filter_by(p,'all');select(p,'TEST-A');select(p,'TEST-B')
        check(p.evaluate('history.length')==n,'Desktop selection changed browser history')
        expect(p.locator('#listPane')).to_be_visible();expect(p.locator('#detailPane')).to_be_visible()
        p.set_viewport_size({'width':390,'height':740});expect(p.locator('#listPane')).to_be_visible()
        print('PASS desktop list-detail and narrow transition without extra history',flush=True)
    # Public source for offline exact-schema validation and screenshot inspection, not private records.
    SHOTS.mkdir(parents=True,exist_ok=True)
    for name in ['model.js','merchants.js']:shutil.copyfile(ROOT/'reimbursement'/name,SHOTS/name)
def files_flow(browser,url):
    data=visual_fixture()
    drive='https://drive.google.com/'
    folder=drive+'drive/folders/ExampleFolder?resourcekey=folder_key'
    legacy=drive+'file/d/synthA/view?resourcekey=test_key'
    base=data['records'][0]
    base.update(files=[dict(name='Hotel receipt.pdf',drive_file_id='synthA',type='receipt'),
                       dict(name='Invoice.pdf',url=drive+'file/d/synthB/view')],
                event_folder_url=folder,references=[legacy,legacy,'https://example.org/invalid','example.pdf'],notes='Keep me')
    data['records'][1]['references']=[drive+'file/d/synthC/view',legacy]
    for width in [320,360,390,768,1244]:
        with context(browser,url,width,844,'dark') as c:
            p=c.new_page();p.set_default_timeout(4500);p.set_default_timeout(3500);errors=[];record(p,errors,url)
            p.goto(url+'reimbursement/');inject(p,data)
            expect(p.locator('#dashboard')).to_be_visible()
            p.locator('#dismissFeedback').click()
            boxes=p.locator('.trip-head').evaluate_all('rows=>rows.map(r=>r.getBoundingClientRect().toJSON())')
            full=sum(b['bottom']<=844 for b in boxes)
            print('R24',width,'first',boxes[0]['top'],'height',boxes[0]['height'],'full rows',full,flush=True)
            if width==390:check(boxes[0]['top']<=250 and 68<=boxes[0]['height']<=76 and full>=7,'Density')
            expect(p.locator('.attachment,.nav,#allFiles')).to_have_count(0)
            expect(p.locator('[data-record-id="SYNTH-02"] .attachment')).to_have_count(0)
            shot(p,SHOTS,f'r24-list-{width}')
            p.locator('#headline').press('Enter');expect(p.locator('#metrics')).to_be_visible()
            p.keyboard.press('Space');expect(p.locator('#metrics')).to_be_hidden()
            p.locator('#toggleFilters').press('Enter')
            p.locator('#eventFilter').select_option(value='SYNTH-00')
            expect(p.locator('#toggleFilters')).to_have_text('Filters (1)')
            p.locator('#toggleFilters').click()
            p.locator('.trip-head').click()
            expect(p.locator('.doc-row')).to_have_count(2)
            expect(p.get_by_role('link',name='Open Hotel receipt.pdf')).to_have_attribute('href',legacy)
            expect(p.get_by_role('link',name='Download Hotel receipt.pdf')).to_have_attribute('href',drive+'uc?export=download&id=synthA&resourcekey=test_key')
            expect(p.get_by_role('link',name='Open folder')).to_have_attribute('href',folder)
            check('Drive file' not in p.locator('#records').inner_text(),'Generic filename')
            verify_width(p);shot(p,SHOTS,f'r241-files-{width}')
            for target in ['#refresh','#workspace','.trip[open] .doc-link','.trip[open] .doc-row button']:
                for box in p.locator(target).evaluate_all('xs=>xs.map(x=>x.getBoundingClientRect().toJSON())'):
                    check(min(box['height'],box['width'])>=48,target+' undersized')
            select(p,'SYNTH-00')
            p.locator('#detail .files summary').press('Enter')
            expect(p.locator('#detail .files a')).to_have_count(2)
            check('https://' not in p.locator('#detail').inner_text(),'URL displayed')
            check(not errors,str(errors))
    with context(browser,url,390,844,'dark') as c:
        p=c.new_page();p.set_default_timeout(4500);p.set_default_timeout(4000);errors=[];record(p,errors,url)
        p.goto(url+'reimbursement/');inject(p,data);expect(p.locator('#dashboard')).to_be_visible()
        original=stored(p)
        for patch in [dict(files=[dict(name='Bad',url='https://drive.google.com.example.org/file/d/fake/view')]),
                      dict(event_folder_url='javascript:alert(1)'),dict(files=[dict(name='Bad',drive_file_id='../x')])]:
            bad=visual_fixture();bad['records'][0].update(patch)
            inject(p,bad);expect(p.locator('#error')).to_be_visible()
            check(stored(p)==original,'Malformed attachment changed data')
        workspace(p)
        with p.expect_download() as d:p.locator('#export').click()
        saved_data=json.loads(pathlib.Path(d.value.path()).read_text())
        check(saved_data==json.loads(original),'Backup lost files')
        p.keyboard.press('Escape')
        snap=visual_fixture()
        for r in snap['records']:
            r.update(confirmation=None,identifiers=[],references=[],details='',purchase_date=None,route='',notes='')
        snap['records'][0]['amount']=456
        inject(p,snap);expect(p.locator('#review')).to_be_visible()
        p.locator('#cancelMerge').click();check(stored(p)==original,'Cancelled review changed data')
        inject(p,snap);p.locator('#applyMerge').click()
        expect(p.locator('#sync')).to_contain_text('Local edits')
        after=stored(p);first=json.loads(after)['records'][0]
        for key in ['files','references','event_folder_url','notes','claim_status','document_status','booking_identifiers','confirmation']:
            check(first[key]==saved_data['records'][0][key],'Lost '+key)
        check(first['amount']==456,'Review not applied')
        check(not errors,str(errors))
    with context(browser,url,390,844,'dark') as c:
        p=c.new_page();p.set_default_timeout(4500);p.goto(url+'reimbursement/')
        for r in saved_data['records']:r.update(document_status='available',evidence_status='available')
        saved_data['records'][1]['claim_status']='submitted'
        inject(p,saved_data);filter_by(p,'collect');expect(p.locator('.trip')).to_have_count(0)
        filter_by(p,'review');expect(p.locator('.expense')).to_have_count(19)
        select(p,'SYNTH-00')
        check(p.locator('#detail h3').first.inner_text()=='Claim review','Claim priority')
        check(p.get_by_label('Claim status SYNTH-00').bounding_box()['y']<500,'Claim below fold')
        expect(p.locator('#detail .files a')).to_have_count(2)
        shot(p,SHOTS,'r24-claims')
        p.locator('#back').click();select(p,'SYNTH-02')
        expect(p.locator('#detail .files')).to_have_count(0)
    print('PASS R24 file actions, keyboard, event scope, deduplication, invalid links, backup, reduced import, completion and claims',flush=True)

def trip_flow(browser,url,live=False):
    data=fixture()
    first=dict(data['records'][0],travel_start='2026-02-14',travel_end='2026-02-16',amount=135.44,currency='CAD',purchase_date='2026-02-10',event_folder_url='https://drive.google.com/drive/folders/Synthetic')
    data['records']=[first,dict(first,id='TEST-C',category='airfare',merchant='Example Airline',amount=136.14,purchase_date='2026-02-16'),dict(first,id='TEST-D',category='hotel',merchant='Example Hotel',travel_start='2026-02-14',travel_end='2026-02-14',amount=136.14,purchase_date='2026-02-14'),dict(first,id='TEST-E',amount=25,currency='USD',travel_start='2026-05-01',travel_end='2026-05-01')]
    requests=[]
    def route_fx(route):
        requests.append(route.request.url)
        if live:return route.continue_()
        rows=[dict(d=d,FXUSDCAD=dict(v=v)) for d,v in [('2026-02-10','1.3544'),('2026-02-13','1.3614')]]
        route.fulfill(json=dict(observations=rows),headers={'Access-Control-Allow-Origin':'*'})
    with context(browser,url,390,844,'dark') as c:
        p=c.new_page();p.set_default_timeout(6000);errors=[];record(p,errors,url)
        p.route('https://www.bankofcanada.ca/**',route_fx)
        p.goto(url+'reimbursement/');inject(p,data)
        p.locator('#dismissFeedback').click()
        expect(p.locator('#headline')).to_contain_text('$325.00*',timeout=14000)
        expect(p.locator('.trip')).to_have_count(2)
        p.locator('.trip-head').first.press('Enter')
        expect(p.locator('.trip[open] .category-totals')).to_contain_text('Flights $200.00*Hotels $100.00*')
        expect(p.locator('.trip[open] .trip-head')).to_contain_text('$300.00*')
        expect(p.locator('.trip[open] .trip-links a')).to_have_attribute('href',first['event_folder_url'])
        p.locator('#toggleFilters').click();p.locator('#eventFilter').select_option(value='TEST-A')
        expect(p.locator('.trip')).to_have_count(1)
        expect(p.locator('.expense')).to_have_count(3)
        verify_width(p);shot(p,SHOTS,'r24-expanded')
        select(p,'TEST-C')
        expect(p.locator('#detail')).to_contain_text('Bank of Canada · 2026-02-13 · 1 USD = 1.3614 CAD')
        back(p)
        original=stored(p)
        p.reload();expect(p.locator('#headline')).to_contain_text('$325.00*')
        inject(p,data);expect(p.locator('#notice')).to_contain_text('Imported')
        check(requests==['https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?start_date=2026-02-03&end_date=2026-02-16'],str(requests))
        check(original==stored(p) and 'FXUSDCAD' not in original,'Workspace schema changed')
        check(not errors,str(errors))
        p.evaluate("localStorage.setItem('labs.reimbursement.fx.v1','bad')")
        p.route('https://www.bankofcanada.ca/**',lambda r:r.abort())
        p.reload();expect(p.locator('#headline')).to_contain_text('$25.00 partial')
        expect(p.locator('.trip-head').first).to_contain_text('Pending')
        check(stored(p)==original,'Failed FX changed workspace')
    print('PASS trip grouping, USD and FX totals, cache reuse, offline, holiday and weekend, scoped actions',flush=True)

def publication_flow(browser,url):
    import base64
    api='https://api.github.com/repos/dotsthewarlock/labs/contents/reimbursement/workspace.json'
    secret='synthetic-test-credential'
    remote=None
    writes=[]
    failure=None
    def answer(route):
        nonlocal remote
        req=route.request
        if req.method=='GET':
            assert req.url==api+'?ref=main' and 'authorization' not in req.headers
            if failure=='offline':return route.abort()
            return route.fulfill(status=200 if remote else 404,json=remote or {})
        assert req.method=='PUT' and req.url==api and req.headers['authorization']=='Bearer '+secret
        body=req.post_data_json
        data=json.loads(base64.b64decode(body['content']))
        assert body['branch']=='main' and secret not in str(data)
        assert set(data)=={'schema_version','dataset_id','records','updated_at'}
        writes.append(body.get('sha'))
        if failure:return route.fulfill(status=failure,json={})
        remote=dict(sha=str(len(writes))*40,content=body['content'],encoding='base64')
        route.fulfill(status=201,json=dict(content=dict(sha=remote['sha'])))
    with context(browser,url,320,740,'dark') as c:
        p=c.new_page();p.set_default_timeout(5000);p.route(api+'*',answer)
        errors=[];record(p,errors,url)
        def status(label):
            expect(p.locator('#sync')).to_contain_text(label)
            expect(p.locator('#refresh')).to_be_enabled()
        def publish(first=False):
            workspace(p);p.locator('#publish').click()
            if first:
                p.locator('#token').fill(secret)
                no_overflow(p)
                p.locator('#confirmPublish').click()
        p.goto(url+'reimbursement/');status('unpublished')
        data=fixture();data['records'][0]['notes']='Montréal ✈'
        inject(p,data);status('Local edits')
        original=stored(p)
        publish(True);status('Synced');no_overflow(p)
        assert secret not in p.evaluate('JSON.stringify([localStorage,sessionStorage,document.body.innerHTML])')
        publish();status('Synced')
        assert writes==[None,'1'*40]
        failure=409;publish();status('Conflict');assert writes[-1]=='2'*40
        failure=401;publish();status('Check token')
        workspace(p);p.locator('#publish').click();expect(p.locator('#token')).to_have_value('')
        p.keyboard.press('Escape')
        assert stored(p)==original
        failure=None;p.evaluate('localStorage.clear()');p.reload();status('Synced')
        assert stored(p)==original
        def change_remote():
            data=json.loads(base64.b64decode(remote['content']))
            data['records'][0]['notes']+=' new'
            remote.update(sha='a'*40,content=base64.b64encode(json.dumps(data).encode()).decode())
        change_remote();p.reload();status('Synced')
        assert '✈ new' in stored(p)
        select(p,'TEST-A');p.get_by_label('Working notes TEST-A',exact=True).fill('local only')
        status('Local edits');edited=stored(p);assert 'local only' in edited
        change_remote();remote['sha']='b'*40
        p.once('dialog',lambda d:d.dismiss());p.reload();status('refresh to review')
        assert stored(p)==edited
        failure='offline';p.reload();status('Offline');assert stored(p)==edited
        failure=None;p.once('dialog',lambda d:d.accept());p.locator('#refresh').click();status('Synced')
        assert 'new new' in stored(p)
        before=stored(p);remote['content']='invalid';p.reload();status('Invalid file')
        assert stored(p)==before and not errors,errors
        print('PASS synthetic publication, token isolation, stale SHA, startup, recovery and refresh',flush=True)

if __name__=='__main__':
    with serve(ROOT) as url,sync_playwright() as pw:
        options={'headless':True}
        if os.getenv('CHROMIUM_EXECUTABLE'):options['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
        b=pw.chromium.launch(**options)
        try:publication_flow(b,url);run(b,url);files_flow(b,url);trip_flow(b,url)
        finally:b.close()
