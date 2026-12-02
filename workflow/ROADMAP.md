# Labs Library roadmap
P0 planning baseline Labs 9d74334fef4c43ac8023feb1b924af4eb035a049: Decathlon r12, Workflow v1.2, Toolkit v1.0. Prior 34/34 Chromium regressions and four viewport passes: https://github.com/dotsthewarlock/labs/actions/runs/46747439277. Pages succeeded: https://github.com/dotsthewarlock/labs/actions/runs/46908166088; served toolkit ZIP bytes previously unverified. This is scope/status guidance, not authorization; verify actual head/run before claiming completion.

| Phase | State at P0 candidate | Deliverables/gates |
| --- | --- | --- |
| P0 | Authorized candidate | Durable charter, roadmap, workflow v1.3, document/matrix review, archive integrity, historical preservation, unchanged runtime, Pages/download verification |
| P1 | Planned, access prerequisite | Dedicated library repo, canonical asset copies, catalogue, adoption/contribution guidance; verify permissions, migration and compatibility |
| P2 | Planned | Unified v1.0.0 release, manifest/checksums, source correspondence, clean adoption, actual published ZIP; then transition canonical ownership and link old resources |
| P3 | Deferred separate SPEC/GO | Selective Decathlon reference refactor; actual Chromium/domain regression, storage/schema compatibility and unchanged user behavior |
| P4 | Planned | Minimal independently initialized synthetic/real project, optional starter, selective reuse, actual browser checks and friction measurement |
| P5 | Planned | Traceable upstream contribution, ratification evidence and compatible downstream adoption |

P1 proposed repo returned 404 at planning; repo creation not exposed by current connector. Verify access first; manual creation if required using outcome-aware intervention. Not proof repo absent. No P1–P5 work in P0. After P0 verified: SPEC P1 (EVAL access/intervention if needed); STAT if publication or live archive verification outstanding. Record status only on evidence.

## Reference extraction candidates (P3)
Preserve/catalogue existing UI/storage/download/backup/M3 (~12 KiB, no runtime dependencies); CAD formatting, status glyphs and global CSS need review. CSV/TSV parse/export, dates, currency/rounding and safe IDs: evaluate contracts and tests. Popup positioning/scroll disclosure: configurable independent utility when justified. Quick View and local-first import/validation/recovery/backup: recipe first. Retailer discovery and return/refund rules local. Do not extract merely for catalogue size. Preserve labs.decathlon.v2, v1 migration, TSV/CSV/JSON, URLs and r12 behavior. Toolkit currently enforces one asset revision; adapt only when selected independent dependencies justify separately authorized change.

## Recovery
Revert affected release only, concurrency/lease check, preserve history and unrelated work, restore previous current link/component. Do not overwrite archives. No schema migration in foundation; code rollback does not undo data change. Separate repository state, deployment and actual served bytes. Stop affected release for unresolved mandatory gates, privacy/data risk, permissions, conflicts or unauthorized expansion; resolve routine errors. Report checkpoint and next owner/action.
