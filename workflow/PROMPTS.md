# Reusable milestone prompts
Use natural language or the leading intent shorthand. Replace bracketed fields; attach evidence or link authoritative records. Do not copy private context into public records.

## Assessment
EVAL - Audit [concern/evidence] against [project objectives], actual implementation and applicable guidance. Distinguish observations, inference and uncertainty. Evaluate alternatives, recommend refinements and define scope/exclusions. Discussion only; do not modify or deploy.

## Design acceptance
Accept [specific proposed scope], with [adjustments]. This accepts design direction only. Prepare a separate implementation plan; no code or deployment.

## Planning
PLAN - Translate the accepted design [reference] into a lean, modular, bounded strategy. Identify baseline, affected modules/contracts, ordered steps, dependencies, tests, release/rollback and hard blockers. Do not repeat the design report or implement/deploy.

## Execution
GO - I authorize implementation [and deployment if explicitly intended] of [exact accepted plan/reference]. Continue autonomously through the bounded milestone. Correct recoverable failures, validate mandatory gates and stop only for unresolved hard blockers. Report verified outcomes, deviations, compatibility, release status and limitations.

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

## Next-action panel contract
Show destination, intent, specific milestone and authority. Optional Additional context textarea; build the exact full prompt from the base prompt plus nonempty context. Expose preview and functional Next (submit to current conversation or copy for another conversation), plus copy alternative when useful. Clear scope for execution authorization; no automatic consent or dispatch. If interface cannot support controls, give equivalent copyable prompt and destination. Do not require panel for simple/closed exchanges.

Example: RESUME EXISTING CONVERSATION | PLAN | read-only
Additional context: [editable optional]
Full prompt: PLAN - Convert the accepted proposal into bounded implementation and release criteria. Do not code or deploy. [additional context]
Next - Plan implementation (submit exact prompt on click).

## Approval-gate disposition examples (v1.1)
Use one selector, shared Additional context, one dynamic exact prompt preview and one primary button. Default to Send back or no selection. Append nonempty context to the chosen prompt.
Design gate:
- Accept: "Accept [specific design]. PLAN - Prepare a bounded implementation strategy with tests, rollback and hard blockers. Read-only; do not code or deploy." Button: Next - Accept and plan.
- Send back: "EVAL - Reassess [proposal] in light of additional context; revise recommendations, alternatives and scope. Read-only." Button: Next - Reassess proposal.
Implementation gate:
- Accept: "GO - I explicitly authorize implementation [and deployment only if intended] of [identified accepted plan, target and bounded scope]. Validate mandatory gates and stop only for unresolved hard blockers." Button: Next - Authorize implementation [and deployment if specified].
- Send back: "PLAN - Reconsider [plan] and revise its scope, steps, risks and validation. Do not code or deploy." Button: Next - Revise plan.
Audit gate:
- Accept: "DONE - Accept and close [verified scope]; record remaining unverified gates and next owner/action. No new implementation or deployment." Button: Next - Accept verified scope.
- Send back: "EVAL - Investigate [discrepancies] and reassess evidence. Read-only; do not modify or redeploy." Button: Next - Reassess release.
Selections, edits, previews and copies do not authorize execution. Explicit submission by user controls authority; never preselect execution consent. If current scope or authority is ambiguous, use a read-only branch or request the smallest necessary clarification. See STANDARD.md for governing convention.
