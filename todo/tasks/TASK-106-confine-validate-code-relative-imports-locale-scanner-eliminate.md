# [TASK-106] Confine validate_code Relative Imports, Locale Scanner & Eliminate JSDoc ReDoS

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/mcp-core, @katlux/mcp-helper
- **Type**: `BUG`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

BUG-112 (Part 2/4): In validateCode.ts:680-693, relative imports are resolved with resolve(fileDir, importSource) and read directly via existsSync/readFileSync without checking isDescendantOf(rootDir, cand) or calling safeReadFile, bypassing workspace root confinement, secret denylist, and the 512 KB size cap. Additionally, validateCode.ts:694 and externalTypes.ts:86,106 use ((?:\/\*\*[\s\S]*?\*\/\s*)?) which triggers O(N^2) catastrophic backtracking on hostile files with many JSDoc blocks. Finally, collectWorkspaceLocaleKeysSync (i18nAnalyzer.ts:470-514) walks directories synchronously without maxFiles/timeoutMs bounds and reads locale files with raw readFileSync instead of safeReadFile.

---

## 2. Scope & Requirements

- Confine relative import reads in packages/katlux-mcp-helper/src/tools/validateCode.ts (L680-L714) to isDescendantOf + safeReadFile.
- Rewrite JSDoc deprecation extraction in validateCode.ts and externalTypes.ts to eliminate [\s\S]*? backtracking.
- Enforce maxFiles/timeoutMs bounds and safeReadFile in i18nAnalyzer.ts (L470-L514), and wrap safeReadFile in cache.ts in try/catch.

---

## 3. Acceptance Criteria

- [x] In packages/katlux-mcp-helper/src/tools/validateCode.ts (L680-L714), stop reading relative imports via raw existsSync / readFileSync(cand, 'utf-8'); instead, verify isDescendantOf(rootDir, cand) and read target files exclusively through safeReadFile(rootDir, relative(rootDir, cand)) so root confinement, symlink canonicalization, the secret denylist, and the 512 KB size limit are enforced on relative imports.
- [x] Eliminate quadratic JSDoc regex backtracking (((?:\/\*\*[\s\S]*?\*\/\s*)?)) in packages/katlux-mcp-helper/src/tools/validateCode.ts (L693-L696) and packages/katlux-mcp-core/src/introspection/scanner/externalTypes.ts (L85-L89, L106) by validating imported symbol names as identifiers (/^[A-Za-z_$][A-Za-z0-9_$]*$/), matching the declaration first without a leading [\s\S]*? JSDoc wildcard, and then inspecting only the immediately preceding /** ... */ block before match.index (and using \/\*\*(?:(?!\*\/)[\s\S])*\*\/ in memberRegex).
- [x] In packages/katlux-mcp-core/src/introspection/analyzers/i18nAnalyzer.ts (collectWorkspaceLocaleKeysSync, L470-L514) and packages/katlux-mcp-core/src/introspection/cache.ts (L95, L217), enforce maxFiles (DEFAULT_WALK_MAX_FILES) and timeoutMs (DEFAULT_WALK_TIMEOUT_MS) bounds during synchronous locale scanning, replace raw readFileSync with safeReadFile(root, relPath), and wrap safeReadFile in cache.ts in try/catch so a denylisted symlink does not crash workspace indexing.
