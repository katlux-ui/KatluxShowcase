# [TASK-060] Katlux MCP: Inline `@workaround` / `TODO` Indexing & `node_modules` Package Version Refactor Trigger

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium / MCP Workspace Intelligence & Automated Maintenance)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` (`packages/katlux-mcp/src/introspection/scanner.ts`, `packages/katlux-mcp/src/introspection/types.ts`, `packages/katlux-mcp/src/tools/inspectProject.ts`)
- **Related Tasks**: `[TASK-057]`, `[TASK-059]`
- **Assignee**: AI Agent
- **Closed At**: 2026-11-08T01:37:00+03:00

---

## 1. Objective

Enable `@katlux/mcp` (`katlux_inspect_project`) to index developer code annotations (`// @workaround(...)`, `// TODO(...)`, `// FIXME(...)`) and optional markdown task package gates (`- **Wait For Package**: ...`), cross-reference them against the installed package versions in `node_modules/<pkg>/package.json` (with fallback to `<root>/package.json`), and automatically alert the AI when:
1. **⏳ `BLOCKED`**: A workaround is still active because the installed 3rd-party package version has not yet reached the target version (preventing AI agents from accidentally deleting necessary workarounds).
2. **⚡ `READY_TO_REFACTOR`**: The 3rd-party dependency has been upgraded to or past the target version, signaling that the temporary workaround at `filePath:line` is ready to be refactored and its linked task closed.

---

## 2. Deliverables & Architecture

### 2.1 Data Model (`packages/katlux-mcp/src/introspection/types.ts`)
Add `IAnnotationFact` and `IPackageVersionGate` to `IFileRecord['facts']`:
```ts
export interface IPackageVersionGate {
	packageName: string
	operator: '>=' | '>' | '<=' | '<' | '=' | '^' | '~'
	targetVersion: string
	installedVersion?: string
	status: 'blocked' | 'ready' | 'uninstalled'
}

export interface IAnnotationFact {
	kind: 'workaround' | 'todo' | 'fixme' | 'hack'
	line: number
	message: string
	taskId?: string
	packageGate?: IPackageVersionGate
}
```

### 2.2 Single-Pass Scanner Extraction (`packages/katlux-mcp/src/introspection/scanner.ts`)
1. **Inline Code Comments (`.ts`, `.js`, `.mjs`, `.vue`, `.scss`, `.css`)**:
   - Extract single-line and block annotations matching:
     - `// @workaround(pinia >= 2.3.0) [TASK-062]: Remove manual store hydration cast`
     - `// @workaround(pinia < 2.3.0): Workaround for pinia SSR ref bug`
     - `// TODO(vue-router >= 4.5.0): Switch to native typed route params`
     - `// TODO [TASK-061]: Replace custom filter with KDatePicker range mode`
     - `// FIXME: Handle empty dataset edge case`
   - Pass extracted `message` text through secret redaction ([`redact.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/introspection/redact.ts)) so literal keys or tokens inside comments are never leaked.
2. **Markdown Task Files (`todo/**/*.md` when present)**:
   - Support optional metadata line `- **Wait For Package**: \`<pkg> <op> <ver>\`` or `- **Blocked By Package**: \`<pkg> <op> <ver>\`` inside task spec files, linking the package gate directly to the `TASK-xxx` / `BUG-xxx` / `DEBT-xxx` ID.

### 2.3 Zero-Cost `node_modules` Version Resolution & Semver Evaluator
1. **Targeted `package.json` Lookup (Never Full `node_modules` Scan)**:
   - Only for package names referenced in `packageGate`, read `<root>/node_modules/<packageName>/package.json` (via `safeReadFile` with a per-index lookup cache) to get the exact installed `"version"`.
   - Fallback to `<root>/package.json` (`dependencies` / `devDependencies`) if `node_modules/<packageName>/package.json` is not present.
2. **Zero-Dependency Semver Gate Evaluator (`evaluatePackageGate`)**:
   - Parse `major.minor.patch` (and pre-release tags if present).
   - Support both forward target syntax (`@workaround(pkg >= 2.3.0)` → ready when `installed >= 2.3.0`) and affected-version syntax (`@workaround(pkg < 2.3.0)` → workaround applies while `installed < 2.3.0`, ready to refactor when `installed >= 2.3.0`).
3. **Cache Invalidation**:
   - Ensure changes to `<root>/package.json` (or lockfiles) invalidate cached `installedVersion` evaluations on incremental workspace sync in [`cache.ts`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/introspection/cache.ts).

### 2.4 Surfacing in `katlux_inspect_project` (`packages/katlux-mcp/src/tools/inspectProject.ts`)
1. **`scope: 'overview'`**:
   - When 1 or more `packageGate` annotations have `status === 'ready'`, surface a concise **Actionable Workarounds (`READY_TO_REFACTOR`)** section in `overview` with `filePath:line`, `packageName (installed vs target)`, linked `taskId`, and message.
   - When 0 workarounds are ready, emit 0 extra lines in `overview` (zero token overhead).
2. **`scope: 'slice'`**:
   - In the `Linked TODO Tasks & Annotations` section of `handleSlice`, list any inline `@workaround`, `TODO`, or `FIXME` found in the slice's matched files, clearly badged as:
     - `[⚡ READY TO REFACTOR: pinia@2.3.1 >= 2.3.0]`
     - `[⏳ BLOCKED: pinia@2.2.4 < 2.3.0 — keep workaround]`

---

## 3. Acceptance Criteria

- [x] `scanner.ts` extracts `@workaround`, `TODO`, `FIXME`, and `HACK` annotations with exact 1-based line numbers, optional `[TASK-xxx]` IDs, and optional `(pkg op ver)` gates.
- [x] `scanner.ts` extracts `- **Wait For Package**:` / `- **Blocked By Package**:` metadata from `todo/**/*.md` files when present, and works cleanly in projects without a `todo/` directory.
- [x] Installed package versions are resolved from `node_modules/<pkg>/package.json` (with fallback to root `package.json`) in `< 1 ms` without scanning `node_modules` source files.
- [x] Both `@workaround(pkg >= 2.3.0)` and `@workaround(pkg < 2.3.0)` evaluate deterministically to `blocked` before upgrade and `ready` once `2.3.0+` is installed.
- [x] Secret literals inside `// TODO` or `// @workaround` comments are redacted (`0 leaks`).
- [x] Unit tests added in `packages/katlux-mcp/tests/inspectProject.spec.ts` verifying `blocked` vs `ready` version gates, `overview` surfacing, `slice` output, and secret redaction.

---

## 4. Verification
- `npm run ai:check`
- `npm run ai:test -- packages/katlux-mcp/tests/inspectProject.spec.ts packages/katlux-mcp/tests/redact.spec.ts`

