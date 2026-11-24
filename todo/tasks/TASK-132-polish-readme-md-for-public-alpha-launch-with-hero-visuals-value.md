# [TASK-132] Polish README.md for public alpha launch with hero visuals, value prop, and usage example

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: Repository Root (`README.md`)
- **Type**: `Documentation`
- **Assignee**: Unassigned
- **Created At**: 2026-11-24T15:36:43.660Z
- **Updated**: 2026-11-24

---

## 1. Objective

`README.md` currently opens directly into a 9-package alpha version table and internal `npm run ai:*` developer scripts without visual previews, a clear value proposition, or a quick Vue component usage snippet. First-time visitors arriving from a public alpha announcement need an immediate visual and code-first introduction.

---

## 2. Scope & Requirements

- Capture and embed a clean hero screenshot/GIF of the showcase UI and stacked preset switching above the fold in `README.md`.
- Add a prominent Live Demo (`katlux.dev`) callout, a concise 3-5 bullet "Why Katlux?" overview, and a short working Vue SFC example (such as `<KDatatable>` backed by `CFlatClientDataProvider`).
- Keep contributor/monorepo script tables clearly organized below the fold.

---

## 3. Acceptance Criteria

- [ ] `README.md` includes an above-the-fold hero screenshot or GIF showcasing Katlux components and live preset switching (`default`, `modern`, `dark`).
- [ ] `README.md` features a prominent Live Demo link (`https://katlux.dev`) and a concise "Why Katlux?" highlights section (stacked presets, headless DataProviders, optional searchable encryption, AI/MCP-native tooling).
- [ ] `README.md` includes a minimal copy-pasteable Vue SFC usage example (e.g., `<KDatatable>` with a DataProvider) before the internal monorepo developer scripts.
- [ ] All badges, install commands, and links in `README.md` are verified accurate.
