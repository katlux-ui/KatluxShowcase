# [TASK-182] Security: Address minor hardening, redaction, and npm packaging issues

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `v0.5.0-alpha`
- **Component / Package**: `@katlux/mcp-core` & `@katlux/mcp-*`
- **Type**: `Security`
- **Related Tasks**: TASK-182-01, TASK-182-02
- **Assignee**: Unassigned
- **Created At**: 2026-11-26T01:56:05.531Z
- **Updated**: 2026-11-26

---

## 1. Objective

Several minor security, redaction, and packaging issues were identified in the evaluation:
1. Windows NTFS Alternate Data Streams (e.g., `.npmrc::$DATA`) bypass the path blacklist.
2. The "untrusted content" marker is mostly placed in an out-of-band field rather than inline in the text.
3. The user's home directory is accepted as a workspace root.
4. The redaction filter misses single-quoted secret values, `Password=…;` connection-string format, and webhook URLs.
5. The legacy `@katlux/mcp` package is not marked deprecated on npm.
6. Generated configuration pins `alpha.27` (and only pins core) while `latest` on the new packages is `alpha.26`.

---

## 2. Scope & Requirements

- Strip or reject `::$DATA` (NTFS ADS) suffixes in path blacklist checks.
- Include untrusted-content markers inline in returned text.
- Reject the home directory as a workspace root.
- Extend `redact.ts` for single-quoted values, `Password=…;`, and webhook URLs.
- Deprecate `@katlux/mcp` on npm and align generated config version pinning.

---

## 3. Notes

Split into single-concern `v0.5.0-opensource` subtasks per `rules.md`:\n- `TASK-182-01`: Block Windows NTFS ADS (`::$DATA`) and `$HOME` roots in `WorkspaceFS`, emit inline `<untrusted-workspace-content>` tags, and expand `redact.ts`\n- `TASK-182-02`: Deprecate legacy `@katlux/mcp` on npm and align `katlux-ai-init` version pinning across packages

---

## 4. Subtasks

- [x] **TASK-182-01**: Security: Block NTFS ADS and home-dir roots, inline untrusted tags, and expand redaction (`[x] CLOSED`)
- [x] **TASK-182-02**: Deprecate legacy @katlux/mcp on npm and align katlux-ai-init version pinning (`[x] CLOSED`)

---

## 5. Acceptance Criteria

- [x] Windows NTFS Alternate Data Streams (`::$DATA`, e.g. `.npmrc::$DATA`) are blocked by the path blacklist.
- [x] Untrusted content markers are included inline in the text rather than only in an out-of-band field.
- [x] Home directory is rejected as a workspace root.
- [x] Redaction filter catches single-quoted values, `Password=…;` format, and webhook URLs.
- [x] Legacy `@katlux/mcp` package is marked deprecated on npm, and generated config version pinning aligns with published `latest` versions across all packages.
