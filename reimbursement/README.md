# Reimbursement Dashboard R1
Empty, browser-local Labs application. Import a private version 1 JSON dataset or exported backup from your device; no upload, network data calls, analytics, or account access. Historical booking references, ticket/folio numbers, dates, currency and receipt names are allowed. Do not include passenger names, account IDs, live credit/voucher numbers, payment credentials or private URLs. Notes are user-owned private text. GitHub contains only source and synthetic fixtures.

## Data contract
Top-level schema_version: 1, dataset_id: stable string, records: array (max 500, 1 MB total). Each record has stable unique id, confirmation and merchant (nullable), event, location, category (hotel or airfare), route, purchase_date (nullable), travel_start/travel_end (YYYY-MM-DD), date_precision (confirmed/search_window), amount and currency (USD/CAD or both null), amount_basis (documented/estimated/unknown), document_status (missing/available/not_applicable), claim_status (unverified/not_submitted/submitted/reimbursed/not_applicable), references and identifiers (string arrays), details and working notes. Missing receipts have unknown amounts, not zero. No monetary totals across currencies.

## Use and recovery
Import, review material source changes, and apply or cancel. Merge by stable ID; existing notes and document/claim statuses win, new records append, omitted records remain. Different dataset IDs are rejected. Export JSON to back up the entire workspace; to replace with an older backup, export the current workspace, explicitly clear, then import. LocalStorage key labs.reimbursement.v1 is unencrypted and shared-origin scripts may access it. No cross-device sync. Web Locks coordinate writes; stale tabs refuse to overwrite. If storage fails, preserve unsaved text and export the last committed workspace. Do not use public/shared devices.

## Validation
Use the existing toolkit structural check: python tools/toolkit.py check reimbursement --root .
Run actual Chromium: python reimbursement/tests/smoke.py
The runner uses maintained toolkit helpers and synthetic data only. Existing Decathlon validation remains unchanged. Asset revision 20261203-reimbursement-r1. No private datasets in repo, fixtures, logs or releases.
