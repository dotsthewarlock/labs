# Decathlon Return Manager
Responsive static application (RSA/RWA), not a PWA. No backend, build step or dependencies. Public code only. Private TSV/CSV or pasted data is processed locally. Original CDN imagery can be disabled. 

## Modules
index.html shell; model.js pure domain logic; views.js UI composition; app.js controller; styles.css project layout; ../shared/ UI and storage. tests.html uses synthetic fixtures. Local schema v2 migrates v1. Metadata-only enrichment preserves decisions. JSON backups retain requests, events, and preferences.

## Workflow
Review and verify physical condition; prepare local return record; declare in retailer portal; request label when required; record separately confirmed ship-by; pack, hand off, record receipt, validated refund and actual credits. No retailer actions are automated. Shipping fees and allocated taxes are estimates until verified. Do not combine shipments without authorization.

Event import: TSV/CSV id, requestId, type, date, amount, channel, reference, notes. Unique stable IDs deduplicate. Financial events require CAD amounts. See model.js EVENTS. Never infer physical receipt from email subject alone.

Official instructions: https://decathloncanada.zendesk.com/hc/en-ca/articles/45651747657741--How-to-return-a-standard-product
Policy: https://www.decathlon.ca/en/lp/i/returns-exchanges

Quick View: optional original-image inspection with previous/next, shared return controls and context-specific packing. The current action queue derives from purchase/request/event data. discovery.js uses encoded search, existing or session-only candidate links, and bounded CORS-dependent JSON-LD retrieval; no proxy, no automatic search-result scraping. Candidate variant is not verified. No TSV/schema change.
