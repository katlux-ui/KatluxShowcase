# [TASK-207] Remove useRuntimeConfig().public.dataEncryptionKey from three doc files

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.5.0-alpha`
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T02:01:32.845Z
- **Updated**: 2026-12-11
- **Closed At**: 2026-12-11T01:39:13.894Z

---

## 1. Objective

Evaluation finding (25 September critical, 7/8 closed): Hardcoded key constants were removed from pages and public config, but three documentation files still show `useRuntimeConfig().public.dataEncryptionKey` as the key source.

Because `runtimeConfig.public` is serialized and sent to every visitor's browser, these three doc files must be updated to use server-only runtime config or a secure key-provisioning pattern instead.

---

## 2. Scope & Requirements

Documentation files referencing useRuntimeConfig().public.dataEncryptionKey

---

## 3. Acceptance Criteria

- [x] All three documentation files no longer reference useRuntimeConfig().public.dataEncryptionKey
- [x] Docs show server-only runtime config or secure key-provisioning pattern instead
