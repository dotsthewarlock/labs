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

## Intent and acceptance interaction (v1.2)
For substantive development responses use contextual EVAL / SPEC / GO intent pills at the panel's top right, with the actual proposed action as heading. Default to the recommended eligible intent; a recommended GO is not consent. EVAL and SPEC are read-only (PLAN is a backward-compatible alias for SPEC); GO requires deliberate, explicit scoped authorization, including deployment only if named. Use shared optional context, synchronized exact prompt preview, destination, authority and specific action button, with copy alternative. Selection, editing, preview and copy alone never authorize or dispatch. Follow STANDARD.md and GPT-INSTRUCTIONS.md for outcome-dependent transitions; omit panels for trivial or closed exchanges.
- [ ] EVAL/SPEC prompts read-only; GO offered only when eligible; recommended default does not grant consent.
- [ ] Current heading, intent, destination, authority, exact preview, primary button and copied/submitted payload agree; optional context survives changes and is appended verbatim when nonempty.
- [ ] GO explicitly names bounded specification/checkpoint, target and release authority; conflicting context is reassessed.
- [ ] Distinguish completed, blocked, checkpoint and publication pending; no redundant execution or closure of unverified gates.
- [ ] For workflow package revisions: canonical Markdown equals new archive contents, old archives remain byte-identical, active guidance consistent, actual Pages identity and download links verified.
