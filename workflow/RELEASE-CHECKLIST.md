# Verification and release reference
Choose mandatory gates during planning based on risk. Record actual environment and evidence; do not mark unperformed tests as passes.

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

## Approval and acceptance interaction (v1.1)
At design, plan and release-audit gates offer Accept / Send back for reassessment. Accept design is read-only planning; accept plan is explicit scoped execution authorization (release only if named); accept audit closes verified scope only. Send back is read-only EVAL or PLAN revision. Confirm prompt preview, intent, destination, authority and primary button match disposition; shared Additional context reaches the actual prompt. Do not preselect execution consent, dispatch on edit or imply acceptance of unverified gates.
