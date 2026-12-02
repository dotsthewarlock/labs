"""Real isolated Chromium tests, using existing browser regression page."""
import datetime, json
from playwright.sync_api import expect
def check(ok,message):
    if not ok:raise AssertionError(message)
def context(browser,url,width,height,theme):
    c=browser.new_context(viewport={"width":width,"height":height},color_scheme=theme,reduced_motion="reduce",accept_downloads=True)
    # Only synthetic local assets; block third-party network.
    c.route("**/*",lambda route:route.continue_() if route.request.url.startswith(url) or route.request.url.startswith(("data:","blob:")) else route.abort())
    return c
def record(page,errors,url):
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("response",lambda r:errors.append(str(r.status)+" "+r.url) if r.status>=400 and r.url.startswith(url) else None)
    page.on("requestfailed",lambda r:errors.append("Local request failed: "+r.url) if r.url.startswith(url) else None)
def fixture():
    today=datetime.date.today()
    headers=["order_id","order_date","line_id","product_name_original","size_original","colour_original","quantity_ordered","unit_price_before_tax_cad","line_subtotal_cad","order_subtotal_cad_repeated","order_total_cad_repeated","order_tax_cad_repeated","order_shipping_cad_repeated","return_deadline_estimated"]
    rows=[]
    for i in range(12):
        for j in range(2 if i==0 else 1):
            price=25+25*j;subtotal=75 if i==0 else 25
            rows.append([f"TEST-{i:02}",str(today-datetime.timedelta(days=30)),f"TEST-L{i:02}-{j}","Synthetic "+("Alpha pants" if j else "Zulu jacket"),"S","Blue","1",str(price),str(price),str(subtotal),str(subtotal),"0","0",str(today+datetime.timedelta(days=10+i))])
    return "\n".join("\t".join(row) for row in [headers,*rows])
def no_overflow(page):
    check(page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"),"Document horizontal overflow")
def shot(page,directory,name):
    if directory:
        directory.mkdir(parents=True,exist_ok=True);page.screenshot(path=str(directory/(name+".png")))
def run(browser,url,p,screenshots):
    with context(browser,url,1200,800,"light") as c:
        page=c.new_page();errors=[];record(page,errors,url)
        page.goto(url+p["regression"])
        result=page.locator("#result")
        expect(result).to_contain_text("PASS",timeout=15000)
        lines=result.inner_text().splitlines()
        check(len(lines)>=p["minimumTests"] and all(x.startswith("PASS ") for x in lines),"Regression failure: "+str(lines))
        check(not errors,str(errors));print("PASS real browser regressions:",len(lines),flush=True)
    if p["smoke"]=="example":
        with context(browser,url,390,800,"dark") as c:
            page=c.new_page();errors=[];record(page,errors,url);page.goto(url+p["entry"])
            page.locator("#toggle").click();expect(page.locator("#content")).to_be_visible()
            page.locator("#toggle").click();expect(page.locator("#content")).to_be_hidden()
            check(not errors,str(errors));print("PASS portable example browser",flush=True)
        return
    check(p["smoke"]=="decathlon","Unknown smoke adapter")
    for width,height,theme in [(320,740,"dark"),(390,844,"dark"),(430,932,"light"),(1280,900,"light")]:
        with context(browser,url,width,height,theme) as c:
            page=c.new_page();errors=[];record(page,errors,url)
            page.goto(url+p["entry"])
            expect(page.locator("#empty")).to_be_visible(timeout=15000)
            page.locator("#firstImport").click();page.locator("#paste").fill(fixture());page.locator("#pasteImport").click()
            expect(page.locator("#app")).to_be_visible()
            expect(page.locator("#summaryCompact")).to_have_attribute("aria-expanded","true")
            check(page.locator("#summary .review-track").count()==1,"Expected one progress track")
            no_overflow(page)
            # Verify visible selected text fits available native select interior.
            for selector in ("#filter","#sort","#bands"):
                fits=page.locator(selector).evaluate("""e=>{const s=getComputedStyle(e),c=document.createElement('canvas').getContext('2d');c.font=s.font;return c.measureText(e.selectedOptions[0].text).width+parseFloat(s.paddingLeft)+Math.max(parseFloat(s.paddingRight),20)<=e.clientWidth+1}""")
                check(fits,"Clipped selected value "+selector+" at "+str(width))
            shot(page,screenshots,f"orders-{width}-{theme}")
            page.evaluate("window.scrollTo(0,250)")
            expect(page.locator("#summaryCompact")).to_have_attribute("aria-expanded","false")
            page.evaluate("window.scrollTo(0,0)")
            expect(page.locator("#summaryCompact")).to_have_attribute("aria-expanded","true")
            page.locator("#summaryCompact").click()
            page.locator("#tabReturns").click()
            expect(page.locator("#summaryCompact")).to_have_attribute("aria-expanded","false")
            page.locator("#tabOrders").click();page.locator("#summaryCompact").click()
            expect(page.locator("#summaryCompact")).to_have_attribute("aria-expanded","true")
            # Enter first order using its accessible row; no private data.
            page.locator("#orders").get_by_text("TEST-00",exact=False).first.click()
            expect(page.locator("#drawer")).to_be_visible()
            page.locator("#itemViewTrigger").click()
            popup=page.locator("#itemViewPopup");expect(popup).to_be_visible()
            box=popup.bounding_box();body=page.locator("#detail").bounding_box()
            check(box["x"]>=-1 and box["x"]+box["width"]<=width+1 and box["y"]>=body["y"]-2 and box["y"]+box["height"]<=body["y"]+body["height"]+2,"Popup outside drawer")
            shot(page,screenshots,f"popup-{width}-{theme}")
            page.locator("#itemSort").select_option("high")
            expect(page.locator("[data-item-line]").first).to_have_attribute("data-item-line","TEST-L00-1")
            page.locator('[data-view-control="popup-keep"]').uncheck()
            expect(page.locator('[data-view-control="filter-keep"]')).to_have_attribute("aria-pressed","false")
            page.keyboard.press("Escape");expect(popup).to_be_hidden();expect(page.locator("#drawer")).to_be_visible()
            page.locator('[data-line-id="TEST-L00-1"]').click()
            expect(page.locator("#quickDialog")).to_be_visible()
            expect(page.locator("#quickTitle")).to_contain_text("1 of 2")
            page.locator('#quickActions [data-decision="1"]').click()
            page.locator("#quickNext").click();expect(page.locator("#quickTitle")).to_contain_text("2 of 2")
            page.locator("#quickClose").click();expect(page.locator("#drawer")).to_be_visible()
            expect(page.locator("#orderPrepareBar")).to_be_visible()
            shot(page,screenshots,f"detail-{width}-{theme}")
            thumb=page.locator(".item>.inspection-trigger").first.bounding_box()
            if width<=430:check(thumb["height"]<=thumb["width"]*1.5+2,"Excessive thumbnail height")
            page.reload();expect(page.locator("#app")).to_be_visible()
            state=page.evaluate("JSON.parse(localStorage.getItem('labs.decathlon.v2'))")
            check(state["decisions"]["TEST-L00-1"]==1 and "orderView" not in state and "dashboardPreferred" not in state,"Persistence or transient state")
            page.locator("#workspace").click();expect(page.locator("#workspaceDialog")).to_be_visible()
            with page.expect_download() as d:page.locator("#downloadBackup").click()
            backup=json.loads(open(d.value.path(),encoding="utf-8").read())
            check(backup["decisions"]["TEST-L00-1"]==1,"Backup decision missing")
            # Prove restoration replaces a deliberately changed workspace, not just an already-visible app.
            page.locator("#workspaceDialog [data-close]").click()
            page.locator("#orders").get_by_text("TEST-00",exact=False).first.click()
            page.locator('[data-line-id="TEST-L00-1"]').click()
            page.locator('#quickActions [data-decision="0"]').click()
            page.locator("#quickClose").click()
            page.locator("#drawer [data-close]").click()
            page.locator("#workspace").click()
            page.locator("#showImages").set_checked(not backup["prefs"]["images"])
            changed=page.evaluate("JSON.parse(localStorage.getItem('labs.decathlon.v2'))")
            check(changed["decisions"]["TEST-L00-1"]==0 and changed["prefs"]["images"]!=backup["prefs"]["images"],"Fixture did not change before restore")
            confirmations=[]
            def accept_restore(d):
                confirmations.append((d.type,d.message))
                if d.type=="confirm" and d.message=="Replace local workspace with the selected backup?":
                    d.accept()
                else:
                    d.dismiss()
            page.once("dialog",accept_restore)
            page.locator("#restore").set_input_files({"name":"synthetic.json","mimeType":"application/json","buffer":json.dumps(backup).encode()})
            expect(page.locator("#workspaceDialog")).to_be_hidden()
            check(confirmations==[("confirm","Replace local workspace with the selected backup?")],"Restore confirmation absent or unexpected")
            expected={k:backup[k] for k in ("schema","version","rows","decisions","requests","events")}
            for phase in ("immediate","reload"):
                if phase=="reload":
                    page.reload()
                expect(page.locator("#app")).to_be_visible()
                restored=page.evaluate("JSON.parse(localStorage.getItem('labs.decathlon.v2'))")
                check(all(restored[k]==v for k,v in expected.items()) and restored["prefs"]["images"]==backup["prefs"]["images"],"Restore mismatch "+phase)
            check(not errors,str(errors))
            print("PASS Decathlon actual Chromium",width,height,theme,"startup, filters, disclosure, popup, quick view, preparation, persistence, backup, confirmed changed-state restore and reload",flush=True)
