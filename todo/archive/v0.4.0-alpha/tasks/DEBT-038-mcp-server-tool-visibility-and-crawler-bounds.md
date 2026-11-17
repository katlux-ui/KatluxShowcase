# DEBT-038: Katlux MCP Server Hygiene: Hidden MCP Tools in `ListToolsRequestSchema`, Package.json Mutation in `create_preset`, Crawler Time/Count Bounds, and Untrusted Output Tagging

| Metadata | Details |
| :--- | :--- |
| **Status** | `Closed` |
| **Priority** | `P2` (Protocol Compliance, Tool Visibility & Safe Defaults) |
| **Package** | `@katlux/mcp` |
| **Subsystem** | MCP Server Infrastructure (`index.ts`, `createPreset.ts`, `scanner.ts`) |
| **Affected Files** | `packages/katlux-mcp/src/index.ts`<br>`packages/katlux-mcp/src/tools/createPreset.ts`<br>`packages/katlux-mcp/src/introspection/scanner.ts` |
| **Target Milestone** | `v0.4.0-alpha` |

---

## 1. Problem Statement & Context

Audit of `@katlux/mcp` protocol implementation and preset generation identified several usability and compliance debts:

1. **12 Out of 17 Implemented Tools Are Hidden from `ListToolsRequestSchema` (`index.ts:65-375`)**:
   - `index.ts` handles 17 tools in `CallToolRequestSchema`, but `ListToolsRequestSchema` only returns 5 consolidated tools (`katlux_query`, `katlux_scaffold`, `katlux_validate_code`, `katlux_batch`, `katlux_inspect_project`).
   - 12 tools—including write-capable tools like `katlux_create_preset` and `katlux_scaffold_preset_component`—are omitted from the tools list.
   - MCP clients that rely on `tools/list` to discover capabilities and request per-tool user permissions cannot surface or prompt confirmation for these hidden tools.
2. **`createPreset` Mutates `package.json` with POSIX-Specific Scripts and Corrupts Indentation (`createPreset.ts:150-152`)**:
   - In `createPresetEngine`:
     ```typescript
     pkg.scripts['ai:check'] = "vue-tsc --noEmit --pretty false | grep -E 'error TS' | head -n 15"
     writeFileSync(pkgJsonPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8')
     ```
   - Automatically modifying `package.json` without asking the user is intrusive.
   - The inserted command relies on `grep` and `head`, which fail on Windows `cmd.exe` / PowerShell.
   - Using `JSON.stringify(..., null, 2)` destroys existing tab-based or non-standard indentation across `package.json`.
3. **Workspace File Crawler Lacks Timeout and Maximum File Count Limits (`scanner.ts:680-720`)**:
   - In large monorepos or repositories with deep nested directories, `walkProjectWorkspace` has no upper bound on traversal time or total file count, risking extended crawler runs.
4. **Untrusted Workspace Content Framing**:
   - Source code returned by `katlux_inspect_project` does not include MCP untrusted content annotations, making it harder for host agents to distinguish tool-generated metadata from user repository content.

---

## 2. Implementation Requirements

1. **Tool Visibility & Deprecation Alignment (`index.ts`)**:
   - Either officially deprecate the 12 legacy tools and route all requests strictly through `katlux_query` / `katlux_scaffold`, or register all callable tools in `ListToolsRequestSchema` with clear descriptions and permission tags.
2. **Safe `package.json` Handling in `createPreset.ts`**:
   - Make script injection opt-in via a flag (e.g. `addScripts: boolean = false`).
   - Use cross-platform npm commands instead of POSIX `grep | head`.
   - Preserve existing indentation formatting when writing JSON files.
3. **Add Crawler Limits (`scanner.ts`)**:
   - Add configurable `maxFiles: number` (default 20,000) and `timeoutMs: number` (default 30,000ms) to `walkProjectWorkspace`.
4. **Untrusted Content Framing**:
   - Mark source file contents returned by tools with untrusted content headers or standard MCP content delimiters.

---

## 3. Verification & Testing Criteria

- [x] Verify `tools/list` returns all callable tools or that hidden legacy tools are gracefully migrated.
- [x] Test `createPreset` with `previewOnly: false`: verify `package.json` is not mutated without explicit confirmation and indentation is preserved.
- [x] Test crawler safety: verify `walkProjectWorkspace` respects `maxFiles` limit and terminates cleanly.
- [x] Run test suite: `npm run ai:test -- packages/katlux-mcp` (all 10 test files / 316 tests passed) and `npm run ai:check` (0 errors across all 4 monorepo targets).

