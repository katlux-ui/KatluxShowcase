# [TASK-277] Umbrella: Sync remaining encryption documentation divergences before open source

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: docs (umbrella)
- **Type**: `Documentation`
- **Assignee**: Unassigned
- **Created At**: 2026-12-19T15:56:03.996Z
- **Updated**: 2026-12-24
- **Closed At**: 2026-12-24T02:36:08.665Z

---

## 1. Objective

Follow-up umbrella to align the remaining encryption documentation divergences across skill files, provider JSDocs, showcase pages, and MCP manifests before going open source. The earlier archived alignment commit updated the five originally reported issues inside `.agents/skills/katlux-providers/providers/encryption-*.md`, but several inconsistencies remain inside those files and across companion documentation surfaces.

---

## 2. Scope & Requirements

- Split into three single-concern subtasks: (1) skill docs, (2) MCP manifests, and (3) provider JSDocs and showcase pages.

---

## 3. Notes

All three subtasks completed and committed: TASK-277-01 (202e6021), TASK-277-02 (a8de8ed4), and TASK-277-03 (fbdb3b2b). Closing umbrella task.

---

## 4. Subtasks

- [x] **TASK-277-01**: Sync encryption APIs, signatures, and PBKDF2 defaults in MCP manifests (`[x] CLOSED`)
- [x] **TASK-277-02**: Update stale PBKDF2 defaults and CKeyManager signatures in JSDocs and showcase pages (`[x] CLOSED`)
- [x] **TASK-277-03**: Fix remaining divergences in encryption skill docs (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [x] All remaining encryption skill doc divergences are fixed
- [x] Stale PBKDF2 default references in provider JSDocs and showcase docs are updated to 600,000 and CKeyManager showcase signatures match implementation
- [x] MCP helper manifests match actual encryption/CKeyManager APIs and are rebuilt cleanly
