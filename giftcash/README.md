# GiftCash Sell Rates v1.0 — private candidate
Private personal use only. Public Labs contains source and a launcher; no account-specific data or credentials. The Worker serves the actual UI and /rates on the same Access-protected hostname. This avoids cross-site cookies and CORS. Existing Labs Pages remains unchanged until release acceptance.
 
## Deployment
Worker name giftcash-rates. Deploy worker.js and generated site.js module in one multipart upload; site.js exports a path-to-body/type map generated from dashboard.html, style.css, app.js and ../shared/m3.css (no build tooling or dependencies). Private Worker origin https://giftcash-rates.dotsthewarlock.workers.dev. Access owner-only policy, passkeys/email PIN, 24h session; no previews. Worker checks native ctx.access.getIdentity() and configured OWNER_EMAIL before all routes, fails closed without trusted context. Owner email binding is configured only on Worker, not in Git. Do not expose data publicly.
Bindings: PRIVATE_ORIGIN, OWNER_EMAIL, PRIVATE_RATES_ENABLED, GIFTCASH_API_KEY (secret, retain across deployment), RATE_LIMITER (10/60s). No arbitrary URLs or transactions. Set private rates enabled only after Access policy and rejection checks. 
5min fresh cache, 24h retention subject to eviction, local last snapshot, 15s refresh cooldown, 10s upstream timeout. Null payout preserved; country/currency mismatch prevents payout calculation. Bulk unavailable is not inferred. Renew key within 90 days.
 
## Acceptance
Owner login and real CA/US data validation required. Test exact boundaries, mobile 360px/desktop, dark/light, keyboard, sorting, search, export, stale/error, unauthorized and spoofed identity rejection. No real fixtures in Git. Existing manifest remains draft until all mandatory gates. Rollback: candidate branch baseline 6e76dde; previous fail-closed Worker deployment. 

## Integration recovery (v1.0.2)
Owner screenshot confirms UI loads but rates returned generic HTTP 503. Distinguish fixed upstream status/transport/content/schema error codes (never response body or secret). If combined response omits a market, retry explicitly scoped CA/US reads. Private guard unchanged. Live success remains unverified.

## Transport compatibility recovery (v1.0.3)
Observed upstream_network from private owner browser. Worker uses manual redirect mode instead of redirect:error (latter requires fetch_redirect_error on this compatibility date). Never follows redirects or forwards credentials. Replaces AbortSignal.timeout with explicit AbortController timeout and exposes only allowlisted transport diagnostic codes. Live acceptance remains pending.

## v1.1 frontend candidate
Responsive Compare and Lookup modes, six denomination presets, accessible disclosure, sorting and persisted compatible preferences. Backend worker.js unchanged. Candidate runtime acceptance requires real Chromium fixtures, private live CA/US rendering and tier reconciliation. Earlier CA snapshot 41 rows/163 tiers; observed v1.0.3 UI 38 rows, missing Home Depot, Michaels and Tim Hortons; no new names. Cause unverified. Production Labs launcher remains draft; rollback v1.0.3 candidate c0db83057481a3fadceeb9a536bb6097300129b4, Worker version 472f5b43-7950-4858-97b0-be84c58ad273. No private rate fixtures in Git.

Chromium run 47030290881 found the view selector matching body and button; restrict pressed states and handlers to buttons. Retest required before deployment. Existing v1.0.3 remains live.
