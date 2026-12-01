# Lean, modular, resilient, rapid AI-first development | v1.1

## Mission
Optimize total elapsed time and effort from a real problem to a verified outcome, not commits or lines of code. Prioritize functional correctness, data integrity, workflow efficiency, accessibility and maintainability. Lean means justified complexity, not a universal prohibition on infrastructure. AI-first means predictable interfaces, small coherent modules, explicit contracts, efficient evidence retrieval, reusable tests and durable continuity. The human retains product direction and authorization; AI owns routine decisions within approved scope.

## Lifecycle
1. DISC/EVAL: inspect actual user evidence (screenshots, logs, observations), authoritative project state, objectives, constraints and appropriate domain guidance. Identify root cause where supported; distinguish observations, inference and uncertainty.
2. Propose: present recommended outcome, meaningful alternatives, severity, tradeoffs, risks, exclusions and conceptual visuals if helpful. Classify required/recommended/optional/deferred/rejected. Read-only; do not code.
3. Design acceptance: user accepts or revises the direction; not execution permission.
4. PLAN: translate accepted design into bounded steps, baseline, affected modules/contracts, dependencies, acceptance tests, release method, recovery and hard blockers. Avoid restating the entire design. Read-only.
5. Authorization: explicitly establish implementation and deployment authority. A request for a plan, approval of a design, quoted prompt or copied handoff alone is not permission to modify or publish.
6. GO: implement the approved milestone, validate each affected boundary, correct ordinary failures and retest. Continue autonomously without redundant approvals or intermediate relays. Stop only for unresolved hard blockers. Do not silently expand scope.
7. Publish as authorized using the project-appropriate coherent release strategy. Verify actual publication and runtime availability separately from repository updates.
8. Verify/accept/close: compare delivered output against accepted scope, disclose deviations and missing evidence, preserve durable checkpoint and identify next action. User acceptance of actual behavior may remain outstanding.

## Proportional paths
Fast: explicit scoped request -> implement -> validate -> authorized release -> verify. Appropriate for low-risk isolated corrections.
Standard: assess -> propose -> design acceptance -> plan -> authorize -> execute -> verify -> accept. Default for substantial feature or cross-module changes.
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

## Decision-aware next-action convention
At a substantive approval or acceptance gate, provide one compact disposition selector: Accept / Send back for reassessment or reconsideration. Neither selection nor editing context is authorization. Default to Send back or no selection; never preselect consequential execution or deployment consent. The selected disposition must dynamically update the intent, destination, exact prompt, preview, authority statement and primary Next button label. Share one optional editable Additional context field across both choices; append its content to the actual submitted or copied prompt. Context changes must not silently grant or broaden authority.
- Improvement report: Accept -> design acceptance and read-only PLAN; Send back -> read-only EVAL of the proposal.
- Implementation plan: Accept -> explicitly scoped authorization to implement and, only if specified, deploy the identified plan; Send back -> read-only PLAN revision. The execution branch must clearly name scope, target and whether release is authorized; no implicit deployment.
- Deployment/acceptance audit: Accept -> DONE/closure of verified scope only, preserving any outstanding gates; Send back -> EVAL discrepancies, read-only unless separately authorized.
Use one functional primary button: submit the exact visible prompt in the current conversation, or copy it for manual routing if another conversation is needed. Provide preview and copy alternative when useful. Do not dispatch on selection, text edit, preview or copy; the execution button itself must be an explicit user authorization action. If controls are unavailable, present both complete copyable prompts with the same boundaries. Omit when no meaningful next action exists. Natural language remains equally valid.
