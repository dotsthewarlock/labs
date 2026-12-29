# Reimbursement R2.3.0 — Receipt Acquisition Workspace

Static, browser-local Labs app. No runtime dependencies, analytics, receipt uploads, account automation or private data in GitHub. Import private JSON locally; export workspace backups regularly. Archive PDFs are not stored here. Shared-origin localStorage is not encrypted or isolated.

## Workflow
Collect is the default: placeholders need an official receipt, missing records need booking discovery. Select a row for merchant-specific receipt/history links, typed identifiers and Copy & Open (clipboard only; no private URL parameters). Some agency-issued tickets require agency receipts. Mark Receipt acquired only when authoritative evidence exists; Undo restores the previous status during the current session. All expenses and Claims are separate views. Resolve booking stores local overrides, not changes to source evidence. Workspace contains import/export/clear; malformed, oversized and conflicting imports do not replace existing data without review.

## Data and compatibility
Schema version 1, stable dataset ID and record IDs. R1 evidence_status, status_origin, document_status, claim_status, notes and references remain. R2 adds provider_id, booking_agency, booking_identifiers (kind/value pairs) and booking_overrides. Source values and local overrides remain distinct. Imports of v01/v02 normalize merchant and typed identifiers, preserve explicit statuses, notes and local overrides, and review conflicts. Unknown values remain unknown. The original R1 localStorage key is retained; old R1 code cannot read new R2 fields after an R2 save. Export a pre-upgrade backup if rollback to R1 is needed; code rollback alone does not reverse local schema evolution. R2 backups retain local edits and can be reimported in R2.

Web Locks and a raw-byte comparison protect against stale writes. Storage failures preserve an exportable draft when a valid proposed state exists. No cross-device sync; close stale tabs before editing. On failure use Workspace > Export unsaved draft; do not clear until a backup has been checked.

## Verification
Run `python tools/toolkit.py check reimbursement --root .` and `python reimbursement/tests/smoke.py` with maintained development dependencies. The existing Labs CI runs synthetic checks only. Review actual Chromium screenshots before promotion. Release asset revision 20261228-r230. Merchant URLs are public fixed destinations verified against official help; authenticated receipt retrieval is manual.

## R2.1 identifiers
Additional types: historical_ticket, folio_window, room, suite, floor, online_booking. Typed values remain strings. The editor supports multiple entries; source and effective values are reconciled, with durable identifier_removals preserving explicit deletions. Export R2.1 backups before rollback; R2 cannot read extended types. Copy & Open never uses room or historical ticket as a generic fallback.

## R2.2 — Native mobile navigation
At narrow widths, opening a record creates one same-document history entry. Browser Back/swipe and the in-app Back button return to the list with its filters, selected row, scroll and focus; Forward reopens an eligible record. Desktop remains two-pane and desktop-only selection does not push history. The route marker contains no private values; record context lives only in document memory. A full reload of a detail entry returns to the list, and Back from the list is normal browser navigation. No data-schema or storage-key change. Validate actual iOS edge-swipe separately on a native device.

## R2.3.0 compact layout and Drive attachments

Expand the summary for totals and Filters for event, status and sort options. When collection is complete, Review claims shows unverified and unsubmitted items. Workspace > All files starts with the current event filter. Show all events resets only the files view.

Optional fields on a private schema 1 record (synthetic example)

```json
{
  "files": [{"name":"Receipt.pdf","type":"receipt","drive_file_id":"ExampleFile"}],
  "event_folder_url":"https://drive.google.com/drive/folders/ExampleFolder"
}
```

A file may supply a Drive file view URL in `url` instead of an ID. Include `resourcekey` if required. Existing Drive file view links in `references` remain usable. The display deduplicates by file ID. Open and Download use Drive permissions and may prompt for sign-in. The app does not host documents. These fields never mark receipts acquired. Keep file links, folder URLs, private references, identifiers, notes and backups out of public snapshots.

Refresh retains the existing Drive source and manual JSON fallback. The timestamp describes the incoming source. Omitted file fields and empty attachment lists retain prior private links. Review nonempty replacements before applying. Use a private backup before upgrading. For rollback, retain the latest private backup separately and restore the pre-upgrade backup in a clean R2.2 workspace. R2.2 rejects records containing the new fields. Reconcile later edits before resuming work.
