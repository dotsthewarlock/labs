# Reusable milestone prompts
Use natural language or the leading intent shorthand. Replace bracketed fields; attach evidence or link authoritative records. Do not copy private context into public records.

## Assessment
EVAL - Audit [concern/evidence] against [project objectives], actual implementation and applicable guidance. Distinguish observations, inference and uncertainty. Evaluate alternatives, recommend refinements and define scope/exclusions. Discussion only; do not modify or deploy.

## Design acceptance
Accept [specific proposed scope], with [adjustments]. This accepts design direction only. Prepare a separate SPEC; no code or deployment.

## Implementation specification
SPEC - Translate the accepted design [reference] into a lean, modular, bounded strategy. Identify baseline, affected modules/contracts, ordered steps, dependencies, tests, release/rollback and hard blockers. Do not repeat the design report or implement/deploy.

## Execution
GO - I authorize implementation [and deployment if explicitly intended] of [exact accepted specification/reference]. Continue autonomously through the bounded milestone. Correct recoverable failures, validate mandatory gates and stop only for unresolved hard blockers. Report verified outcomes, deviations, compatibility, release status and limitations.

## Verification
EVAL - Audit [actual release] versus [accepted specification]. Verify authoritative deployment state and available runtime evidence. Separate passed, failed and not-run checks. Identify regressions, deviations and remaining acceptance. Read-only.

## Fast correction
IMP - I authorize [specific small fix] within existing architecture and data contracts [and release if intended]. Validate affected boundary; report changes and actual status. Stop only for unresolved hard blockers.

## Handoff (only when useful)
PROJECT / authoritative workspace:
SENDER / RECIPIENT:
STREAM: NEW, BRANCH or RESUME
INTENT:
BASELINE / CHECKPOINT:
AUTHORITY / SCOPE / EXCLUSIONS:
ASSIGNMENT / REQUIRED OUTCOME:
EVIDENCE / ACCEPTANCE GATES:
BLOCKERS / NEXT:
Receiver verifies identity, state, scope and authority before acting. Return actual outcome, evidence, unverified gates, closure (CLOSED/CHECKPOINT/BLOCKED), ownership and minimum user action. Use actual time only when relevant and known. No implied automatic dispatch.

## Adaptive prompt examples (v1.3)
STANDARD.md owns transition map. Templates are not consent; fill actual references.
- TRAJ - Audit [objective, roadmap, baseline] for progress, drift, overhead, outdated docs and reuse. Distinguish decisions/proposals/evidence; recommend continue/optimize/consolidate/realign. Read-only; no code or deploy.
- STAT - Verify [commit/run/URL], distinguish committed/deploying/deployed/accepted, report missing evidence. Read-only; no redeploy.
- EVAL - Requested intervention [action]; outcome [completed/partial/not completed]; optional reason/results/alternative. Assess recovery or acceptance; no silent waiver or assumed pass. Read-only.
- Attachment: append "Review attached files as supporting evidence; identify missing required evidence." Copy exact prompt, paste, attach and send manually. Missing mandatory evidence withholds affected direct GO.
- BRANCH/NEW: manually copy concise objective, verified baseline, accepted decisions vs proposals, roadmap, constraints, gates, assignment and return destination. Branch inherits history; new may retain memory. Avoid unnecessary anchoring.
- Adoption: EVAL [capability] against catalogue/version and project need; recommend import/vendor/adapt/reference/omit, assess compatibility. Read-only.
- Contribution: SEND minimal public source/patch, commit/path, purpose, API, dependencies, assumptions, evidence/tests, limitations, provenance/licensing; exclude private data. No dispatch implied.
- Architect: EVAL contribution against existing assets; refine/consolidate/retain variant/recipe/defer/decline. SPEC bounded reconciliation, tests, catalogue/changelog, rollback. GO explicitly authorized named library scope/publication only if named.
- Ready SPEC: GO - I explicitly authorize implementation [and publication if named] of [exact SPEC] in [target] within [scope/exclusions]. Validate mandatory gates; stop for hard blockers.
- Checkpoint: GO - Resume [checkpoint] within unchanged explicit authority. Verify baseline first.
- Verified milestone: choose actual next roadmap action, no repeated GO. DONE only verified scope.
See RELEASE-CHECKLIST.md for scenario matrix. Switch intent updates exact heading/authority/destination/preview/action while shared context persists. Selection/edit/preview/copy never authorize or dispatch.
