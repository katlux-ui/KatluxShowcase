# [TASK-217] Open-Source Release Readiness (Umbrella Tracker)

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.5.0-alpha`
- **Type**: `TASK`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:19:50.015Z
- **Updated**: 2026-12-12
- **Closed At**: 2026-12-12T03:59:52.422Z

---

## 1. Objective

There are ~65 new audit and readiness tasks (BUG-123 and TASK-134 through TASK-216) required before open-sourcing the repository. Managing them individually without a parent tracker makes it hard to coordinate phases, track progress, and verify overall release readiness.

---

## 2. Scope & Requirements

Umbrella tracking task organizing all `v0.5.0-opensource` readiness tasks into architectural execution waves:\n1. **Wave 1 — Unified Crypto Core (`@katlux/providers`)**: TASK-134, TASK-135, TASK-141, TASK-210, TASK-144, TASK-147 (`TASK-147-01`, `TASK-147-02`, `TASK-147-03`), TASK-199\n2. **Wave 2 — MCP `WorkspaceFS` & `SafeExec` Confinement (`@katlux/mcp-*`)**: TASK-136, TASK-176, TASK-178, TASK-179, TASK-180, TASK-181, TASK-182 (`TASK-182-01`, `TASK-182-02`), TASK-215\n3. **Wave 3 — SSR Isolation, `RequestProvider`, `RequestQueue` & Toolkit XSS**: TASK-139, TASK-142, TASK-143, TASK-159, TASK-160, TASK-174, TASK-186\n4. **Wave 4 — SSE Query Capability Matrix, Client Providers & Canonical Docs/Secret Hygiene**: TASK-137, TASK-146, TASK-148, TASK-149, TASK-151, TASK-152, TASK-153, TASK-154, TASK-157, TASK-158, TASK-161, TASK-162, TASK-164, TASK-207, TASK-208, TASK-211, TASK-212, TASK-213, TASK-214\n5. **Wave 5 — UI Components, CI Gates, Packaging & Release Hygiene**: BUG-123, TASK-165, TASK-166, TASK-167, TASK-168, TASK-169, TASK-170, TASK-171, TASK-172, TASK-173, TASK-175, TASK-183, TASK-184, TASK-187, TASK-188, TASK-189, TASK-190, TASK-191, TASK-193, TASK-209, TASK-216

---

## 3. Notes

Governing Engineering Priority Order (Strict Precedence):\n1. **Security** — Fail-closed cryptography, strict type/keyring whitelists, no parameter clamping, zero cross-user SSR state.\n2. **Good Architecture** — Shared canonical primitives (`KeyringMap`, unified KDF validator, `WorkspaceFS` + `SafeExec`, explicit SSE Query Capability Matrix) rather than file-by-file whack-a-mole patches; bounded caches must never silently drop data.\n3. **Ease of Use & Lower Downstream AI Tokens** — Uniform `createEncryptionProvider(options)` entry point, no `| any` constructor traps, and single canonical option names (eliminating duplicate aliases in docs/MCP schemas).\n4. **Performance, CPU & Memory** — Edge-safe `kdfIterations` (`100_000` on Workers), opt-in-only search token generation, bounded server pagination refills, and zero-DOM SSR sanitization without sacrificing Priorities 1-3.

---

## 4. Acceptance Criteria

- [x] All Security & Hardening tasks (TASK-134–136, TASK-141–144, TASK-174, TASK-176, TASK-178–182, TASK-210–211, TASK-215) are resolved and verified.
- [x] All DataProvider, Encryption & Caching tasks (TASK-137, TASK-139, TASK-147–154, TASK-157–162, TASK-164, TASK-199, TASK-208, TASK-212–214) are resolved and verified.
- [x] All UI Components & Showcase tasks (TASK-165–173, TASK-175, TASK-186) are resolved and verified.
- [x] All CI, Testing & Coverage tasks (TASK-183–184, TASK-189–191, TASK-193, TASK-209, TASK-216) are resolved and verified.
- [x] All Docs, Packaging & Windows tasks (BUG-123, TASK-146, TASK-187–188, TASK-207) are resolved and verified.
- [x] Full check suite (npm run ai:check and npm run ai:test) passes with zero regressions.
