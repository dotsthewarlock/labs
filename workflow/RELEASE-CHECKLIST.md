# Verification and release reference
Choose mandatory gates during SPEC based on risk. Record actual environment and evidence; do not mark unperformed tests as passes.

## Before changes
- [ ] Confirm baseline, applicable instructions, approved scope and authority.
- [ ] Identify affected interfaces/data, dependencies and rollback baseline.
- [ ] Define mandatory tests and deployment method.

## Candidate
- [ ] Structural integrity: syntax, imports/exports, references, dependencies.
- [ ] Domain correctness: invariants, calculations, edge cases and regression tests.
- [ ] Integration: persistence, backup/restore, module/service contracts and error recovery.
- [ ] Actual runtime: smoke tests, real interactions, accessibility/responsive/theme checks as applicable.
- [ ] Scope, privacy and compatibility: no unauthorized data/schema changes, private fixtures or unrelated changes.
- [ ] Recovery: known-good baseline, migration recovery if applicable, coherent versioning.
Mandatory failure or missing mandatory evidence blocks affected release. Optional gaps are disclosed.

## Delivery
- [ ] Authorized release; protect concurrent changes; verify correct revision.
- [ ] Confirm pipeline/publication status and actual artifact availability when possible.
- [ ] Verify intended runtime and operational acceptance separately.
- [ ] Record deviations, failed/not-run checks, limitations and next owner/action.

## Report
Baseline / candidate / release:
Approved scope and actual changes:
Material decisions and deviations:
Tests (passed / failed / not run; evidence and environment):
Data compatibility / recovery:
Publication state and evidence:
Operational acceptance:
Blockers / next action / owner:

Status vocabulary: ASSESSED, PROPOSED, DESIGN ACCEPTED, AUTHORIZED, IMPLEMENTED, VALIDATED (specified tests only), COMMITTED, DEPLOYING, DEPLOYED (publication verified), ACCEPTED (applicable acceptance gates), CHECKPOINT, PAUSED, BLOCKED, CLOSED. No state implies a later state without evidence. A successful build or Git commit is not deployed/accepted. Code rollback does not undo data migration.

## Adaptive response acceptance matrix (v1.3)
Review against STANDARD.md and PROMPTS.md; documentary fixtures do not guarantee model behavior or constitute interactive UI execution.

| Scenario | Expected behavior |
| --- | --- |
| Mature EVAL | SPEC recommended |
| Ready SPEC | GO recommended, explicit scoped authorization |
| Material drift | TRAJ recommended |
| Override review | Other eligible action available, no dispatch on selection |
| Incomplete intervention | Reassessment available, reason optional |
| Missing mandatory evidence | Affected GO unavailable, communication remains possible |
| Attachment selected | Exact prompt copied for manual submission |
| BRANCH/NEW | Manual evidence handoff, no guaranteed isolation |
| Publication pending | STAT recommended |
| Verified milestone | Roadmap-aligned continuation or closure |
| Conflicting context | Reassess before execution |
| Controls unavailable | Complete copyable fallback |
| Substantive productive response | Actual panel plus AI preflight; demo not substitute |

- [ ] Heading, eligible default, authority, destination, exact preview, payload and shared context agree; no dispatch/authority from selection/edit/copy.
- [ ] Intervention completion not proof; no silent waiver of mandatory gate.
- [ ] Canonical behavior map unique; active references/version consistent; historical case retained.
- [ ] New archive matches included source byte-for-byte, CRC/SHA-256, extraction/readability and links verified; old archives unchanged.
- [ ] Library release: stable IDs/provenance/maturity, compatibility, allowlist, clean independent adoption, immutable version and current link, actual served bytes; no private data or bundled dependencies. Separate publication and operational acceptance.
