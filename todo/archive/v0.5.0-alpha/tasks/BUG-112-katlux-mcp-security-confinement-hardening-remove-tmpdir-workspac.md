# [BUG-112] Katlux MCP Security & Confinement Hardening: Remove tmpdir() Workspace Bypass, Confine validate_code Relative Imports, Eliminate JSDoc ReDoS, Expand Secret Denylist/Redaction & Tag Untrusted Outputs

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp-core` (`packages/katlux-mcp-core/**`), `@katlux/mcp-helper` (`packages/katlux-mcp-helper/**`), `@katlux/mcp-workflow` (`packages/katlux-mcp-workflow/**`)
- **Type**: `Security / Bugfix`
- **Related Tasks**: None
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

Re-verification of the external security evaluation against `@katlux/mcp-core`, `@katlux/mcp-helper`, and `@katlux/mcp-workflow` identified several remaining security and hygiene gaps that were only partially addressed in `BUG-076`, `BUG-077`, and `DEBT-038`:

1. **`assertSafeWorkspace` Still Allows Any Directory Under `os.tmpdir()` in Production (`packages/katlux-mcp-core/src/utils/pathConfinement.ts:350-357`)**:
   - The evaluation explicitly noted: *"kabul koşulu 'package.json/nuxt.config var' ya da geçici dizin altında olmak... Düzeltme: kökü sunucu başlarken sabitle, dışındaki her cwd'yi reddet."*
   - While `isKatluxWorkspace` was removed from `assertSafeWorkspace`, lines `354-357` still unconditionally accept any path under `os.tmpdir()` (`isDescendantOf(canonicalTmp, canonicalTarget)`). A prompt-injected assistant can pass `cwd: "/tmp/other-project"` to `katlux_inspect_project` to read files in `/tmp` or to `katlux_scaffold` / `katlux_workflow_init` / `katlux_workflow_task` to write files in `/tmp` outside the project root.
   - Furthermore, `createServer({ cwd })` / `startServer({ cwd })` (`packages/katlux-mcp-core/src/index.ts:46-47, 96`) does not update the pinned server root or pass `hostCtx.cwd` to `handleInspectProject` or `dispatchHelperTool` (`packages/katlux-mcp-helper/src/index.ts:15-26`).
   - In `createPreset.ts:101-112` and `scaffoldPresetComponent.ts:190-240`, `customTargetDir` / `targetPresetDir` is only checked with lexical `isDescendantOf(resolvedCwd, targetDir)` without `assertNotUncPath` or canonical `realpathSync` verification of existing parent directories.

2. **`katlux_validate_code` Still Reads Relative Imports Without Root Confinement & Uses Backtracking JSDoc Regex (`packages/katlux-mcp-helper/src/tools/validateCode.ts:680-714`, `packages/katlux-mcp-core/src/introspection/scanner/externalTypes.ts:85-89, 106`)**:
   - In `validateCode.ts:680-693`, relative imports (`importSource.startsWith('.')`) are resolved with `resolve(fileDir, importSource)` and read directly via `existsSync(cand)` and `readFileSync(cand, 'utf-8')` without checking `isDescendantOf(rootDir, cand)` or calling `safeReadFile`! An import like `import { x } from '../../../../outside'` or `import { x } from '../.env'` escapes the workspace root, bypasses the secret denylist, and ignores the 512 KB file size cap.
   - Although `escapeRegExp(sym)` was added in `BUG-077`, both `validateCode.ts:694` and `externalTypes.ts:86, 106` prepend `((?:\/\*\*[\s\S]*?\*\/\s*)?)` before `(?:export\s+)?(?:interface|...)`. Because `[\s\S]*?` can match across `*/` boundaries when the trailing declaration fails to match, a hostile file with many `/** ... */` blocks triggers $O(N^2)$ catastrophic backtracking across the entire file for each imported symbol.
   - Additionally, `collectWorkspaceLocaleKeysSync` (`packages/katlux-mcp-core/src/introspection/analyzers/i18nAnalyzer.ts:470-514`) walks directories synchronously without `maxFiles` / `timeoutMs` bounds and reads locale files with raw `readFileSync` instead of `safeReadFile`.

3. **Incomplete Secret File Denylist & Narrow Connection URL / Prisma `url` Redaction (`packages/katlux-mcp-core/src/utils/pathConfinement.ts:19-98`, `packages/katlux-mcp-core/src/introspection/redact.ts:113-225`)**:
   - `isDenylistedPath` (`pathConfinement.ts:58`) only checks `base === '.env' || base.startsWith('.env.')`, missing `.envrc`, `.env_local`, `.env-prod`, `*.env` (e.g. `production.env`), `.dev.vars`, `id_ecdsa*`, `id_dsa*`, `.ssh/*`, `*.crt`, `*.cer`, `*.der`, `*.csr`, `*.asc`, `*.gpg`, `*.pgp`, `*.age`, `*.kdbx`, `*.ovpn`, `kubeconfig*`, `.kube/*`, `.pypirc`, `.yarnrc*`, `.gemrc`, `.git-credentials`, `.pgpass`, `.my.cnf`, `.s3cfg`, `.aws/*`, `.gcloud/*`, and `master.key`.
   - `redactSourceSecrets` (`redact.ts:113-216`) only redacts `user:pass@` on 10 hardcoded scheme names and only redacts variable assignments ending in `key|secret|password|token|dsn|connection_string`. It misses Prisma datasource `url = "..."` / `directUrl = "..."` / `shadowDatabaseUrl = "..."`, `DATABASE_URL` / `REDIS_URL` / `WEBHOOK_URL` assignments, generic `scheme://user:pass@host` URIs, and secret query parameters (`?authToken=...`, `?api_key=...`, `?password=...`).

4. **Incomplete Untrusted Workspace Content Tagging Across Tools (`inspectProject.ts:216`, `validateCode.ts`, `workflowInspect.ts`, `batch.ts`)**:
   - `inspectProject.ts:216` omits `scope === 'tests'` from `includesSourceCode`.
   - `katlux_validate_code` (when reading workspace files via `filePath`), `katlux_workflow_inspect` (which returns raw markdown from `todo/**`), and `katlux_batch` (which strips `_meta` from batched `katlux_inspect_project` / `katlux_workflow_inspect` results) do not attach `_meta: { untrustedWorkspaceContent: true, contentOrigin: 'workspace' }`.

---

## 2. Scope & Requirements

- 1. Pin server workspace root strictly in `packages/katlux-mcp-core/src/utils/pathConfinement.ts` (`pinServerRoot`, remove unconditional `os.tmpdir()` from `assertSafeWorkspace`), forward `hostCtx.cwd` in `katlux-mcp-core` and `katlux-mcp-helper`, and enforce canonical ancestor realpath + UNC checks in `createPreset.ts` and `scaffoldPresetComponent.ts`.
- 2. Confine relative import reads in `packages/katlux-mcp-helper/src/tools/validateCode.ts` (`L680-L714`) and locale reads in `i18nAnalyzer.ts` (`L470-L514`) to `safeReadFile` with `maxFiles`/`timeoutMs` bounds, and rewrite JSDoc deprecation extraction in `validateCode.ts` and `externalTypes.ts` to eliminate `[\s\S]*?` backtracking.
- 3. Expand `SECRET_DENYLIST_PATTERNS` / `isDenylistedPath` in `pathConfinement.ts` and expand `redactSourceSecrets` / `redactCommentMessage` in `redact.ts` to cover generic URI authority credentials, secret URI query params, Prisma `url`/`directUrl`/`shadowDatabaseUrl`, and `*_URL`/`*_URI` secret assignments.
- 4. Propagate `_meta: { untrustedWorkspaceContent: true, contentOrigin: 'workspace' }` and `annotations: { audience: ['assistant'] }` across `katlux_inspect_project` (including `scope: 'tests'`), `katlux_validate_code` (`filePath` mode), `katlux_workflow_inspect`, and `katlux_batch`.

---

## 3. Acceptance Criteria

- [x] In `packages/katlux-mcp-core/src/utils/pathConfinement.ts`, remove the unconditional `os.tmpdir()` allowance (`isDescendantOf(canonicalTmp, canonicalTarget)`) from `assertSafeWorkspace`, add an explicit server-root pinning helper (`pinServerRoot(cwd)` / `getPinnedServerRoot()`, plus a test-only helper for temporary test workspaces), and wire `createServer` / `startServer` in `packages/katlux-mcp-core/src/index.ts` and `dispatchHelperTool` in `packages/katlux-mcp-helper/src/index.ts` to pin and forward the startup workspace root (`hostCtx.cwd`) so every `cwd` outside the pinned root is rejected.
- [x] In `packages/katlux-mcp-helper/src/tools/createPreset.ts` (`createPresetEngine`) and `packages/katlux-mcp-helper/src/tools/scaffoldPresetComponent.ts`, call `assertNotUncPath` on `customTargetDir` / `targetPresetDir` before `resolve()` and validate canonical `realpathSync` (`toCanonical`) of the deepest existing ancestor directory against `toCanonical(resolvedCwd)` so symlinks inside the workspace cannot redirect file writes outside the pinned workspace root.
- [x] In `packages/katlux-mcp-helper/src/tools/validateCode.ts` (`L680-L714`), stop reading relative imports via raw `existsSync` / `readFileSync(cand, 'utf-8')`; instead, verify `isDescendantOf(rootDir, cand)` and read target files exclusively through `safeReadFile(rootDir, relative(rootDir, cand))` so root confinement, symlink canonicalization, the secret denylist, and the 512 KB size limit are enforced on relative imports.
- [x] Eliminate quadratic JSDoc regex backtracking (`((?:\/\*\*[\s\S]*?\*\/\s*)?)`) in `packages/katlux-mcp-helper/src/tools/validateCode.ts` (`L693-L696`) and `packages/katlux-mcp-core/src/introspection/scanner/externalTypes.ts` (`L85-L89`, `L106`) by validating imported symbol names as identifiers (`/^[A-Za-z_$][A-Za-z0-9_$]*$/`), matching the declaration first without a leading `[\s\S]*?` JSDoc wildcard, and then inspecting only the immediately preceding `/** ... */` block before `match.index` (and using `\/\*\*(?:(?!\*\/)[\s\S])*\*\/` in `memberRegex`).
- [x] In `packages/katlux-mcp-core/src/introspection/analyzers/i18nAnalyzer.ts` (`collectWorkspaceLocaleKeysSync`, `L470-L514`) and `packages/katlux-mcp-core/src/introspection/cache.ts` (`L95`, `L217`), enforce `maxFiles` (`DEFAULT_WALK_MAX_FILES`) and `timeoutMs` (`DEFAULT_WALK_TIMEOUT_MS`) bounds during synchronous locale scanning, replace raw `readFileSync` with `safeReadFile(root, relPath)`, and wrap `safeReadFile` in `cache.ts` in `try/catch` so a denylisted symlink does not crash workspace indexing.
- [x] Expand `SECRET_DENYLIST_PATTERNS` and `isDenylistedPath` in `packages/katlux-mcp-core/src/utils/pathConfinement.ts` (`L19-L98`) to block all `.env*` and `*.env` files (`.envrc`, `.env_local`, `.env-prod`, `*.env`, `.dev.vars`) as well as `id_ecdsa*`, `id_dsa*`, `id_ed25519_sk*`, `.ssh/*`, `*.crt`, `*.cer`, `*.der`, `*.csr`, `*.asc`, `*.gpg`, `*.pgp`, `*.age`, `*.kdbx`, `*.ovpn`, `kubeconfig*`, `.kube/*`, `.pypirc`, `.yarnrc*`, `.gemrc`, `.git-credentials`, `.pgpass`, `.my.cnf`, `.s3cfg`, `.aws/*`, `.gcloud/*`, and `master.key`.
- [x] Expand `redactSourceSecrets` and `redactCommentMessage` in `packages/katlux-mcp-core/src/introspection/redact.ts` (`L113-L225`) to redact: (a) credentials in any `[a-z][a-z0-9+.-]*://user:password@host` URI regardless of scheme name, (b) secret URI query parameters (`[?&](?:password|passwd|secret|token|auth_?token|access_?token|api_?key|client_?secret|key)=...`), and (c) Prisma datasource `url` / `directUrl` / `shadowDatabaseUrl` and connection URL assignments (`DATABASE_URL`, `DIRECT_URL`, `SHADOW_DATABASE_URL`, `REDIS_URL`, `MONGODB_URI`, `WEBHOOK_URL`) while preserving `env("...")` and `${...}` placeholders.
- [x] Consistently tag all workspace-derived tool outputs as untrusted: include `scope === 'tests'` in `includesSourceCode` in `packages/katlux-mcp-core/src/tools/inspectProject.ts` (`L216`), attach `annotations: { audience: ['assistant'] }` and `_meta: { untrustedWorkspaceContent: true, contentOrigin: 'workspace' }` to `katlux_validate_code` (when `filePath` / workspace files are read), `katlux_workflow_inspect`, and `katlux_batch` (whenever any batched sub-call carries `untrustedWorkspaceContent: true`), and add unit tests covering all confinement, redaction, ReDoS, and untrusted-tagging invariants.
