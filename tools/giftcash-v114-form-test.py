import json, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
server=subprocess.Popen(["node",str(root/"giftcash-v114-form-server.mjs")],stdout=subprocess.PIPE,text=True)
try:
    port=int(server.stdout.readline().strip())
    url=f"http://127.0.0.1:{port}/diagnostic-v114-once"
    with sync_playwright() as p:
        browser=p.chromium.launch()
        page=browser.new_page()
        response=page.goto(url)
        assert response.status==200
        assert response.headers["referrer-policy"]=="same-origin"
        with page.expect_navigation() as navigation:
            page.get_by_role("button",name="Run experiment once").click()
        assert navigation.value.status==503
        data=json.loads(page.locator("body").inner_text())
        assert data["stop"]=="upstream_throttled",data
        assert data["requests_attempted"]==0,data
        browser.close()
    print("PASS genuine Chromium form POST reaches existing limiter; no upstream traffic")
finally:
    server.terminate()
    server.wait(timeout=10)
