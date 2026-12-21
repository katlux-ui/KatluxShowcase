# [TASK-277] Umbrella: Sync remaining encryption documentation divergences before open source

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: docs (umbrella)
- **Type**: `Documentation`
- **Assignee**: Unassigned
- **Created At**: 2026-12-19T15:56:03.996Z

---

## 1. Objective

Follow-up umbrella to align the remaining encryption documentation divergences across skill files, provider JSDocs, showcase pages, and MCP manifests before going open source. The earlier archived alignment commit updated the five originally reported issues inside `.agents/skills/katlux-providers/providers/encryption-*.md`, but several inconsistencies remain inside those files and across companion documentation surfaces.

---

## 2. Scope & Requirements

- Split into three single-concern subtasks: (1) skill docs, (2) MCP manifests, and (3) provider JSDocs and showcase pages.

---

## 3. Acceptance Criteria

- [ ] All remaining encryption skill doc divergences are fixed
- [ ] Stale PBKDF2 default references in provider JSDocs and showcase docs are updated to 600,000 and CKeyManager showcase signatures match implementation
- [ ] MCP helper manifests match actual encryption/CKeyManager APIs and are rebuilt cleanly
