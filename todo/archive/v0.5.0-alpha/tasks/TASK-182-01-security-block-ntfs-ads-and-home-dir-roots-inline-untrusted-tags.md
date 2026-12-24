# [TASK-182-01] Security: Block NTFS ADS and home-dir roots, inline untrusted tags, and expand redaction

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: @katlux/mcp-core
- **Type**: `Security`
- **Parent Task**: `TASK-182`
- **Related Tasks**: TASK-180
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T13:59:12.714Z

---

## 1. Objective

Four workspace confinement, prompt-injection defense, and secret-redaction gaps remain in `@katlux/mcp-core` before open-source release:\n1. Windows NTFS Alternate Data Streams (e.g., `.npmrc::$DATA`) bypass the secret file denylist.\n2. The user's home directory (`$HOME`) and filesystem roots are accepted as workspace roots.\n3. Untrusted content markers are emitted mostly in an out-of-band field instead of inline in returned text.\n4. `redact.ts` misses single-quoted secret values, `Password=...;` connection-string segments, and webhook URLs.

---

## 2. Scope & Requirements

- Enforce NTFS ADS (`::$DATA`) blocking and `$HOME` / root rejection in `pathConfinement.ts` (centralized `WorkspaceFS` layer).
- Emit inline `<untrusted-workspace-content>` wrappers in MCP text responses and expand `redact.ts` patterns.

---

## 3. Acceptance Criteria

- [x] Block or strip Windows NTFS Alternate Data Stream suffixes (e.g. .npmrc::$DATA) across WorkspaceFS and pathConfinement denylist checks.
- [x] Reject the user home directory ($HOME) and filesystem roots (/, C:\\) as workspace roots.
- [x] Include <untrusted-workspace-content> markers inline in all workspace-derived tool text outputs rather than only in out-of-band metadata fields.
- [x] Extend redact.ts to catch single-quoted secrets, Password=...; connection-string credentials, and webhook URLs.
- [x] Add unit tests covering NTFS ADS denylist enforcement, $HOME rejection, inline untrusted tags, and expanded secret redaction.
