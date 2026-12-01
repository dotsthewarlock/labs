# Workflow rationale and improvement roadmap
The methodology combines the observed Decathlon development cycle with the user-supplied Master Architect Response & Handshake Standard (communication and coordination only). The original source is not required to operate this adapted package. Core ideas adopted: intent awareness, outcome-first evidence, scoped autonomy, explicit approval boundaries, durable records, proportional review, optional NEW/RESUME handoffs, closure/ownership and interactive next actions. Formal multi-role topology, timestamps, dispatch trackers and extra infrastructure are optional, not defaults.

## Why it works
Evidence plus source inspection reduces speculative designs. Design acceptance separates desired outcome from engineering details. Planning establishes risk, scope, tests and authority. Autonomous bounded execution removes approval interruptions while mandatory gates protect safety. Coherent publication and verified acceptance reduce rework. Small modules and stable contracts reduce AI context and retrieval cost. Technology, roles, data and release constraints remain project-specific.

## Priorities
P0: reusable verification harnesses; explicit acceptance gates; canonical component definitions; efficient immutable-baseline retrieval; precise release states and recovery.
P1: lightweight adoption profile; contextual next-action prompts; durable checkpoints and handoffs only when justified.
P2: independent review and staged release when risk warrants.
Do not add production dependencies merely for coordination. Separate development-only testing tools from runtime architecture.

## Evaluate across test projects
Measure total milestone time including rework, unnecessary approval interruptions, repeat retrieval, regressions, scope expansion, duplicate implementations, escaped defects, satisfied acceptance criteria, recovery effort and context needed to resume. No quantitative multi-project baseline exists yet. Avoid rewarding commits, lines of code, tool calls or apparent activity. Refine based on observed results rather than enforcing procedure.

## Portability
Use STANDARD.md for universal rules; PROJECT-PROFILE.md for actual receiving constraints; GPT-INSTRUCTIONS.md for compact behavior; PROMPTS.md and RELEASE-CHECKLIST.md for practical execution. LABS-PROFILE.md and DECATHLON-CASE.md are labeled project-specific examples. A receiving project may be static, API, data-processing, automation, AI, internal dashboard or production service: choose relevant domain guidance and release/validation path rather than copying Labs topology.

## v1.1 refinement
Decision-aware next-action panels avoid nudging the user into acceptance. One disposition selector (Accept / Send back), shared optional context, exact preview and functional dynamic button reduce prompting while retaining explicit authority. Stage-specific accept/send-back intents protect design, execution and closure boundaries. Default to reassessment or no selection; never preselect consequential consent. Evaluate whether this reduces clarification/rework without creating mandatory UI ceremony.
