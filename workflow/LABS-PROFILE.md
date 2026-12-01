# Labs site development and deployment (project-specific)
Repository: https://github.com/dotsthewarlock/labs
Site: https://dotsthewarlock.github.io/labs/
Authority: root AGENTS.md and actual user authorization; inspect current main head before work. Do not assume another project's rules.

Labs hosts small responsive static applications/experiments. RWA/RSA, not PWA. Native HTML/CSS/ES modules by default, no build pipeline additions, backend, service worker or dependencies without explicit justification/authorization. Public code and synthetic examples only; never commit private data, identifiers, raw emails or credentials.

## Root index
- index.html loads projects.tsv and renders/filter project entries. Maintain its existing manifest contract: title, path, description, status; tab-separated columns; unique relative folder paths ending slash; status ready/planned/draft/archived.
- Add or change projects through manifest, not hardcoded duplicate entries. The workflow resource link is a documentation resource, separate from application listings.
- Use accessible native controls, light/dark system styling, responsive layout, relative deployed paths and progressive failure states. Do not impose a new architecture.
- shared/m3.css, shared/ui.js, shared/storage.js contain shared primitives; inspect consumers before changes. Keep project-specific layout and domain logic in project folders.

## Rapid release
Inspect current head and affected files, follow proportional path. Test manifest parsing/paths and root index loading/filtering, navigation and responsive behavior; shared changes require affected consumer verification. Preserve existing project data/contracts. Stage one coherent candidate; use lease/concurrency check on main; version asset graph when changed. Confirm GitHub Pages run and verify actual URLs/contents where tooling permits. Preserve rollback commit; report unverified browser checks. Do not conflate queued, deployed and accepted.

## Workflow resources
Canonical portable docs: workflow/; downloadable versioned ZIP via workflow/index.html. Keep archive and source Markdown aligned when revising; create a new version rather than silently replacing the archival ZIP. Project-specific Decathlon guidance: decathlon/DEVELOPMENT.md.

## Approval interaction
For substantive development responses use contextual EVAL / SPEC / GO intent pills at the panel's top right, with the actual proposed action as heading. Default to the recommended eligible intent; a recommended GO is not consent. EVAL and SPEC are read-only (PLAN is a backward-compatible alias for SPEC); GO requires deliberate, explicit scoped authorization, including deployment only if named. Use shared optional context, synchronized exact prompt preview, destination, authority and specific action button, with copy alternative. Selection, editing, preview and copy alone never authorize or dispatch. Follow STANDARD.md and GPT-INSTRUCTIONS.md for outcome-dependent transitions; omit panels for trivial or closed exchanges. No new application runtime controls or infrastructure are required.
