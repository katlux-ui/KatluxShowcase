# [TASK-252-04] Open-source readiness: land or defer open security tasks and re-run security review

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High)`
- **Target Milestone**: `pre-opensource`
- **Component / Package**: `@katlux/mcp-workflow`, `@katlux/mcp-core`, showcase server
- **Type**: `Security`
- **Parent Task**: `TASK-252`
- **Related Tasks**: TASK-243, TASK-244, TASK-245, TASK-247, TASK-249
- **Assignee**: Unassigned
- **Created At**: 2026-12-13T21:26:11.139Z
- **Updated**: 2026-12-22
- **Closed At**: 2026-12-19T22:30:12.757Z

---

## 1. Objective

Several open security tasks affect the MCP packages and the showcase server. They must be completed, or consciously deferred with written rationale, before the repository goes public.

---

## 2. Scope & Requirements

- Complete or defer with rationale: TASK-243, TASK-244, TASK-245, TASK-247, TASK-249.
- Re-run the MCP security review (path confinement, command execution, secret redaction) against final code.
- Confirm showcase demo endpoints expose no real secrets and are clearly labelled demo-only.

---

## 3. Notes

- Verified `TASK-243`, `TASK-244`, `TASK-245`, `TASK-247`, and `TASK-249` are all `[x] CLOSED` and archived under `todo/archive/v0.6.0-alpha/tasks/`.
- Re-ran MCP security review across `@katlux/mcp-core`, `@katlux/mcp-helper`, and `@katlux/mcp-workflow`:
  - Path confinement (`pathConfinement.ts`, `workspaceFs.ts`, `plugin/loader.ts`): `pinServerRoot`, `assertSafeWorkspace`, `WorkspaceFS.resolveConfined` (ancestors + symlink `realpathSync`), `SECRET_DENYLIST_PATTERNS`, UNC/NTFS ADS rejection, and server-install-only plugin loading are all enforced.
  - Command execution (`safeExec.ts`, `runGit.ts`, `workflowTask.ts`, `mcp-core/src/index.ts`): `execFileSync` with `shell: false`, strict `npm run ai:check|ai:test` allowlist pinned to root, `--allow-exec` / `KATLUX_MCP_ALLOW_EXEC=1` opt-in gate, `destructiveHint: true` on `katlux_workflow_task` and `katlux_batch`, opt-in `--prewarm`, and `git config --local --list --name-only --includes` blocking `filter.*`, `gpg.*`, `include.*`, and `includeIf.*`.
  - Secret redaction (`redact.ts`, `cache.ts`, `formatting.ts`, `filesScope.ts`, `diffScope.ts`, `safeJson.ts`): `redactSourceSecrets`, `redactCommentMessage`, `redactProviderOptions`, `identifiersOnly`, `safeJsonParse` depth/byte bounds, and `<untrusted-workspace-content>` framing are consistently applied across indexed text and snippets.
- Verified showcase demo endpoints (`demoCryptoSession.get.ts`, `demoCrypto.ts`, `encryptedDataList.get.ts`, `cache-demo.get.ts`, `debug/*`, `DemoCryptoNotice.vue`):
  - Fixed a regression found during `npm run ai:test` where `encryptedDatatableFixture.ts` still held static rows encrypted with the removed hardcoded passphrases while `demoCrypto.ts` uses env vars with a runtime-ephemeral fallback. Updated `encryptedDatatableFixture.ts` to encrypt and blind-index the 100-row sandbox dataset lazily in memory against the active runtime keys (`kdf: 'pbkdf2'`, `kdfIterations: 100_000`) with zero hardcoded secrets and zero plaintext retained or exported, and updated `encryptedDataList.get.ts` / `demoCryptoSession.get.ts` / `encryptedDataList.spec.ts`.
- Verified `npm run ai:check` (13/13 targets, 0 errors) and `npm run ai:test` (521 files, 3820 tests passed).

---

## 4. Acceptance Criteria

- [x] TASK-243, TASK-244, TASK-245, TASK-247 and TASK-249 closed or deferred with written rationale
- [x] MCP security review re-run on final code with findings resolved
- [x] Showcase demo endpoints verified secret-free and labelled demo-only
