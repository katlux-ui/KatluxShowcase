# BUG-077: Katlux MCP: Shallow Inline Secret Redaction (`includeCode`), Missing Realpath Denylist Evaluation, and ReDoS in `validateCode`

| Metadata | Details |
| :--- | :--- |
| **Status** | `[x] CLOSED` |
| **Priority** | `P0` (Information Leakage & Server ReDoS Denial of Service) |
| **Package** | `@katlux/mcp` |
| **Subsystem** | Code Inspection & Sanitization (`inspectProject.ts`, `pathConfinement.ts`, `scanner.ts`) |
| **Affected Files** | `packages/katlux-mcp/src/tools/inspectProject.ts`<br>`packages/katlux-mcp/src/utils/pathConfinement.ts`<br>`packages/katlux-mcp/src/introspection/scanner.ts`<br>`packages/katlux-mcp/src/tools/validateCode.ts` |
| **Target Milestone** | `v0.3.0-alpha` |

---

## 1. Problem Statement & Audit Context

Security review of `@katlux/mcp` code slicing, denylist checks, and linter parsing identified multiple confidentiality and availability vulnerabilities:

1. **Shallow Secret Redaction Leaks Connection Strings & Bearer Tokens in `includeCode` (`inspectProject.ts:177-181`)**:
   - In `inspectProject.ts`:
     ```typescript
     if (/(?:key|secret|password|token|passphrase)\s*[:=]\s*['"`]([^'"`]+)['"`]/i.test(safeLine)) {
         safeLine = safeLine.replace(
             /((?:key|secret|password|token|passphrase)\s*[:=]\s*['"`])([^'"`]+)(['"`])/gi,
             '$1<redacted>$3'
         )
     }
     ```
   - This regex only matches variable assignments where the identifier is explicitly named `key`, `secret`, `password`, `token`, or `passphrase`.
   - Hardcoded database connection URIs (`postgres://user:pw@host/db`, `mysql://...`, `mongodb+srv://...`), Prisma datasource URLs (`url = "postgresql://..."`), HTTP Bearer tokens (`Bearer eyJ...`), and private key blocks (`BEGIN PRIVATE KEY`) are completely missed and returned in plaintext to the model / client.
2. **Denylist Check Evaluates Requested Path Instead of Canonical Realpath (`pathConfinement.ts:349-365`)**:
   - In `safeReadFile`:
     ```typescript
     if (isDenylistedPath(relPath)) throw ...
     const targetPath = resolve(realRoot, relPath)
     if (isDenylistedPath(targetPath)) throw ...
     if (!existsSync(targetPath)) return null
     const realTarget = realpathSync(targetPath)
     if (!isDescendantOf(realRoot, realTarget)) throw ...
     // isDenylistedPath(realTarget) IS NEVER CALLED!
     ```
   - `isDenylistedPath` is checked only against `relPath` and `targetPath`.
   - If an allowed file or symlink inside the workspace points to a secret file (e.g. `config/app-settings.ts -> .env` or a hard link), `realTarget` is not validated against the secret denylist!
3. **Unescaped Symbol Name in `validateCode` Enables ReDoS (`scanner.ts:893-897`)**:
   - In `parseTypeDeclarationFromDts`:
     ```typescript
     const symbolPattern = new RegExp(
         `((?:\\/\\*\\*[\\s\\S]*?\\*\\/\\s*)?)(?:export\\s+)?(interface|type|class|enum)\\s+${symbolName}\\b([^{;]*)(?:\\{([\\s\\S]*?)\\})?`,
         'm'
     )
     ```
   - `symbolName` is interpolated directly into `new RegExp` without escaping special regex characters.
   - If a file or import contains regex metacharacters or catastrophic backtracking payloads, it throws an unhandled `SyntaxError` or hangs the Node.js event loop with catastrophic backtracking (ReDoS).

---

## 2. Root Cause Analysis

### 2.1. Incomplete Secret Redaction Patterns
Variable name heuristic is insufficient for detecting credentials. Comprehensive pattern matching must include URI protocols (`postgres://`, `mongodb://`, `mysql://`, `redis://`), JWT headers (`Bearer eyJ`), AWS keys (`AKIA...`), and standard authorization headers.

### 2.2. Missing Realpath Denylist Check
Path denylist filtering must occur on both the requested path and the canonicalized `realpathSync` to prevent symlink/hardlink bypasses.

### 2.3. Unescaped Regular Expression Interpolation
Dynamic strings used inside `new RegExp()` must always be escaped using `escapeRegExp(str)`.

---

## 3. Implementation Requirements

1. **Comprehensive Secret Redaction in `inspectProject.ts`**:
   - Add regex patterns for:
     - Database URIs: `(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^:\s]+:[^@\s]+@[^\s'"`]+` -> redact password.
     - Authorization Bearer tokens: `Bearer\s+[A-Za-z0-9\-._~+/]+=*` -> redact token body.
     - Private keys: `-----BEGIN [A-Z ]+ PRIVATE KEY-----[\\s\\S]*?-----END [A-Z ]+ PRIVATE KEY-----`.
     - Generic high-entropy API key patterns.
2. **Enforce Denylist on `realTarget` (`pathConfinement.ts`)**:
   - In `safeReadFile`, add `if (isDenylistedPath(realTarget)) { throw new Error(...) }` immediately after `realpathSync`.
3. **Escape `symbolName` in `scanner.ts`**:
   - Implement `escapeRegExp(s: string): string` and use `new RegExp(..., escapeRegExp(symbolName))`.

---

## 4. Verification & Testing Criteria

- [x] Redaction test: Inspect a file containing `const dbUrl = "postgres://admin:SuperSecret123@db.prod.com/app"`. Verify the output displays `postgres://admin:<redacted>@db.prod.com/app`.
- [x] Denylist test: Create a symlink `link-to-env` pointing to `.env`. Verify calling `safeReadFile` on `link-to-env` throws `Security Error`.
- [x] ReDoS test: Call `parseTypeDeclarationFromDts` with a malicious regex symbol name like `([a-zA-Z]+)*$`. Verify no catastrophic backtracking or syntax errors occur.
- [x] Run test suite: `npm run ai:test`.

