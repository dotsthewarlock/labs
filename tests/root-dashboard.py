"""Hosted root dashboard acceptance: trusted synthetic routes and exact public sources."""
import functools
import hashlib
import http.server
import pathlib
import threading
from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = pathlib.Path("/tmp/labs-root-smoke")
OUT.mkdir(exist_ok=True)
RAW = "https://raw.githubusercontent.com/dotsthewarlock/labs-library/main/workflow/"
PI = RAW + "LABS-PROJECT-INSTRUCTIONS.md"
PROMPTS = RAW + "PROMPTS.md"
CANONICAL = (PI, PROMPTS)
PI_TEXT = "# Labs — AI Development\n\n## Canonical authorities\n\nFixture.\n\n## Canonical modification authority\n\nFixture.\n"
NEW = "EVAL — New synthetic stream."
RESUME = "EVAL — Resume synthetic stream."
FENCE = chr(96) * 3
PROMPT_TEXT = "\n".join(["# Reusable milestone prompts", "## Labs stream initialization (NEW)", "", FENCE+"text", NEW, FENCE, "", "## Labs existing-stream reconciliation (RESUME)", "", FENCE+"text", RESUME, FENCE, "", "## Assessment", "Other section."])
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = "http://127.0.0.1:"+str(server.server_port)
headers = {"access-control-allow-origin":"*", "content-type":"text/plain; charset=utf-8"}
def expected_prompt(text, heading):
    return text.split(heading+"\n",1)[1].split(FENCE+"text\n",1)[1].split("\n"+FENCE,1)[0]
def git_blob(data):
    return hashlib.sha1(("blob "+str(len(data))+"\0").encode()+data).hexdigest()
def click_copy(page, key, expected_status):
    page.locator('[data-copy="'+key+'"]').click()
    expect(page.locator("#copy-status")).to_have_text(expected_status, timeout=12000)
def check_projects(page):
    expect(page.locator("#projects li")).to_have_count(3)
    assert page.locator("#projects a").evaluate_all("(nodes)=>nodes.map(n=>n.getAttribute('href'))")==["./decathlon/","./reimbursement/","./batch-file/"]
    page.locator("#search").evaluate("(e)=>{e.hidden=false}")
    page.locator("#search").fill("reimbursement")
    expect(page.locator("#projects li")).to_have_count(1)
    page.locator("#search").fill("nothing matches")
    expect(page.locator("#message")).to_have_text("No matching projects.")
    page.locator("#search").fill("")
    expect(page.locator("#projects li")).to_have_count(3)
    page.locator("#search").evaluate("(e)=>{e.hidden=true}")
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    assert browser.version=="159.0.8154.6"
    context=browser.new_context(permissions=["clipboard-read","clipboard-write"], viewport={"width":1280,"height":900})
    page=context.new_page()
    errors=[]
    page.on("pageerror", lambda error:errors.append(str(error)))
    state={"pi":PI_TEXT,"prompts":PROMPT_TEXT,"failure":None,"requests":[]}
    def synthetic(route):
        url=route.request.url
        if url.startswith(origin+"/"):
            route.continue_()
        elif url in (PI,PROMPTS):
            state["requests"].append(url)
            if state["failure"]=="http":
                route.fulfill(status=503,headers=headers,body="Unavailable")
            elif state["failure"]=="timeout":
                # Leave request pending until the app's bounded abort.
                return
            else:
                route.fulfill(status=200,headers=headers,body=state["pi"] if url==PI else state["prompts"])
        else:
            route.abort()
    context.route("**/*",synthetic)
    page.goto(origin+"/")
    check_projects(page)
    for key,value,status in [("pi",PI_TEXT,"Project instructions copied."),("new",NEW,"New stream prompt copied."),("resume",RESUME,"Existing stream prompt copied.")]:
        click_copy(page,key,status)
        assert page.evaluate("navigator.clipboard.readText()")==value
    state["pi"]=PI_TEXT+"Updated fixture.\n"
    click_copy(page,"pi","Project instructions copied.")
    assert page.evaluate("navigator.clipboard.readText()")==state["pi"]
    assert state["requests"]==[PI,PROMPTS,PROMPTS,PI]
    print("PASS native clipboard, exact payloads and fresh per-click retrieval")
    # Rejection must offer the exact fetched payload, not a stale value.
    page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:()=>Promise.reject(new Error('denied'))}})")
    click_copy(page,"resume","Clipboard unavailable. Copy the retrieved text manually.")
    expect(page.locator("#manual-copy")).to_have_value(RESUME)
    expect(page.locator("#manual-copy")).to_be_focused()
    assert page.locator("#copy-source").get_attribute("href").endswith("#labs-existing-stream-reconciliation-resume")
    for failure in ("http","malformed","timeout"):
        state["failure"]=failure
        if failure=="malformed":
            state["prompts"]="# unexpected"
        click_copy(page,"new","Could not retrieve current instructions. Try again or open the canonical source.")
        expect(page.locator("#manual-field")).to_be_hidden()
        expect(page.locator("#copy-source")).to_be_visible()
        assert page.locator("#manual-copy").input_value()==""
        assert page.locator('[data-copy="new"]').get_attribute("aria-disabled") is None
    state["failure"]=None
    state["prompts"]=PROMPT_TEXT
    page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined})")
    click_copy(page,"new","Clipboard unavailable. Copy the retrieved text manually.")
    expect(page.locator("#manual-copy")).to_have_value(NEW)
    assert not errors, errors
    print("PASS clipboard denial, missing API, malformed source, HTTP failure, timeout and recovery")
    context.close()
    for width,height,scheme in [(320,740,"dark"),(390,844,"light"),(1280,900,"light")]:
        ctx=browser.new_context(viewport={"width":width,"height":height},color_scheme=scheme)
        ctx.route("**/*",synthetic)
        p=ctx.new_page()
        p.goto(origin+"/")
        expect(p.locator("#projects li")).to_have_count(3)
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        buttons=p.get_by_role("button",name="Copy",exact=False)
        expect(buttons).to_have_count(3)
        for btn in buttons.all():
            box=btn.bounding_box()
            assert box["height"]>=48 and box["width"]>=48
        p.keyboard.press("Tab")
        expect(buttons.first).to_be_focused()
        assert buttons.first.evaluate("(e)=>getComputedStyle(e).outlineStyle")!="none"
        p.keyboard.press("Tab")
        expect(buttons.nth(1)).to_be_focused()
        p.screenshot(path=str(OUT/f"{width}-{scheme}.png"),full_page=True)
        ctx.close()
    print("PASS responsive layouts, keyboard focus, touch targets and project filtering/navigation")
    # Keyboard activation and progressive fallback do not depend on clipboard permission.
    ctx=browser.new_context()
    ctx.route("**/*",synthetic)
    p=ctx.new_page()
    p.add_init_script("Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined})")
    p.goto(origin+"/")
    p.keyboard.press("Tab")
    p.keyboard.press("Tab")
    p.keyboard.press("Enter")
    expect(p.locator("#manual-copy")).to_have_value(NEW)
    expect(p.locator("#manual-copy")).to_be_focused()
    expect(p.locator('nav[aria-label="Development resources"] a')).to_have_count(4)
    ctx.close()
    ctx=browser.new_context(java_script_enabled=False)
    ctx.route("**/*",synthetic)
    p=ctx.new_page()
    p.goto(origin+"/")
    expect(p.get_by_role("link",name="project instructions",exact=True)).to_be_visible()
    expect(p.get_by_role("link",name="stream prompts",exact=True)).to_be_visible()
    ctx.close()
    print("PASS keyboard activation and no-JavaScript source links")
    # Only the two fixed public canonical endpoints and local fixtures are allowed.
    live=browser.new_context(permissions=["clipboard-read","clipboard-write"])
    def allowed(route):
        if route.request.url.startswith(origin+"/") or route.request.url in CANONICAL:
            route.continue_()
        else:
            route.abort()
    live.route("**/*",allowed)
    p=live.new_page()
    p.goto(origin+"/")
    bodies={}
    for key,url,label in [("pi",PI,"Project instructions copied."),("new",PROMPTS,"New stream prompt copied."),("resume",PROMPTS,"Existing stream prompt copied.")]:
        with p.expect_response(lambda response:response.url==url,timeout=12000) as received:
            p.locator('[data-copy="'+key+'"]').click()
        response=received.value
        assert response.ok
        data=response.body()
        print("LIVE_CANONICAL_BLOB", url, git_blob(data))
        body=data.decode("utf-8")
        expected=body if key=="pi" else expected_prompt(body,"## Labs stream initialization (NEW)" if key=="new" else "## Labs existing-stream reconciliation (RESUME)")
        expect(p.locator("#copy-status")).to_have_text(label,timeout=12000)
        assert p.evaluate("navigator.clipboard.readText()")==expected
    print("PASS live canonical CORS retrieval and exact verified clipboard payloads")
    live.close()
    browser.close()
server.shutdown()
