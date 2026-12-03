"""Synthetic Chromium acceptance using the maintained Labs toolkit helpers."""
import json, os, pathlib, sys
from playwright.sync_api import sync_playwright, expect
ROOT=pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'tools'))
from toolkit import serve
from smoke import context,record,no_overflow,shot,check
KEY='labs.reimbursement.v1'
def fixture():
    base=dict(confirmation='SYNTH-A1',merchant='Example Airline',event='Example Meeting',location='Example City',category='airfare',route='AAA-BBB',purchase_date='2025-01-01',travel_start='2025-01-02',travel_end='2025-01-02',date_precision='confirmed',amount=125,currency='USD',amount_basis='documented',document_status='available',claim_status='unverified',references=['example.pdf'],identifiers=['Synthetic ticket'],details='Example only',notes='')
    return dict(schema_version=1,dataset_id='synthetic-test',records=[dict(base,id='TEST-A'),dict(base,id='TEST-B',confirmation=None,merchant=None,travel_start='2025-02-01',travel_end='2025-02-03',date_precision='search_window',amount=None,currency=None,amount_basis='unknown',document_status='missing')])
def inject(page,obj):
    page.locator('#importFile').set_input_files(dict(name='synthetic.json',mimeType='application/json',buffer=json.dumps(obj).encode()))
def stored(page):
    return page.evaluate('(key)=>localStorage.getItem(key)',KEY)
def settled(page):
    expect(page.locator('#notice')).to_contain_text('Saved locally.')
def run(browser,url):
    with context(browser,url,1200,800,'light') as c:
        page=c.new_page();errors=[];record(page,errors,url)
        page.goto(url+'reimbursement/tests.html')
        expect(page.locator('#result')).to_contain_text('PASS unchanged legacy remains reviewable')
        lines=page.locator('#result').inner_text().splitlines()
        check(len(lines)==29 and all(x.startswith('PASS ') for x in lines),str(lines))
        check(not errors,str(errors));print('PASS 29 browser model tests',flush=True)
    for width,height,theme in [(320,740,'dark'),(390,844,'dark'),(1280,900,'light')]:
        with context(browser,url,width,height,theme) as c:
            page=c.new_page();errors=[];record(page,errors,url)
            page.goto(url+'reimbursement/')
            expect(page.locator('#empty')).to_be_visible()
            check(stored(page) is None,'Seed data present')
            inject(page,fixture())
            expect(page.locator('[data-record-id=TEST-B]')).to_be_visible()
            expect(page.locator('[data-record-id=TEST-A]')).to_have_count(0)
            no_overflow(page)
            shot(page,pathlib.Path('/tmp/labs-smoke'),f'reimbursement-{width}-{theme}')
            page.locator('#all').click()
            expect(page.locator('.expense').first).to_have_attribute('data-record-id','TEST-A')
            page.locator('#sort').select_option('desc')
            expect(page.locator('.expense').first).to_have_attribute('data-record-id','TEST-B')
            page.locator('#search').fill('SYNTH-A1')
            expect(page.locator('.expense')).to_have_count(1)
            page.locator('#search').fill('')
            page.get_by_label('Working notes TEST-B',exact=True).fill('Synthetic note')
            page.get_by_label('Claim status TEST-B',exact=True).select_option('submitted')
            settled(page)
            page.reload();expect(page.locator('[data-record-id=TEST-B]')).to_be_visible()
            expect(page.get_by_label('Working notes TEST-B',exact=True)).to_have_value('Synthetic note')
            expect(page.get_by_label('Claim status TEST-B',exact=True)).to_have_value('submitted')
            original=stored(page);inject(page,{'schema_version':9})
            expect(page.locator('#error')).to_be_visible();check(stored(page)==original,'Invalid import changed state')
            incoming=fixture();incoming['records'][0]['amount']=150
            inject(page,incoming);expect(page.locator('#review')).to_be_visible()
            expect(page.locator('#changes')).to_contain_text('150')
            page.locator('#cancelMerge').click();check(stored(page)==original,'Cancel changed state')
            inject(page,incoming);page.locator('#applyMerge').click();settled(page)
            current=json.loads(stored(page));check(current['records'][0]['amount']==150 and current['records'][1]['notes']=='Synthetic note' and current['records'][1]['claim_status']=='submitted','Merge lost data')
            page.get_by_label('Document status TEST-B',exact=True).select_option('available')
            expect(page.locator('.expense')).to_have_count(0)
            with page.expect_download() as dl:page.locator('#export').click()
            backup=json.loads(pathlib.Path(dl.value.path()).read_text())
            check(backup['records'][1]['document_status']=='available' and backup['records'][1]['notes']=='Synthetic note','Backup missing state')
            page.once('dialog',lambda d:d.dismiss());page.locator('#clear').click();check(stored(page) is not None,'Dismiss cleared')
            page.once('dialog',lambda d:d.accept());page.locator('#clear').click();expect(page.locator('#empty')).to_be_visible();check(stored(page) is None,'Clear failed')
            inject(page,backup);expect(page.locator('#dashboard')).to_be_visible();page.locator('#all').click()
            expect(page.get_by_label('Working notes TEST-B',exact=True)).to_have_value('Synthetic note')
            no_overflow(page);check(not errors,str(errors));print('PASS viewport, import, sorting, filtering, notes, merge, export, clear, restore:',width,theme,flush=True)
    with context(browser,url,1200,800,'light') as c:
        a=c.new_page();a.goto(url+'reimbursement/');inject(a,fixture());expect(a.locator('#dashboard')).to_be_visible()
        b=c.new_page();b.goto(url+'reimbursement/');expect(b.locator('#dashboard')).to_be_visible()
        a.get_by_label('Working notes TEST-B',exact=True).fill('First writer');settled(a)
        expect(b.locator('#error')).to_contain_text('another tab')
        b.get_by_label('Working notes TEST-B',exact=True).fill('Stale writer')
        expect(b.locator('#error')).to_contain_text('blocked')
        check(json.loads(stored(a))['records'][1]['notes']=='First writer','Stale tab overwrote data')
        print('PASS stale-tab rejection',flush=True)
    with context(browser,url,390,844,'light') as c:
        c.grant_permissions(['clipboard-read','clipboard-write'])
        page=c.new_page();errors=[];record(page,errors,url)
        page.goto(url+'reimbursement/')
        old=fixture()
        old['records'][0]['merchant']='Delta'
        old['records'][0]['references']=['synthetic-EmailReceipt_v01.pdf']
        old['records'][0]['notes']='Legacy note'
        inject(page,old);expect(page.locator('#review')).to_be_visible()
        expect(page.locator('#legacyChoices input')).to_have_count(1)
        page.locator('#applyMerge').click();settled(page)
        expect(page.locator('[data-record-id=TEST-A]')).to_be_visible()
        expect(page.locator('[data-record-id=TEST-A] .status')).to_contain_text('Placeholder')
        expect(page.get_by_role('link',name='Delta receipt help')).to_have_attribute('href','https://www.delta.com/us/en/need-help/support-other-information')
        expect(page.get_by_role('link',name='Delta receipt help')).to_have_attribute('rel','noopener noreferrer')
        page.get_by_label('Copy confirmation TEST-A',exact=True).click()
        expect(page.locator('[data-record-id=TEST-A] .copy-status')).to_have_text('Copied.')
        check(page.evaluate('navigator.clipboard.readText()')=='SYNTH-A1','Copy mismatch')
        expect(page.get_by_label('Working notes TEST-A',exact=True)).to_have_value('Legacy note')
        page.get_by_label('Document status TEST-A',exact=True).select_option('available')
        expect(page.locator('[data-record-id=TEST-A]')).to_have_count(0)
        update=old
        update['records'][0].update(document_status='placeholder',evidence_status='placeholder',status_origin='source',details='New synthetic instruction')
        update['records'][1].update(evidence_status='missing',status_origin='source')
        inject(page,update);expect(page.locator('#review')).to_be_visible()
        page.locator('#applyMerge').click();settled(page)
        page.locator('#all').click()
        expect(page.get_by_label('Document status TEST-A',exact=True)).to_have_value('available')
        expect(page.get_by_label('Working notes TEST-A',exact=True)).to_have_value('Legacy note')
        check(json.loads(stored(page))['records'][0]['status_origin']=='user','Intent lost')
        no_overflow(page);check(not errors,str(errors));print('PASS legacy review, placeholder, official link, copy, local acquisition preservation',flush=True)
    with context(browser,url,1200,800,'light') as c:
        page=c.new_page();page.goto(url)
        expect(page.get_by_role('link',name='Reimbursement Dashboard — open project')).to_be_visible()
        expect(page.get_by_role('link',name='Decathlon Return Manager — open project')).to_be_visible()
        page.get_by_role('link',name='Reimbursement Dashboard — open project').click()
        expect(page.locator('#empty')).to_be_visible()
        print('PASS root registration and navigation',flush=True)
if __name__=='__main__':
    with serve(ROOT) as url,sync_playwright() as pw:
        options={'headless':True}
        if os.getenv('CHROMIUM_EXECUTABLE'):options['executable_path']=os.environ['CHROMIUM_EXECUTABLE']
        b=pw.chromium.launch(**options)
        try:run(b,url)
        finally:b.close()
