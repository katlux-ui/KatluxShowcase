# [TASK-282] Document key creation, protection, usage and cache safety

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: Documentation
- **Type**: `Documentation`
- **Assignee**: Unassigned
- **Created At**: 2026-12-21T22:44:58.371Z
- **Updated**: 2026-12-25

---

## 1. Objective

Developers and AI agents need clear guidance on how to create, protect and use encryption keys, and how to cache safely. Gaps seen in the encrypted datatable demo: demo keys are served publicly, per-process random keys and signing secrets break across stateless Cloudflare Worker isolates, and cached responses must be keyed by auth state. Nothing documents these rules, so readers could copy demo patterns into production. Documentation only; no implementation. Subtasks deliver the guidance per surface.

---

## 2. Scope & Requirements

- Key lifecycle: generation, sourcing (env/secret bindings, KMS, client-side derivation), rotation, never serving keys to anonymous callers in production.
- Key protection: separate encryption and HMAC keys, never bundle keys into client JS or SSR HTML, demo-only status of public sandbox keys.
- Stateless runtimes (Cloudflare Workers): why random per-process keys and signing secrets fail across isolates and how to pin them.
- Cache guidance: key by auth state and query, sensible TTLs, never share sensitive responses across users.
- Searchable-encryption leakage trade-offs: equality, frequency and substring leakage.

---

## 3. Notes

Wave 2 (post-opensource): target before the main Jan 5–7 public announcement, after soft launch.

---

## 4. Subtasks

- [ ] **TASK-282-01**: Add key and cache safety guidance to MCP manifests (`[ ] TODO`)
- [ ] **TASK-282-02**: Add key and cache safety guidance to skill files (`[ ] TODO`)
- [ ] **TASK-282-03**: Add key and cache safety guide to showcase documentation pages (`[ ] TODO`)

---

## 5. Acceptance Criteria

- [ ] All subtasks closed.
