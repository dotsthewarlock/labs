# Decathlon Return Manager
Responsive static application (RSA/RWA), not a PWA. No backend, build step or dependencies. Public code only. Private TSV/CSV or pasted data is processed locally. Original CDN imagery can be disabled. 

## Modules
index.html shell; model.js pure domain logic; views.js UI composition; app.js controller; styles.css project layout; ../shared/ UI and storage. tests.html uses synthetic fixtures. Local schema v2 migrates v1. Metadata-only enrichment preserves decisions. JSON backups retain requests, events, and preferences.

## Workflow
Review and verify physical condition; prepare local return record; declare in retailer portal; request label when required; record separately confirmed ship-by; pack, hand off, record receipt, validated refund and actual credits. No retailer actions are automated. Shipping fees and allocated taxes are estimates until verified. Do not combine shipments without authorization.

Event import: TSV/CSV id, requestId, type, date, amount, channel, reference, notes. Unique stable IDs deduplicate. Financial events require CAD amounts. See model.js EVENTS. Never infer physical receipt from email subject alone.

Official instructions: https://decathloncanada.zendesk.com/hc/en-ca/articles/45651747657741--How-to-return-a-standard-product
Policy: https://www.decathlon.ca/en/lp/i/returns-exchanges

Quick View: optional original-image inspection with previous/next, shared return controls and context-specific packing. The current action queue derives from purchase/request/event data. Catalogue discovery is not displayed or fetched in Quick View; the optional standalone discovery utility and its tests are retained for potential reuse. No TSV/schema change.

Dashboard defaults to pending order review, nearest upcoming deadlines first and expired orders afterward. Kept and previously returned lines are grouped in expandable history. Return processing and refund history are separate. Workspace contains data, settings and diagnostics. No purchase schema change.

Inspection links original product image to best-effort discovery; actions sit beside details. Shared derived status counts distinguish selected, prepared, received and previously returned quantities. Order overflow contains administrative actions; persistent preparation shortcut does not declare a return.

r9: compact icon-based item decisions with one contextual legend, labelled Quick View actions, review-progress metrics and conditional operational indicators, unified filter toolbar and navigation tabs, Workspace list rows and collapsed diagnostics. Shared semantic typography and SVG icons. No persisted schema or storage-key change.

## Development workflow
See [DEVELOPMENT.md](DEVELOPMENT.md) for durable project-specific guidance and [the portable workflow package](../workflow/README.md) for ChatGPT-assisted rapid development and release conventions.

Development workflow v1.2 adopts contextual EVAL / SPEC / GO intent panels with recommended eligible defaults, optional context and explicit execution authority. PLAN remains an alias for SPEC. See [DEVELOPMENT.md](DEVELOPMENT.md) and [GPT instructions](../workflow/GPT-INSTRUCTIONS.md).

r10: primary navigation above native expandable workspace summary; redundant Next actions removed while task projections and preparation shortcuts remain. Order detail uses transient all-enabled status filters and stable item sorting by original order, displayed line subtotal or name; no collapsed product history. Quick View retains the visible sequence and order-view state. No schema or storage-key change.

r11: expanded-default dashboard with a single progress track, compact deadline/review/net metrics, transient manual preference and scroll-aware temporary minimization with hysteresis and reduced-motion support. Lightweight interactive status legend and anchored View popup share r10 sort/filter state. No persisted schema, storage key, or domain change.

r12: responsive Orders filters; compact mobile dashboard with semantic full-width net metric; individually wrapping View legend, relevant operational status options, drawer-bounded popup with accessible reset and preserved internal scroll/focus; top-aligned mobile thumbnails; singular deadline wording. r11 disclosure state and workspace contracts unchanged. Workflow v1.2 retained.
