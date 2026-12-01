# Lean, modular, resilient, rapid AI-first development | v1.2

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
This standard is technology- and role-agnostic. Receiving project rules, architecture, privacy, security, permissions, testing and deployment policies govern. Reconcile conflicts before acting. No role, repository, branch, infrastructure or authority is imported. Use local M3/design/domain guidance only when relevant. Do not expose secrets or private material in public records.

## Primary intent and next-action convention (v1.2)
EVAL = evidence-led evaluation and conceptual design (what and why); SPEC = implementation specification (how, bounded technical design and validation); GO = authorized execution and verification. EVAL and SPEC are read-only; no code, repository modifications or deployment. PLAN is a backward-compatible alias for SPEC, not a separate primary selector. Natural language is valid. DISC, STAT, IMP, RULE, SEND, HOLD and DONE remain contextual supporting intents under existing authority. DEV is not an intent alias. Design acceptance is not execution authorization; implementation authority is not release authority.

| Current response / outcome | Eligible next intents | Recommended default |
| --- | --- | --- |
| EVAL: discovery or conceptual clarification needed | EVAL / SPEC | EVAL |
| EVAL: mature conceptual direction | EVAL / SPEC | SPEC |
| SPEC: conceptual issue | EVAL / SPEC; GO unavailable | EVAL |
| SPEC: technical refinement needed | EVAL / SPEC; GO unavailable | SPEC |
| SPEC: execution-ready | EVAL / SPEC / GO | GO |
| GO: completed milestone | EVAL / SPEC | EVAL |
| GO: recoverable checkpoint, existing authority intact | EVAL / SPEC / GO (resume) | GO when resumption is justified |
| GO: unresolved hard blocker | EVAL / SPEC; GO unavailable until eligible | EVAL or SPEC according to blocker |
| GO: publication pending | EVAL / STAT | STAT |
| Fully closed, no further action | None | None |

At substantive EVAL, SPEC and GO responses with a productive continuation, provide one compact functional panel. The top-left heading is the actual proposed action, not a literal "Next action"; top-right contextual pill selector; default to AI-recommended eligible intent with concise rationale. GO may be recommended/preselected only when eligible; that is a recommendation, never preselected consent. An unavailable action may be omitted or disabled with a clear reason. Do not offer repeated GO for completed work. DONE may close only verified scope, preserving outstanding gates.

One shared optional editable Additional context field persists across intent switches; append nonempty context to the exact current submission/copy payload. Heading, recommendation, authority, destination, preview and specific primary button label update together. Default to RESUME existing conversation; NEW only where justified. Submit the exact prompt on deliberate click to current conversation, or copy for manual routing elsewhere; offer copy alternative when useful. No automatic dispatch from selection/edit/preview/copy. GO prompt names exact specification/checkpoint, scope, target and implementation vs deployment authority; button explicitly authorizes the named action. If context changes materially conflict with approved scope, reassess before execution; do not silently expand authority. For unsupported controls give equivalent complete copyable prompts and destination. No mandatory panel for simple or fully closed exchanges. This is a communication convention, not runtime infrastructure.
