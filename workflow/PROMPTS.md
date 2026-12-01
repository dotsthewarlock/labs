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
STREAM: NEW or RESUME
INTENT:
BASELINE / CHECKPOINT:
AUTHORITY / SCOPE / EXCLUSIONS:
ASSIGNMENT / REQUIRED OUTCOME:
EVIDENCE / ACCEPTANCE GATES:
BLOCKERS / NEXT:
Receiver verifies identity, state, scope and authority before acting. Return actual outcome, evidence, unverified gates, closure (CLOSED/CHECKPOINT/BLOCKED), ownership and minimum user action. Use actual time only when relevant and known. No implied automatic dispatch.

## Contextual panel contract (v1.2)
For substantive development responses use contextual EVAL / SPEC / GO intent pills at the panel's top right, with the actual proposed action as heading. Default to the recommended eligible intent; a recommended GO is not consent. EVAL and SPEC are read-only (PLAN is a backward-compatible alias for SPEC); GO requires deliberate, explicit scoped authorization, including deployment only if named. Use shared optional context, synchronized exact prompt preview, destination, authority and specific action button, with copy alternative. Selection, editing, preview and copy alone never authorize or dispatch. Follow STANDARD.md and GPT-INSTRUCTIONS.md for outcome-dependent transitions; omit panels for trivial or closed exchanges.
PLAN remains an alias for SPEC. Use STANDARD.md transition rules; recommend only an eligible intent. A selected GO is not consent. Do not prepend generic "Next -" to specific action button labels. Provide exact base prompt plus optional context; context cannot silently grant or expand authority.

## Representative transition fixtures
The following are examples of prompt payloads, not independent authorization. Replace bracketed fields with actual references and scope. All read-only prompts explicitly prohibit writes/deployment.

| Current outcome | Selected intent / default | Specific heading / button | Example exact base prompt |
| --- | --- | --- | --- |
| Discovery incomplete | EVAL (recommended) | Clarify [design] / Reassess design | EVAL - Investigate [evidence/gaps], refine alternatives and scope. Read-only; do not modify or deploy. |
| Mature concept | SPEC (recommended) | Specify [milestone] / Specify implementation | SPEC - Accept [concept] for technical design only; define bounded modules, tests, release and recovery. Read-only; do not modify or deploy. |
| SPEC needs conceptual review | EVAL (recommended) | Reconsider [concept] / Reassess design | EVAL - Reconsider [conceptual constraint] using [evidence]. Read-only; do not modify or deploy. |
| SPEC needs technical revision | SPEC (recommended) | Refine [specification] / Refine specification | SPEC - Revise [identified specification] and validation. Read-only; do not modify or deploy. |
| SPEC execution-ready | GO (recommended, not consent) | Implement [milestone] / Authorize implementation | GO - I explicitly authorize implementation of [specification] in [target], within [scope]; no deployment. Validate mandatory gates and report evidence. |
| SPEC execution-ready, release requested | GO (recommended, not consent) | Implement and publish [release] / Authorize implementation and deployment | GO - I explicitly authorize implementation and deployment of [specification] to [target] within [scope]. Validate mandatory gates; verify publication; stop for unresolved hard blockers. |
| GO checkpoint, valid authority | GO (recommended when justified) | Resume [milestone] / Resume authorized work | GO - Resume [existing authorized checkpoint] within [unchanged scope and release authority]. Verify current state first; resolve recoverable errors; stop for hard blockers. |
| GO blocked | EVAL or SPEC | Investigate blocker / Reassess blocker | EVAL - Investigate [blocker] and report evidence and options. Read-only; do not modify or deploy. GO unavailable until eligible. |
| GO publication pending | STAT (recommended) | Verify publication / Check release status | STAT - Verify [release and run], distinguish queued/deployed/accepted. Read-only; do not modify or redeploy. |
| GO completed | EVAL (recommended) | Audit [release] / Verify delivered outcome | EVAL - Compare [actual release] with [specification], verify remaining gates and deviations. Read-only; do not modify or redeploy. |
| Verified scope eligible for closure | DONE (contextual) | Close [scope] / Close verified scope | DONE - Close [verified scope], record outstanding gates and next owner; no new implementation or deployment. |

For every fixture, switching intent changes heading, authority, destination, exact preview and action while preserving Additional context. A click submits the current prompt; copy, selection, editing and preview do not. The receiving conversation rechecks authority and scope. See STANDARD.md for eligible choices and default rules.
