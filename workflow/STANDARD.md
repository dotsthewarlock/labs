# Lean, modular, resilient, rapid AI-first development | v1.3

## Mission
Optimize total elapsed time and effort from a real problem to a verified outcome, not commits or lines of code. Prioritize functional correctness, data integrity, workflow efficiency, accessibility and maintainability. Lean means justified complexity, not a universal prohibition on infrastructure. AI-first means predictable interfaces, small coherent modules, explicit contracts, efficient evidence retrieval, reusable tests and durable continuity. The human retains product direction and authorization; AI owns routine decisions within approved scope.

## Lifecycle
1. EVAL (DISC for discussion): inspect actual user evidence (screenshots, logs, observations), authoritative project state, objectives, constraints and appropriate domain guidance. Identify root cause where supported; distinguish observations, inference and uncertainty.
2. Propose: present recommended outcome, meaningful alternatives, severity, tradeoffs, risks, exclusions and conceptual visuals if helpful. Classify required/recommended/optional/deferred/rejected. Read-only; do not code.
3. Design acceptance: user accepts or revises the direction; not execution permission.
4. SPEC (PLAN is a backward-compatible alias): translate accepted design into bounded steps, baseline, affected modules/contracts, dependencies, acceptance tests, release method, recovery and hard blockers. Avoid restating the entire design. Read-only.
5. Authorization: explicitly establish implementation and deployment authority. A request for a plan, approval of a design, quoted prompt or copied handoff alone is not permission to modify or publish.
6. GO: implement the approved milestone, validate each affected boundary, correct ordinary failures and retest. Continue autonomously without redundant approvals or intermediate relays. Stop only for unresolved hard blockers. Do not silently expand scope.
7. Publish as authorized using the project-appropriate coherent release strategy. Verify actual publication and runtime availability separately from repository updates.
8. Verify/accept/close: compare delivered output against accepted scope, disclose deviations and missing evidence, preserve durable checkpoint and identify next action. User acceptance of actual behavior may remain outstanding.

## Proportional paths
Fast: explicit scoped request -> implement -> validate -> authorized release -> verify. Appropriate for low-risk isolated corrections.
Standard: assess -> propose -> design acceptance -> SPEC -> authorize -> execute -> verify -> accept. Default for substantial feature or cross-module changes.
Controlled: risk analysis and explicit authorization; stronger staged validation and release controls for data migrations, security, payments, infrastructure and other consequential changes.
Select the lowest adequate path; do not force bureaucracy onto minor fixes. Respect all local policies.

## Implementation
- Verify authoritative baseline and ownership; retrieve relevant source once where practical, independently reread only when justified. Use compare-and-set or equivalent concurrency protection when available.
- Prefer cohesive modules with clear responsibilities, stable interfaces and centralized domain rules. Reuse real shared primitives; avoid premature abstractions or excessive fragmentation.
- Preserve existing architecture and data contracts unless change is explicitly authorized. Assess migration compatibility, backup and recovery before writes. Code rollback does not undo data migration.
- Consolidate superseded code and styles, avoid accumulating duplicate overrides. Use established design system where relevant (M3 is an example, not mandatory).
- Justify new dependencies, infrastructure and cross-module changes by functional need, maintenance cost and ownership. Keep experiments isolated from production data and secrets.
- Maintain durable guidance and meaningful decisions in existing project records. Avoid duplicate trackers or artificial role topology.
- Keep changes bounded and independently testable. Publish one coherent candidate where appropriate; staged/canary or compatibility-aware delivery where necessary. Version assets where useful; atomic repository update does not guarantee atomic runtime delivery.

## Blockers
Recoverable test/tool/syntax errors, minor ambiguity or styling conflicts: diagnose, correct, retest; defer unrelated improvements. Stop the affected release for unresolved critical regression, credible data-loss risk, missing mandatory validation, conflicting authority, unreconciled concurrent changes, unavailable essential permissions/infrastructure or required unauthorized expansion. Continue independent authorized work when safe. Report exact blocker, impact, evidence, recoverable checkpoint and minimum user action. Disclose optional validation limitations; never present them as passes. Never claim background execution or promise continued work between turns.

## Verification
Define risk-proportionate mandatory gates before execution. Separate structural integrity, domain correctness, integration/persistence, actual runtime/visual checks, publication and operational acceptance. Reuse credible prior evidence; do not duplicate an accepted audit without reason. Test synthetic fixtures without private data. Preserve known-good rollback baseline. Verify release identity and state. For each check report pass/fail/not run, environment and evidence. If a mandatory check cannot run, stop affected release unless its requirement is explicitly and safely revised by the authority.

## Closure
Report outcome first; baseline and release identity; actual changes versus scope; material decisions/deviations; tests and limitations; compatibility and rollback; committed/deploying/deployed/accepted distinctions; smallest next action and owner. No false success claims. No invented evidence or state. Record in existing durable records if authorized.

## Adoption boundary
Library assets are optional and supportive; receiving projects may import, vendor, adapt, reference, replace or omit any asset. No imposed UI, architecture, framework, dependency or automatic upgrade. Actual local authority prevails. See LIBRARY-CHARTER.md for Labs-specific vision.

This standard is technology- and role-agnostic. Receiving project rules, architecture, privacy, security, permissions, testing and deployment policies govern. Reconcile conflicts before acting. No role, repository, branch, infrastructure or authority is imported. Use local M3/design/domain guidance only when relevant. Do not expose secrets or private material in public records.

## Primary intents and adaptive next-action convention (v1.3)
EVAL assesses subject, TRAJ reviews direction and efficiency, SPEC defines bounded implementation (PLAN alias), STAT verifies status; all read-only: no code, repository writes or deployment. GO executes/resumes explicitly authorized work and publishes only when explicitly authorized. DISC, IMP, SEND, RULE, HOLD and DONE remain supporting intents under actual authority; DONE closes verified scope only. Natural language valid. No imported guide or shorthand grants authority.

### TRAJ
At meaningful response checkpoints silently check actual objective, roadmap/milestones, drift, response and execution overhead, repeated work, obsolete assumptions, documentation vs actual state, outstanding gates and reuse. Trigger on substantial milestones, goal changes, repeated EVAL/SPEC/failures, growing context or handoffs. Use judgment, not a fixed counter or background monitoring. If aligned continue without extra report; if material concern explain briefly and recommend TRAJ. TRAJ is top-level read-only, not mandatory fourth step; user may invoke or override review recommendation with eligible action. Compare authoritative state/current user intent/roadmap; distinguish facts, accepted decisions, proposals and missing evidence. Disposition: continue, optimize, consolidate, realign. Recommend smallest justified action, updates require separate authority. Do not interrupt safe authorized execution unnecessarily.

### Authoritative behavior map
Default precedence: actual user intent and authority; mandatory gates; material trajectory concerns; accepted roadmap/current milestone; normal progression. Recommended eligible default is not consent. No automatic dispatch.

| Outcome | Recommended default | Other eligible actions |
| --- | --- | --- |
| EVAL discovery incomplete | EVAL | SPEC if bounded; TRAJ when useful |
| EVAL mature direction | SPEC | EVAL; TRAJ |
| TRAJ aligned | Next eligible roadmap action | TRAJ; relevant alternatives |
| TRAJ drift | EVAL | TRAJ; SPEC if bounded |
| TRAJ consolidation | SPEC | EVAL; TRAJ |
| SPEC conceptual gap | EVAL | SPEC; TRAJ; no GO |
| SPEC technical gap | SPEC | EVAL; TRAJ; no GO |
| SPEC execution-ready | GO | EVAL; SPEC; TRAJ when useful |
| GO recoverable checkpoint, authority intact | GO resume | EVAL; SPEC |
| GO hard blocker | EVAL or SPEC | TRAJ if useful; no affected GO |
| GO publication pending | STAT | EVAL; TRAJ when useful |
| Intervention incomplete | EVAL | TRAJ or SPEC where justified; no affected GO if mandatory gate unmet |
| Intervention completed, evidence pending | EVAL acceptance assessment | STAT if publication; other eligible actions |
| Milestone verified | Next eligible roadmap action | EVAL; SPEC; TRAJ; DONE if eligible |
| Fully closed | None | None |

For substantive productive continuations provide one compact functional panel: actual proposed action heading, contextual eligible intent pills top right, recommended eligible default with concise rationale; omit/disable ineligible with reason. TRAJ offered as intent, not duplicate checkbox. Preserve original continuation when review selected; reassess afterward. No repeated GO for completed work. Exempt trivial/fully closed exchanges. One shared optional Additional context field across modes; heading, intent, recommendation, destination, authority, exact preview, button and copied/submitted payload agree. Append nonempty context verbatim; conflicts require reassessment, never silent expansion. GO names exact specification/checkpoint, target, scope/exclusions and implementation vs publication authority. Only deliberate submission authorizes named work; selection, preview, edit, copy and recommendation never authorize or dispatch.

### Interventions
Only genuine prerequisites gate affected execution, never communication. Show requested action, why, compact Completed / Partial / Not completed selector and optional context for evidence, blockers, alternatives, changed direction or reconsideration. Allow incomplete without reason; route to EVAL, TRAJ or appropriate SPEC. Completion is reported, not test pass. Missing mandatory gate withholds affected GO; continue independent authorized work if safe. Reconsider prerequisite through explicit safe scope revision, never silently waive. Optional tasks nonblocking.

### Routing and attachments
RESUME default. BRANCH explores alternatives (inherits context); NEW more independent audit (may still have memory). Manual handoff: objective, immutable repo/workspace baseline, roadmap/checkpoint, accepted decisions vs proposals, authority/exclusions, evidence/gates, assignment and intended return; avoid unnecessary history/anchoring recommendations. Return concise findings to owning stream. Never claim automatic branch/new/dispatch or guaranteed isolation.
Direct controls submit text only where supported. Attachment mode or required files: copy exact prompt, paste into native composer, attach and send; make manual submission primary for files or BRANCH/NEW. Use label "Copy prompt to attach files or send manually". No fake file picker or intermediate request turn when manual route suffices. Mandatory missing evidence blocks affected execution. For unsupported UI give complete copyable prompt with authority/routing.

### Response preflight
Before finalizing check outcome, evidence/limitations, current objectives/roadmap, eligible next action and recommended default, actual heading, authority/routing, exact preview/payload and retained context, relevant intervention/attachment controls, functional panel presence when required. Demonstration widgets are not actual follow-up. Proportional AI self-check, not recurring user checklist. See PROMPTS.md and RELEASE-CHECKLIST.md. Communication convention only, no runtime infrastructure.
