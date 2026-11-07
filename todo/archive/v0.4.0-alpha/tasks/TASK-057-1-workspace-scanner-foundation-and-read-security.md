# [TASK-057-1] Read-Only Workspace Scanner Foundation, Read Confinement & Secret Denylist

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High / Security & Foundation)`
- **Parent Epic**: `[TASK-057]` (file:///home/cagatay/Desktop/projects/KatluxShowcase/todo/tasks/TASK-057-mcp-project-introspection-epic.md)
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/mcp` (`src/utils/pathConfinement.ts`, new `src/introspection/scanner.ts`, `src/introspection/cache.ts`, `src/introspection/redact.ts`)
- **Assignee**: Unassigned

---

## 1. Problem

Every introspection scope (TASK-057-3 … 057-6) and the `filePath` mode of `katlux_validate_code` (TASK-057-4) need one shared, safe way to walk and read a consumer project. The current confinement helper is not strict enough for a tool that reads a **whole project tree**:

- [`assertSafeWorkspace`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/utils/pathConfinement.ts#L52-L82) rule 3 accepts **any directory containing a `package.json`** (`isKatluxWorkspace`, L33-L41). For a read-only crawler, that effectively allows reading almost any JS project on the machine.
- It validates only the root `cwd`. It does not check individual files. A symlink inside the project can point outside it (e.g. to `~/.ssh` or another repo).
- Nothing stops secrets (`.env`, private keys, credential JSON, DB dumps) from being read and echoed into the AI context.

---

## 2. Deliverables

### 2.1 Stricter inspection root: `assertInspectableRoot(cwd)`
- Runs `assertSafeWorkspace(cwd)` first, then additionally requires **project signals**:
  - `nuxt.config.{ts,js,mjs}` at root or inside workspace `apps/*/nuxt.config.{ts,js,mjs}` (supporting monorepos like `KatluxShowcase` itself), **or**
  - a `package.json` whose `dependencies` / `devDependencies` include `vue`, `nuxt`, `vue-tsc`, or any `@katlux/*` package (or `"workspaces"` containing Nuxt/Vue/Katlux packages).
- Rejects filesystem roots, the user's home directory itself, and directories without such signals. Error messages are explicit.

### 2.2 Per-file read confinement: `safeReadFile(root, relPath)`
- Resolves `realpath` of both root and target, then requires `isDescendantOf(realRoot, realTarget)`. This rejects **symlink escapes**.
- Enforces a max file size (default 512 KB). Oversized files are skipped and counted in index stats; their content is not truncated into the output.
- Binary detection: files with NUL bytes in the first 8 KB are skipped.

### 2.3 Non-overridable secret denylist
Never read. Not configurable via tool arguments:
- `.env`, `.env.*` (allow-listing `.env.example` is **not** permitted either; it is too often filled with real values)
- `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.keystore`, `*.jks`, `id_rsa*`, `id_ed25519*`
- `credentials*.json`, `service-account*.json`, `secrets.*`, `.npmrc`, `.netrc`
- `*.sqlite`, `*.sqlite3`, `*.db`, `*.dump`, `*.bak`, `*dump*.sql`

### 2.4 Directory exclusions, `.gitignore` & Project-Source Allowlist
- **Never walk `node_modules/` during workspace scans (Lazy On-Demand `.d.ts` & `@deprecated` Lookup Only)**:
  - During workspace traversal, `node_modules/` is **100% excluded** (never walked).
  - Provide a dedicated helper `resolveExternalTypeDeclaration(root, packageName, symbolName)` that is called **lazily on demand** only when a project file imports `symbolName` from `packageName` and uses it in a provider/component or `target` query. It resolves `node_modules/<packageName>/package.json` → `"types"` / `"typings"` (or `.prisma/client/index.d.ts`), reads that single `.d.ts` file via `safeReadFile` (max 1 MB), extracts only `symbolName` **along with any JSDoc `@deprecated <reason>` tags** on the symbol or its fields/methods, and caches the extracted symbol in RAM.
- **Always excluded directories (never walked)**: `node_modules/`, `.nuxt/`, `.output/`, `dist/`, `build/`, `.git/`, `coverage/`, `.vercel/`, `.netlify/`, `.cache/`.
- **Respect `.gitignore`**: Respect root and nested `.gitignore` rules so git-ignored files and folders are never walked or indexed.
- **Strict project-source extension allowlist**: Only index actual project source files relevant to introspection:
  - Code, templates & styles: `.vue`, `.ts`, `.js`, `.mjs`, `.scss`, `.css`
  - Database & schema: `.sql`, `.prisma`
  - Project tasks/context (if `todo/` exists): `todo/**/*.md` (header metadata & file/component references only)
  - Root/workspace config manifests: `package.json`, `nuxt.config.{ts,js,mjs}`, `app.config.{ts,js,mjs}`
  - Lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`), source maps (`*.map`), general docs, and static assets (`*.png`, `*.svg`, `*.woff2`, etc.) are never indexed.
- **No arbitrary file-count cutoff**: Because `node_modules`, `.gitignore` paths, secrets, and non-code assets are excluded upfront and each `IFileRecord` stores only ~1–2 KB of extracted metadata in RAM, **100% of eligible project source files are indexed** (no 5,000-file drop limit and no runtime abort timer).

### 2.5 Strictly RAM-Only Index, Bidirectional Graph, Delta Sync & IDE Startup Pre-Warm
- **Strictly RAM-only (no disk cache)**: Do **not** write cache files to `.nuxt/`, `node_modules/.cache`, or anywhere on disk. All state lives exclusively in the MCP Node.js process memory (`Map<string, IWorkspaceIndex>` keyed by resolved `realRoot`).
- **Two-layer in-memory structure (AST/Syntax + Bidirectional Dependency Graph, no `tsc` TypeChecker)**:
  1. **Layer 1 — Per-File Fact Map (`files: Map<string, IFileRecord>`)**: Stores `mtimeMs`, `size`, `imports` (resolved relative + `~`/`@` alias paths and `import { X as Y }` aliases), `exports`, and compact extracted facts (pages/components, `<style>` classes & `--k-*` tokens, providers, route metadata, SQL/ORM/NoSQL, classes/types). Never retain raw source code strings or compiler AST objects in RAM after extraction.
  2. **Layer 2 — Derived Bidirectional Dependency & Cross-Stack Graph (`graph: IProjectGraph`)**:
     - **Unique Symbol Keys (`${relPath}#${symbolName}`)**: Every class, interface, component, provider, or function is keyed by its file path + symbol name (never a global flat name map), preventing collisions when two files define classes/types with the same name.
     - **Import-Graph Disambiguation**: Cross-file references follow explicit `import` edges in the dependency graph (`resolved`). If an auto-imported (un-imported) name matches multiple exported classes/types/components across the workspace, all candidates are retained and labelled `inferred` / `ambiguous` rather than overwriting each other.
     - **Bidirectional (Vice-Versa) Cross-Stack Edges (`uses` ↔ `usedBy`)**: Every edge is indexed in **both directions** so queries work top-down or bottom-up across:
       - `Page <-> Project Custom Component <-> Katlux K* Component`
       - `Page / Component <-> Provider / Composable <-> API Route <-> Service / Class <-> Database Object (SQL Table / ORM Model / NoSQL Collection)`
       - `Page / Component <-> Styling (<style> block, .scss/.css file, CSS classes, --k-* tokens, Preset overrides)`
       - `Class / Interface / Type <-> Pages, Components, Providers, Services & API Routes`
       - `File / Component <-> todo/ Task IDs (TASK-xxx, BUG-xxx, DEBT-xxx)`
- **Background pre-warm on IDE start**: In [`startServer()`](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/index.ts#L604-L611), after `await server.connect(transport)`, schedule a non-blocking background scan (yielding via `setImmediate` every ~50 files so stdio requests are never blocked) if `process.cwd()` passes `assertInspectableRoot`.
- **Fast delta sync on tool call**: On every `katlux_inspect_project` call, walk the workspace and compare `(mtimeMs, size)` against `files.get(relPath)`:
  - **Unchanged**: skip (`0 ms` parse).
  - **Modified or added**: read and re-parse into `files.set(relPath, record)`.
  - **Deleted**: remove any `files` key not seen during the walk.
  - **Conditional graph rebuild**: rebuild Layer 2 (`graph`) in RAM (~1–2 ms) **only** if `reparsed > 0 || deleted > 0`; otherwise reuse the existing graph immediately.
- **Memory & Diagnostics Tracking (`IWorkspaceIndexStats`)**:
  - Track timing (`coldMs`, `warmMs`, `prewarmedAt`, `lastSyncedAt`, `syncCount`).
  - Track file counts (`filesIndexed`, `cached`, `reparsed`, `deleted`, and `skipped` broken down by `.gitignore`, `denylist`, `binary`, `oversized`, and by file extension `.vue`, `.ts`/`.js`, `.scss`/`.css`, `.sql`/`.prisma`, `todo/*.md`).
  - Track RAM usage: estimated byte size of Layer 1 (`filesBytes`), Layer 2 (`graphBytes`), lazy `.d.ts` cache (`externalTypesBytes`), and Node.js process memory (`process.memoryUsage()` → `heapUsed`, `heapTotal`, `rss`).
  - Expose via both `katlux_inspect_project({ scope: 'stats' })` (TASK-057-3) and CLI flag `npx @katlux/mcp --stats` (`npm run ai:mcp:stats`).

### 2.6 Redaction utility: `redact.ts`
Shared helpers used by later tasks:
- `redactProviderOptions(obj)`: always replaces values of `key`, `passphrase`, `secret`, `token`, `password`, `apiKey`, `privateKey` (case-insensitive, nested) with `<redacted>`.
- `identifiersOnly(sql)`: strips string literals, numeric literals in `VALUES (...)`, and comments from SQL before extraction (used by TASK-057-5).

---

## 3. Open Decision (Record Outcome in This Task)

Rule 3 of `assertSafeWorkspace` is also used by the **write** tools (`katlux_create_preset`, `katlux_scaffold_preset_component` with `writeToDisk`). Decide whether to tighten it globally to the same project signals as §2.1.

**Outcome & Decision**:
- Kept `assertSafeWorkspace` as the baseline containment check for write tools (`katlux_create_preset`, `katlux_scaffold_preset_component`), while introducing `assertInspectableRoot` as the dedicated, stricter gate for workspace scanning and project introspection.
- **Rationale**: Write tools need to scaffold files into empty folders or newly initialized packages (such as presets in `packages/*` or ephemeral scratchpads in `tmpdir()`), whereas workspace inspection crawls entire directory trees and must be strictly confined to genuine Vue/Nuxt/Katlux codebases to avoid indexing arbitrary system folders or user home directories.

---

## 4. Acceptance Criteria

- [x] `assertInspectableRoot` rejects: filesystem root, home directory, a directory with a non-Vue/Nuxt `package.json`; accepts the fixture consumer project.
- [x] `safeReadFile` rejects a symlink inside the fixture that points outside the root (test creates the symlink in `os.tmpdir()`).
- [x] Denylisted files (`.env*`, keys, secrets, DB dumps) are **never opened**. Test spies on `fs` read calls, not just on output content.
- [x] `.gitignore`-matched paths, excluded directories (`node_modules`, `.nuxt`, `.git`, etc.), lockfiles, and non-source extensions are never walked/indexed.
- [x] Strictly RAM-only cache (zero disk writes): unchanged file → cache hit; changed `mtime` **or** `size` → reparse; deleted file → evicted from `files` map and `graph` rebuilt.
- [x] Non-blocking IDE startup pre-warm scheduled after `server.connect(transport)` when `process.cwd()` is an inspectable root.
- [x] `redactProviderOptions` and `identifiersOnly` unit tests (nested keys, mixed case, multi-line SQL strings, `--` and `/* */` comments).
- [x] Open decision in §3 recorded.
- [x] `npm run ai:check` 0 errors; `npm run ai:test` passes.

