# Decathlon development and release guidance
Adopt the portable [workflow standard](../workflow/STANDARD.md), [GPT instructions](../workflow/GPT-INSTRUCTIONS.md), [prompts](../workflow/PROMPTS.md) and [release checklist](../workflow/RELEASE-CHECKLIST.md), within root AGENTS.md and actual user authority. [Case study](../workflow/DECATHLON-CASE.md) records r9 lessons.

## Project profile
Purpose: efficient purchase review, return preparation, packing and refund reconciliation; never automate retailer declarations or infer receipt/credit. Static local-first RWA, not PWA; native HTML/CSS/ES modules; no backend/build/dependencies. Public source only; private purchases and workspace stay on device. Preserve labs.decathlon.v2 and supported v1 migration, TSV/CSV and JSON backup compatibility unless separately authorized. Keep image discovery best-effort, no live catalogue fetch unless authorized.

Modules: index.html shell; model.js domain rules; status.js disjoint derived quantities; dashboard.js projections; decisions.js reusable decision controls; views.js composition; quick-view.js inspection; app.js controller; styles.css contextual layout; shared/ UI/storage; tests.js/tests.html synthetic tests. M3-guided semantics, 48px targets, keyboard/focus, light/dark, monochrome SVG; no repeated style overrides.

## Working protocol
User supplies evidence/concerns; EVAL read-only assessment and recommendation; design acceptance; SPEC bounded technical implementation design and validation (PLAN alias); explicit GO for implementation and publication. Fast path for authorized small corrections. Resolve recoverable errors without extra approval. Stop for unresolved hard blockers, especially data risk or critical regression. Report actual outcome, evidence, limitations and functional next prompt with optional context where supported.

## Release gates
Inspect immutable current head. Validate module graph, required DOM IDs, syntax, synthetic regressions, partial quantities/allocation locks, backup/migration, empty/populated startup and workflow navigation. Actual browser interaction and responsive/theme checks when required; disclose missing optional evidence. Preserve startup recovery and emergency export. Bump all app CSS/entry/import/test asset revision references consistently when runtime changes. Commit coherently, verify Pages status and live URLs. Preserve rollback baseline. Do not clear user storage to troubleshoot. No schema or private data changes for documentation-only release. Verify deployment and live acceptance separately.

## Adaptive development workflow v1.3
See ../workflow/STANDARD.md and ../workflow/GPT-INSTRUCTIONS.md for TRAJ, roadmap-aware panel, intervention and manual attachment/routing. ../workflow/LIBRARY-CHARTER.md and ../workflow/ROADMAP.md describe optional adoption and proposed separate reference extraction. P0 no runtime/shared refactor; preserve r12, schema and URLs. Record meaningful provenance and upstream proposals when authorized; no automatic upgrades.

## Durable tooling
See ../tools/README.md. Run `python tools/toolkit.py validate decathlon --root .` from Labs with pinned development dependencies and Chromium; use synthetic isolated workspaces. Candidate workflow validates actual browser interactions, responsive layouts and archive adoption. Preserve r12 runtime and existing tests as canonical. Never claim unavailable browser checks passed. No auto-deployment or data changes.
