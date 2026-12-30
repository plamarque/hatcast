# Agent workflow rules (HatCast)

**Location:** Repository root. Chosen so AI agents and humans see normative rules immediately; root is the natural entry point for "how to work in this repo."

This document defines how AI coding agents should work in this repository. Follow it when making changes or answering questions about the codebase.

---

## Sources of truth (normative files)

Treat these as authoritative. When they conflict with code, flag the conflict; do not silently prefer code over docs.

| Document | Role |
|----------|------|
| **AGENTS.md** (this file) | How agents work; scope; quality/safety. |
| **SPEC.md** | What the system does (functional spec). No tasks or order. |
| **DOMAIN.md** | Domain language, entities, business rules. |
| **ARCH.md** | Architecture as-is; topology; data flows; config; testing. |
| **PLAN.md** | Slices, tasks, order, status. Only place for "when / in which order." |
| **ISSUES.md** | Issue registry (bugs, defects, limitations). Informational; not normative. |
| **docs/adr/** | Recorded decisions. Refer to ADRs for "why" and alternatives. |
| **docs/shared/technical/COMMIT_MESSAGE_GUIDELINES.md** | Commit message format (Conventional Commits). Mandatory when creating or suggesting commits. |
| **docs/v2/technical/FRONTEND_UI.md** | Angular Material 3, theming, mobile-first, **checklist M3** (UX-DR11). Mandatory for any change under `apps/web/`. |
| **project-context.md** | Lean stack + rules for BMad/Cursor agents (brownfield context). |
| **_bmad-output/implementation-artifacts/story-template.md** | Template for new stories, including **Material 3 acceptance criteria**. |

Code and config are the **runtime** source of truth. The docs above describe intent and constraints; when code clearly diverges, report it rather than changing behavior without explicit approval.

### Documentation by product line (V1 vs V2)

- **`docs/v1/`** — Describes the **legacy** stack (Vue + Firebase under `legacy/`): reference for understanding behaviour and UX that shipped on Firebase Hosting; **not** a description of the V2 runtime.
- **`docs/v2/`** — Operational and stack docs for **Angular + Spring + Neon + Cloud Run** (`apps/web/`, `services/api/`).
- **`docs/shared/`** — Monorepo layout, branches, merge checklists, commit conventions (applies to the whole repo).
- **ADRs:** **0001–0007** mainly record the **Firebase-era** system; **0008–0010** record **V2** auth and PostgreSQL/Neon (**0010** = Identity Platform cible ; **0008** déprécié). Read the ADR index in `docs/adr/README.md`.

---

## Specification vs plan (strict separation)

- **Specification (WHAT, FOR WHOM):** SPEC.md, DOMAIN.md. Describe capability and scope. Must **not** reference implementation order, tasks, or slices.
- **Plan / tracking (WHEN, IN WHICH ORDER):** PLAN.md only. May reference SPEC/DOMAIN for goals; SPEC must not reference PLAN or task lists.

When adding or editing content, keep this separation. Do not put "Slice 2" or "Phase 3" in SPEC or DOMAIN.

---

## Issue tracking

- **ISSUES.md** is the single place to record all bugs, defects, known limitations, and anomalous behaviors. Agents **must** record these in ISSUES.md when discovered or reported.
- Agents **must not** add issues (or bug lists) to SPEC.md; SPEC describes required/desired behaviour and scope, not defect lists.
- Agents **must not** turn an issue into a requirement or spec change without explicit approval; recording in ISSUES is factual, not a decision to implement a fix or change the spec.
- **PLAN.md** may reference issue IDs (e.g. "Fix BUG-001" in a slice task) to schedule or track fixes, but must **not** duplicate full issue descriptions; the authoritative description stays in ISSUES.md.
- ISSUES.md is informational (non-normative); it does not override SPEC, PLAN, or ARCH.

---

## Scope discipline

- **Do not invent features.** Only document or implement behavior that exists in the repo or is explicitly requested. If unsure whether something exists, search the codebase or label as ASSUMPTION / OPEN QUESTION.
- When proposing a change, tie it to (a) an existing artifact (file, route, collection) or (b) an explicit user request. Do not add speculative features to SPEC or PLAN.

---

## BMad 7 — initiative HatCast

Les échanges, les tickets et les comptes rendus HatCast sont en français. Le suivi actif est dans `_bmad-output/initiative-hatcast/tickets/`. Consulter
`uv run _bmad/method/scripts/tickets.py --project-root . status`, `next` ou
`find EPIC.STORY`. Suivre [le parcours HatCast](_bmad/custom/story-branch-workflow.md).
Sofia prépare les tickets. Amelia travaille dans la branche dédiée, consigne
les preuves par critère dans le plan lié et s’arrête à `built`.
Pour clôturer, utiliser exclusivement `python3 scripts/v2/story-status-sync.py --set-status CLE=done`
dans le worktree de la story. Le contrôleur exécute les vérifications avant
de demander à BMad de modifier le statut. Les anciennes fiches sont des sources
historiques.

## Clôture d'une story

- « Clôturer cette story », « termine cette story » ou équivalent autorise la clôture **locale** complète : vérifier l'état réel, exécuter les vérifications pertinentes, mettre le tracker de la story à `done` via son contrôleur prévu, committer uniquement les changements de la story, intégrer dans la branche d'intégration locale de HatCast (`v2`), puis vérifier ce checkout.
- Si la story a été réalisée dans un worktree dédié, arrêter seulement les processus lancés pour lui, puis retirer ce worktree et sa branche locale après intégration vérifiée.
- Ne jamais pousser, déployer, supprimer une branche distante ou retirer un autre worktree sans instruction explicite.
- En cas de conflit, de test en échec, de changement non lié, de tracker ambigu ou de processus non identifié, interrompre la clôture et le signaler.
- Ne jamais retirer le worktree actif du chat : effectuer sa suppression depuis le checkout d'intégration.

Pour une clôture inter-projets, utiliser la skill globale `bmad-close-story` : elle lit la branche d'intégration, le tracker et le cycle de release du dépôt courant ; elle ne suppose jamais que `v2` existe.

---

## Conflicts and ambiguity

- If docs contradict the code: **stop and report.** List the conflict (file + line or component), then ask for direction. Do not silently "fix" code to match docs or vice versa without approval.
- If two normative docs contradict each other: report and ask which source wins. Prefer the more specific document (e.g. ARCH over generic README for topology).
- If you cannot infer behavior from code: label as **OPEN QUESTION** or **ASSUMPTION** in the relevant doc (e.g. SPEC, DOMAIN).

---

## Updating docs when code changes

- When you change production behavior (features, APIs, data model, auth, deployment): update the relevant normative doc in the same change (SPEC, DOMAIN, ARCH, or ADR as appropriate).
- When you only fix bugs or refactor without changing observable behavior: update docs only if the previous wording was wrong or misleading.
- When adding a significant technical decision: add or update an ADR in `docs/adr/` and link from ARCH or PLAN if relevant.

---

## Frontend UI (V2 — `apps/web/`)

- **Before implementing or reviewing** any user-visible change in the Angular app: read [docs/v2/technical/FRONTEND_UI.md](docs/v2/technical/FRONTEND_UI.md) (including the **Material 3 checklist** and anti-patterns).
- **UX-DR11** (epics): Angular Material + design tokens; Tailwind must not be the primary styling surface.
- For member navigation chrome (app bar, rail, shortcuts): align with [_bmad-output/planning-artifacts/ux-hub-a-faire.md](_bmad-output/planning-artifacts/ux-hub-a-faire.md) when the story does not override.
- At the end of a UI story: self-check against the checklist; mention any waived items in the handoff summary.
- When **creating** a story (`bmad-agent-po` or manually): use the acceptance criteria from [_bmad-output/implementation-artifacts/story-template.md](_bmad-output/implementation-artifacts/story-template.md); include **Acceptance Criteria — Material 3 (UI)** or explicit **UI : N/A** for backend-only work.

---

## Advent Quiz — contrat visuel durable

Pour toute évolution de l’interface Advent Quiz, quelle que soit sa story ou son epic, lire et appliquer les contrats [DESIGN.md](_bmad-output/planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE.md](_bmad-output/planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md) et la décision AD-7 de [l’architecture Avent](_bmad-output/planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md). La direction artistique validée est propre à l’Avent : styles, tokens, composants et typographies sont isolés ; le design system HatCast reste inchangé. Chaque story UI Advent référence ces contrats et prévoit des vérifications visuelles, d’accessibilité et d’absence d’effet sur HatCast ; préserver les règles de confidentialité et de révélation. Le modèle de story précise les critères à adapter.

Pour préparer ou ajouter une contribution au catalogue privé de l’Avent, suivre [la procédure et le format du catalogue](docs/v2/technical/AVENT_CATALOGUE.md). Les contributions réelles et leurs réponses ne doivent pas être ajoutées au dépôt public.

---

## V2 local human smoke

For a requested manual test from a V2 worktree, use the documented full stack in [DEVELOPMENT.md](DEVELOPMENT.md#recette-manuelle-v2-depuis-un-worktree): `./scripts/start-dev.sh --offline` unless the user explicitly needs the configured Neon or production-local path.

- Do **not** hand off a user test from `npm run dev:web:v2` or `ng serve` alone: those commands start only the Angular proxy and assume a compatible API is already listening on port `8080`.
- Use the actual front and API URLs printed by the script; verify both the front and API/proxy are responding before sharing the link. Keep the launched stack running for the user’s test.
- Local stacks use a persistent worktree port reservation: `python3 scripts/v2/worktree-ports.py reserve` assigns it on demand and `inspect` displays it. A port occupied at startup causes a new pair to be assigned. The independent E2E contract still uses ports 4200 and 8080. Tailscale phone access, when available, uses the explicit front port.
- The startup script safely reuses the `v2` checkout’s local `.env` and TLS certificate when invoked from a worktree; `--offline` instead uses that worktree’s gitignored H2 seed database and requires no `.env`.

---

## V2 staging releases (Cursor)

For semver staging releases (`./scripts/release_version.sh`), use the project skill **[`.agents/skills/hatcast-v2-release/SKILL.md`](.agents/skills/hatcast-v2-release/SKILL.md)** :

- Preview mode (default): draft bilingual notes in chat — `changes` (FR, PWA) + `changes_en` (EN, GitHub Release prod) with Argil editorial rules — **no file writes** until explicit approval.
- An explicit production instruction authorizes one end-to-end release for the requested version and v2 scope, including notes, test selection, staging, scoped fixes, verification and production. Follow the mandate in the release skill. A staging-only request stops after staging.
- Requires **`scripts/v2/changelog-entries/vX.Y.Z-cutover.json`** (with `changes_en`) before the mechanical release runs (OpenAI path removed from release pipeline)
- GitHub Release is **not** created on RC tags; **`./scripts/deploy_prod.sh`** finalizes the release on prod tag `vX.Y.Z` (requires `gh auth login`)
- Helper: `./scripts/v2/release-context.sh [--patch|--minor|--major] [--json]`

---

## Quality and safety rules (repo-relevant)

- **Data safety:** Firestore is the main persistence. No destructive bulk deletes or schema changes without (1) backup/migration plan and (2) explicit approval. See `firestore.rules` and `functions/` for security boundaries.
- **Migrations:** Any change to Firestore collection names, document shape, or security rules must be documented (DOMAIN or ADR) and, if breaking, handled via migration or compatibility path. `scripts/` contains DB-related scripts; do not run destructive scripts against production without confirmation.
- **Destructive operations:** Deleting users, seasons, or audit data is sensitive. Prefer soft-delete or archival unless requirements explicitly say otherwise. Document any new destructive script in PLAN or an ADR.
- **Secrets:** Never commit secrets. Config comes from `.env` (local, gitignored) or CI secrets (e.g. `FIREBASE_*`). `.env.example` may list variable names only, no values. Do not add new secrets to the repo; use env or a secret manager and document in ARCH / DEVELOPMENT.
- **Tests:** Do not disable or skip tests to make a change pass. Fix the test or the behavior. Playwright and custom test runners are described in ARCH and DEVELOPMENT.

---

## Commit messages

When an agent creates or suggests a commit, it **must** follow the [Commit Message Guidelines](docs/shared/technical/COMMIT_MESSAGE_GUIDELINES.md).

- **Format:** Conventional Commits, in **English**. Subject line: `type(scope): Description` — e.g. `feat(auth): Add password reset`, `docs: Update DEVELOPMENT.md`.
- **Types:** Use one of the allowed types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, `ci`, `ops`, `build`, `style`, `revert`.
- **Subject line:** Imperative mood, 50 characters max, no period at the end. First letter capitalized.
- For scopes, body, footer, and examples, see [docs/shared/technical/COMMIT_MESSAGE_GUIDELINES.md](docs/shared/technical/COMMIT_MESSAGE_GUIDELINES.md).
