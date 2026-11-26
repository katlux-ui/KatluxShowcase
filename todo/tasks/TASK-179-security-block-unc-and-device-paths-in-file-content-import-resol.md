# [TASK-179] Security: Block UNC and device paths in file-content import resolution

- **Status**: `[ ] TODO`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-opensource`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/src/scanner/externalTypes.ts`)
- **Type**: `Security`
- **Related Tasks**: TASK-180
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:56:02.385Z
- **Updated**: 2026-11-26

---

## 1. Objective

File content drives raw filesystem calls, reintroducing UNC path leakage: scanning a file containing `import … from '//attacker/share/pkg'` causes `existsSync` to reach out to that network path (observed via interception). On Windows, this leaks NTLM/credential hashes to an attacker-controlled share.

Reference: `scanner/externalTypes.ts:33-64`

---

## 2. Scope & Requirements

- Validate and sanitize import specifiers in `externalTypes.ts` to block UNC and device paths before any `fs` call.
- Enforce workspace path confinement on resolved import paths.
- Add unit tests with UNC import specifiers to confirm no `fs` access occurs.

---

## 3. Notes

Wave 2 (MCP `WorkspaceFS` Confinement) — Route import specifier existence/resolution checks through the centralized `WorkspaceFS` gateway (`TASK-180`) rather than raw `fs.existsSync`.

---

## 4. Acceptance Criteria

- [ ] Import specifiers containing UNC paths (`//...`, `\\\\...`) or device paths are rejected before any filesystem call (`existsSync`, etc.).
- [ ] All resolved paths in `externalTypes.ts` are validated against workspace confinement.
- [ ] Tests verify that scanning a file with `import ... from '//attacker/share/pkg'` does not trigger `existsSync` on the network path.
