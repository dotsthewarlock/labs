# Labs Development Toolkit v1.0
Development-only toolkit for static HTML/CSS/ES-module applications. No change to production application code, storage, architecture or deployment authority.

## Quick start
Requires Python 3.11+ and Node.js 22+ (syntax checking only), plus Chromium via Playwright.
From the toolkit directory:
    python -m pip install -r requirements.txt
    python -m playwright install chromium
    python toolkit.py validate decathlon --root ..
For clean adoption (works without Labs):
    python toolkit.py validate example --root .
For an installed system Chromium, set CHROMIUM_EXECUTABLE to its absolute path. Browser installation is not required in that case. CI installs Chromium with --with-deps.

Commands: check, browser, validate, version, package, verify-archive.
    python toolkit.py check decathlon --root ..
    python toolkit.py browser decathlon --root .. --screenshots /tmp/labs-smoke
    python toolkit.py version decathlon --root .. --revision 20261201-r13
Version is dry-run unless --apply is explicitly supplied. It never commits/pushes. Re-run check after applying and inspect diff.
    python toolkit.py package --output /tmp/labs-dev-toolkit-v1.0.zip
    python toolkit.py verify-archive --archive /tmp/labs-dev-toolkit-v1.0.zip

The runner exits nonzero on failure; logs each check, actual browser regression result and viewport. Do not report a skipped or failed browser gate as a pass. Use an immutable checkout; reuse source across stages, re-read only affected changes or conflicting head. Never test against a user's live localStorage; each browser test uses isolated synthetic data and blocks external requests.
Profiles declare file scope, entry, regression entry, version policy and smoke adapter. Adapt profiles for other projects, retain local domain tests, use the example as a minimal independent adoption check. Decathlon's smoke adapter is an example, not universal policy. See ADOPTION.md.

## Publication
GitHub Actions validation workflow (when installed by receiving project) runs candidate checks with read-only repository permissions, never deploys. Production publication remains an explicitly authorized separate action. Validate exact candidate and clean archive adoption before advancing main. Check Pages publication and download separately. Keep versioned archives immutable. Do not publish browser binaries, node_modules, virtualenvs, reports or private fixtures. Root Pages source may expose public source files; tooling source is intentionally public, not a runtime dependency. Use .gitignore and do not commit generated outputs. Roll back only toolkit changes, preserving application and unrelated docs.
