# [TASK-304] Add end-to-end UNC import scan regression test and normalize TASK-179 archive status

- **Status**: `[ ] TODO`
- **Priority**: `P3 (Low)`
- **Target Milestone**: `post-opensource`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/tests/externalTypes.spec.ts`)
- **Type**: `Testing`
- **Related Tasks**: TASK-179, TASK-256
- **Assignee**: Unassigned
- **Created At**: 2026-12-25T00:52:32.312Z
- **Updated**: 2026-12-25

---

## 1. Objective

Two minor non-blocking follow-ups remain from the UNC/device-path import resolution audit:

1. **End-to-end scanner regression test**: `packages/katlux-mcp-core/tests/externalTypes.spec.ts` currently calls `resolveExternalTypeDeclaration()` directly rather than scanning a fixture `.ts` file containing `import { Foo } from '//attacker/share/pkg'` end-to-end through `buildProjectIndex` / `inspectProject` (`scope: "types"`). An end-to-end regression test would guard against future re-introductions across the scanner pipeline.
2. **Legacy archived task status**: Archived `TASK-179` (`todo/archive/v0.5.0-alpha/tasks/TASK-179-security-block-unc-and-device-paths-in-file-content-import-resol.md`) still uses `- **Status**: [x] DONE` instead of the canonical `[x] CLOSED`, causing a format note in `katlux_workflow_inspect`.

---

## 2. Scope & Requirements

- Add an end-to-end scanner pipeline test in `packages/katlux-mcp-core/tests/externalTypes.spec.ts` (or a dedicated test file) verifying UNC/device-path imports inside scanned source files never invoke raw fs calls on network paths.
- Update archived `TASK-179` header status from `[x] DONE` to `[x] CLOSED`.

---

## 3. Notes

Follow-up from security audit of UNC/device-path blocking in `packages/katlux-mcp-core/src/introspection/scanner/externalTypes.ts`. Current production code is already safe (zero `node:fs` imports in `externalTypes.ts`, `WorkspaceFS` + `assertNotUncPath` in `importResolver.ts`).

---

## 4. Acceptance Criteria

- [ ] Add an end-to-end regression test that scans a fixture file containing `import { Foo } from '//attacker/share/pkg'` (and `\\\\attacker\\share\\pkg`) through `buildProjectIndex` / `inspectProject` (`scope: "types"`) and asserts zero `existsSync` / `readFileSync` calls reach the network path.
- [ ] Normalize archived legacy status `[x] DONE` to canonical `[x] CLOSED` in `todo/archive/v0.5.0-alpha/tasks/TASK-179-security-block-unc-and-device-paths-in-file-content-import-resol.md` so `katlux_workflow_inspect` reports no format notes for it.
