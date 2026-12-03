# GiftCash Sell Rates v1.0 — candidate
Authorized sell-only utility. No private datasets or credentials in public repository. Uses shared M3 CSS; no build, dependencies, database or new workflow.
 
## Deployment gate
**Do not set PUBLIC_RATES_ENABLED=true unless GiftCash confirms redistribution is permitted.** Until then the Worker fails closed; frontend endpoint is intentionally empty. An authenticated alternative requires a separately validated access setup. No key should be pasted in chat or committed.
 
1. In Cloudflare, create a dedicated module Worker (worker.js); configure ALLOWED_ORIGIN=https://dotsthewarlock.github.io, RATE_LIMITER binding (10 requests/60 seconds, unique namespace), and GIFTCASH_API_KEY as a secret. Leave PUBLIC_RATES_ENABLED=false. Rate limiter and cache are local to Cloudflare location, not globally enforced. No other API paths.
2. Once redistribution is established, configure PUBLIC_RATES_ENABLED=true and verify real CA/US response, data coverage, rate limits, stale fallback and key isolation. If not authorized, keep disabled and implement verified authenticated access before activation.
3. Set rates-endpoint meta content in index.html to the verified HTTPS Worker /rates URL. Verify exact candidate in Chromium with synthetic fixtures, mobile 360px and desktop, dark/light, keyboard, sorting, boundary and unavailable results, stale/error/export, root manifest navigation. No private test fixtures in repo.
4. Only after mandatory gates, mark manifest ready, publish existing Pages workflow, verify actual URLs. Roll back via candidate commit revert and independent Worker rollback.
 
## Behavior
One upstream request for both markets. 5 minute freshness, 24h cache retention subject to eviction, local last-good snapshot, 15 second client refresh cooldown, 10s upstream timeout, per-IP and per-location upstream guard, no forced cache bypass. CORS is not authentication. Backend returns allowlisted fields only. Null estimates remain null; currency mismatch prevents payout calculation. Bulk unavailable is shown as unavailable, not inferred. Key expiry must be extended within 90 days or rotated in dashboard.
 
## Candidate evidence / outstanding gates
Synthetic domain checks exercised highest shared-boundary standard/bulk rates, unsupported denomination, null payout, account-field exclusion, incomplete markets rejection. No live key, US retrieval, browser smoke, or Pages deployment verified yet. Candidate is not production-ready. Baseline 9e3d1c4a4a78b920d7e7767b8deffc8cf3f80755.
