#!/usr/bin/env python3
"""Reusable static application validation; no network writes or publication."""
import argparse, contextlib, functools, hashlib, http.server, json, os, pathlib, re, subprocess, sys, tempfile, threading, time, zipfile
HERE = pathlib.Path(__file__).resolve().parent
ASSET = re.compile(r"""['"]((?:\./|\.\./)[^'"\s<>?#]+\.(?:js|mjs|css))(?:\?v=([A-Za-z0-9._-]+))?['"]""")
PACK = ("README.md","ADOPTION.md","VERSION","requirements.txt","toolkit.py","smoke.py","CI-EXAMPLE.yml","profiles/decathlon.json","profiles/example.json","example/index.html","example/app.js","example/tests.html","example/tests.js")
def require(ok, message):
    if not ok: raise AssertionError(message)
def profile(name):
    require(re.fullmatch(r"[A-Za-z0-9_-]+",name),"Invalid profile name")
    return json.loads((HERE/"profiles"/(name+".json")).read_text())
def source_files(root,p):
    files=set()
    for name in p["paths"]:
        path=(root/name).resolve()
        require(path.is_relative_to(root) and path.is_dir(),"Invalid source path: "+name)
        files.update(x for x in path.rglob("*") if x.is_file() and x.suffix in (".html",".js",".mjs",".css"))
    return sorted(files)
def check(root,p):
    revisions=set()
    files=source_files(root,p)
    for path in files:
        s=path.read_text(encoding="utf-8")
        if path.suffix in (".js",".mjs"):
            result=subprocess.run(["node","--input-type=module","--check"],input=s,text=True,capture_output=True)
            require(result.returncode==0,str(path)+": "+result.stderr)
        if path.suffix==".html":
            ids=re.findall(r'\bid="([^"]+)"',s)
            require(len(ids)==len(set(ids)),"Duplicate HTML id: "+str(path))
        for m in ASSET.finditer(s):
            dest=(path.parent/m[1]).resolve()
            require(dest.is_relative_to(root) and dest.is_file(),"Missing/unsafe local asset: "+str(path)+" -> "+m[1])
            if p.get("versioned"):
                require(bool(m[2]),"Unversioned local asset: "+str(path)+" -> "+m[1])
                revisions.add(m[2])
    for key in ("entry","regression"):
        path=(root/p[key]).resolve()
        require(path.is_relative_to(root) and path.is_file(),"Missing "+key)
    if p.get("versioned"): require(len(revisions)==1,"Inconsistent revisions: "+str(revisions))
    # For Decathlon, resolve static controller/view ID lookups. Dynamic IDs explicitly declared.
    if p.get("smoke")=="decathlon":
        html=(root/p["entry"]).read_text()
        ids=set(re.findall(r'\bid="([^"]+)"',html))|{"quickActions","quickStatus","itemSort","itemViewPopup","itemViewTrigger"}
        for name in ("app.js","views.js","quick-view.js"):
            s=(root/pathlib.Path(p["entry"]).parent/name).read_text()
            missing=set(re.findall(r"\$\('([^']+)'\)",s))-ids
            require(not missing,"Missing DOM IDs in "+name+": "+str(missing))
    print("PASS structural check:",len(files),"files; revisions",sorted(revisions),flush=True)
def version(root,p,revision,apply):
    require(p.get("versioned"),"Profile does not use revision queries")
    require(bool(re.fullmatch(r"[A-Za-z0-9._-]+",revision)),"Invalid revision")
    changes=[]
    for path in source_files(root,p):
        s=path.read_text(encoding="utf-8")
        new=ASSET.sub(lambda m:m[0][0]+m[1]+"?v="+revision+m[0][-1],s)
        if new!=s: changes.append((path,new))
    for path,new in changes:
        print(("WRITE " if apply else "DRY RUN ")+str(path.relative_to(root)))
        if apply: path.write_text(new,encoding="utf-8")
    print("Changed files:",len(changes))
def manifest(entries):
    return "".join(hashlib.sha256(data).hexdigest()+"  "+name+"\n" for name,data in sorted(entries.items())).encode()
def verify_archive(path):
    with zipfile.ZipFile(path) as z:
        names=z.namelist()
        require(len(names)==len(set(names)),"Duplicate archive names")
        require(set(names)==set(PACK)|{"SHA256SUMS"},"Unexpected/missing archive member")
        require(z.testzip() is None,"CRC failure")
        require(z.read("SHA256SUMS")==manifest({n:z.read(n) for n in PACK}),"Checksum mismatch")
    print("PASS archive integrity:",len(names),"members")
def package(path):
    entries={n:(HERE/n).read_bytes() for n in PACK}
    entries["SHA256SUMS"]=manifest(entries)
    with zipfile.ZipFile(path,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for n,data in sorted(entries.items()):
            info=zipfile.ZipInfo(n,(2026,12,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(info,data)
    verify_archive(path)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
@contextlib.contextmanager
def serve(root):
    server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Quiet,directory=str(root)))
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    try: yield "http://127.0.0.1:"+str(server.server_port)+"/"
    finally: server.shutdown();server.server_close();thread.join()
def browser(root,p,screenshots):
    from playwright.sync_api import sync_playwright
    from smoke import run
    with serve(root) as url,sync_playwright() as pw:
        options={"headless":True}
        if os.environ.get("CHROMIUM_EXECUTABLE"):options["executable_path"]=os.environ["CHROMIUM_EXECUTABLE"]
        b=pw.chromium.launch(**options)
        try: run(b,url,p,screenshots)
        finally:b.close()
def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("command",choices=["check","browser","validate","version","package","verify-archive"])
    cli.add_argument("project",nargs="?",default="example")
    cli.add_argument("--root",type=pathlib.Path,default=pathlib.Path.cwd())
    cli.add_argument("--revision");cli.add_argument("--apply",action="store_true")
    cli.add_argument("--screenshots",type=pathlib.Path)
    cli.add_argument("--output",type=pathlib.Path);cli.add_argument("--archive",type=pathlib.Path)
    a=cli.parse_args();start=time.monotonic()
    if a.command=="package":require(a.output,"--output required");package(a.output)
    elif a.command=="verify-archive":require(a.archive,"--archive required");verify_archive(a.archive)
    else:
        root=a.root.resolve();p=profile(a.project)
        if a.command in ("check","validate"):check(root,p)
        if a.command in ("browser","validate"):browser(root,p,a.screenshots)
        if a.command=="version":version(root,p,a.revision or "",a.apply)
    print("PASS",a.command,"elapsed",round(time.monotonic()-start,2),"seconds",flush=True)
if __name__=="__main__":
    try:main()
    except Exception as e:print("FAIL:",e,file=sys.stderr);raise
