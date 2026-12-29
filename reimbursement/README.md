# Reimbursement R2.4.2 — Publish Workspace

Static, browser-local Labs app. No runtime dependencies, analytics, receipt uploads or account automation. Import private JSON locally; export workspace backups regularly. Archive PDFs are not stored here. Shared-origin localStorage is not encrypted or isolated.

## Publication

Startup and Refresh read reimbursement/workspace.json on main via the GitHub Contents API. Offline recovery uses local storage when the app can open. Cancel replacement to preserve local edits, export them, and reconcile before publishing. A missing base permits creation only. Conflicts require Refresh. After an uncertain write, refresh before retrying.

Publish Workspace requires a short-lived fine-grained token for dotsthewarlock/labs with Contents read/write. It grants repository-wide content access. Only enter it on a trusted deployment. Disconnect clears the in-memory credential. Revoke on GitHub if exposed.

G7 requires separate explicit authorization for deployment and public disclosure. Publishing writes validated schema 1 data with the existing updated_at transport field. This includes notes, history, identifiers, filenames and Drive references. Anyone with a shared link may gain access under existing Drive permissions. Rolling back to R2.4.1 restores the previous UI but cannot undo disclosure or remove Git history. Export before upgrading.

## Workflow
Use filters for collection and claims. Collection placeholders need an official receipt, missing records need booking discovery. Select a row for merchant-specific receipt/history links, typed identifiers and Copy & Open (clipboard only; no private URL parameters). Some agency-issued tickets require agency receipts. Mark Receipt acquired only when authoritative evidence exists; Undo restores the previous status during the current session. Resolve booking stores local overrides, not changes to source evidence. Workspace contains import/export/clear; malformed, oversized and conflicting imports do not replace existing data without review.

## R2.4.1

Each document has inline Open and Download actions. The primary document carries the expense once. Use the full invoice amount. Private filenames may include verified confirmation and ticket numbers. Keep them outside the public repository.

Optional CAD fx evidence stores source BOC, rate_date, rate and usd_amount. Flight purchase and confirmed hotel checkout dates determine the quote. Evidence takes precedence over cached observations. USD records omit fx.

Attach a prepared private archive once through files with a Drive ID, a name ending in _USD<total>.zip and type from packageType(tripRecords). Rebuild after source changes. The metadata digest cannot detect replacement of bytes under an unchanged Drive ID. Verify file hashes during preparation. Drive may require sign-in or confirmation.

Export a private R2.4.0 backup before upgrading. To roll back, export newer edits separately, restore R2.4.0 code and import the verified prior backup into a clean workspace. Earlier versions may reject fx or display ZIPs as receipts.

## Data and compatibility
Schema version 1, stable dataset ID and record IDs. R1 evidence_status, status_origin, document_status, claim_status, notes and references remain. R2 adds provider_id, booking_agency, booking_identifiers (kind/value pairs) and booking_overrides. Source values and local overrides remain distinct. Imports of v01/v02 normalize merchant and typed identifiers, preserve explicit statuses, notes and local overrides, and review conflicts. Unknown values remain unknown. The original R1 localStorage key is retained; old R1 code cannot read new R2 fields after an R2 save. Export a pre-upgrade backup if rollback to R1 is needed; code rollback alone does not reverse local schema evolution. R2 backups retain local edits and can be reimported in R2.

Web Locks and a raw-byte comparison protect against stale writes. Storage failures preserve an exportable draft when a valid proposed state exists. Changes stay local until publication; close stale tabs before editing. On failure use Workspace > Export unsaved draft; do not clear until a backup has been checked.

## Verification
Run `python tools/toolkit.py check reimbursement --root .` and `python reimbursement/tests/smoke.py` with maintained development dependencies. The existing Labs CI runs synthetic checks only. Review actual Chromium screenshots before promotion. Release asset revision 20261229-r242. Merchant URLs are public fixed destinations verified against official help; authenticated receipt retrieval is manual.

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

Manual import retains prior private links for omitted file fields and empty attachment lists. Published refresh replaces the validated workspace as a unit.

## R2.4.0 trips and USD totals

Trip groups use the event, location and overlapping travel dates. Separate dates for the same event remain distinct. An unconfirmed lodging window can join two flight legs only when the boundaries align within one week. Conflicting windows stay separate. Review ambiguous dates in the booking editor. Trips default to collapsed. Expand to view charges, category subtotals, folders and claim actions. Filters change the rows displayed while trip totals remain complete across all categories. Open folder uses existing private folder links. Choose Download in Drive for an archive.

Each distinct expense record counts once, regardless of supporting files. Reissued documents for the same expense should remain attached to one record. Unknown costs, unconfirmed searches and explicit non-expenses do not contribute a fabricated zero. Estimated and partial sums are labeled. Claims and collection remain independent.

The browser requests public FXUSDCAD observations by date range from the Bank of Canada Valet service. It sends no amounts, merchant names, record IDs or user credentials. Each CAD charge is divided by the daily CAD-per-USD quote for its purchase date and rounded to USD cents before summing. A prior published quote within seven days covers a historical non-publication date. Same-day rates still awaiting publication, missing dates and unavailable rates remain pending. An asterisk indicates a conversion. Expand the receipt for source amount, rate and effective date. The reporting conversion is indicative and may differ from card settlement.

The separate labs.reimbursement.fx.v1 browser cache stores the series, requested date, effective date, rate and retrieval time. Successful historical lookups survive reloads and imports. Unresolved dates retry when back online or after a reload. No cache data enters exports. The workspace storage key and JSON schema are unchanged. For rollback, restore the R2.3.0 application files and retain workspace data. R2.3.0 ignores the FX cache.
