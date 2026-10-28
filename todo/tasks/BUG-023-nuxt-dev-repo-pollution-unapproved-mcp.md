# [BUG-023] Nuxt Dev Module Unprompted Repository File Injections & Outdated MCP Registration

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical / Supply Chain / Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` / Nuxt Module (`src/module.ts`), CLI (`bin/`), Showcase docs
- **Related Files**:
  - `packages/katlux-toolkit/src/module.ts` (`autoAiReference` option, `syncAiReference()` L319-L475)
  - `packages/katlux-toolkit/bin/add-ai-reference.mjs` (deprecated wrapper)
  - `packages/katlux-toolkit/bin/ai-init.mjs` (`katlux-ai-init` CLI implementation)
  - `packages/katlux-toolkit/bin/cli.mjs`, `packages/katlux-toolkit/package.json` (`bin` entries)
  - `apps/showcase/pages/home/install.vue` (AI Assistant Integration & MCP section)
  - `apps/showcase/pages/index.vue`, `README.md`
  - `apps/showcase/server/routes/ai-reference/index.ts`, `apps/showcase/server/routes/ai-reference/bundle.ts`
  - `tests/toolkit/ai-init.test.ts`
- **Assignee**: AI Agent

---

## Background / Intent

Auto-copying Katlux skill files into the consumer repo on `nuxt dev` was **intentional**: it makes AI assistants produce correct Katlux code out of the box. That value should be kept.

The problem is that the dev hook goes far beyond copying skills. It silently modifies tracked files, IDE configs, and `package.json`, and registers an unpinned remote executable in IDE configs. A well-behaved Nuxt module should only write to git-ignored folders (e.g. `.nuxt/`) unless the developer explicitly asks for more.

---

## Description

When `@katlux/toolkit` is added to a Nuxt application and `nuxt dev` runs, `syncAiReference()` (enabled by default via `autoAiReference: true`, undocumented) performs the following without prompting:

1. Copies ~80 Markdown files into `<consumer-root>/.agents/skills/` and **overwrites** any local edits to those files whenever the package version changes.
2. Scaffolds `AGENTS.md` and `.agents/rules/rules.md` (only if missing).
3. Writes `{ "command": "npx", "args": ["-y", "@katlux/mcp"] }` into `.agents/mcp_config.json` and, if the directories exist, `.cursor/mcp.json` and `.vscode/mcp.json`.
4. **Data loss**: if `JSON.parse` fails, the config is replaced with `{}` + the Katlux entry, deleting all other user-configured MCP servers. VS Code `mcp.json` permits comments (JSONC), so even valid files can trigger this.
5. **Wrong schema for VS Code**: VS Code `.vscode/mcp.json` uses `"servers"` (NOT `"mcpServers"`) and requires `"type": "stdio"`. The current implementation wrote `"mcpServers"` without `"type"`, so VS Code silently ignored it.
6. **Supply chain**: unpinned `npx -y @katlux/mcp` means the IDE downloads and executes whatever `latest` points to on every startup. `latest` currently points to an obsolete `0.1.0-alpha.2`, which also pulls the whole toolkit bundle.
7. Injects an `ai:check` script into the consumer `package.json`. Re-serializing with `JSON.stringify(..., 2)` can reformat the file (diff noise), and the script uses `grep`/`head`, which are not portable to Windows.

The explicit `katlux-add-ref` CLI (`bin/add-ai-reference.mjs`) shares the same destructive MCP merge (L196-L208), unconditional `.cursor`/`.vscode` writes, and `package.json` injection.

---

## Agreed Direction

Split the behavior into two tiers.

### Tier 1 — Automatic on `nuxt dev` (default ON, scoped & documented)
Only skill syncing remains automatic.

### Tier 2 — Explicit opt-in command: `katlux-ai-init`
Everything that touches IDE config, MCP registration, or `package.json` moves out of the dev hook and into an explicit CLI command:

```bash
npx @katlux/toolkit katlux-ai-init
```

`katlux-ai-init` replaces `katlux-add-ref`. Keep `katlux-add-ref` (and `add-ref`) as a deprecated alias that prints a deprecation notice and forwards to `katlux-ai-init`.

---

## Acceptance Criteria

### 1. Scoped Skill Auto-Sync (dev hook)
- `autoAiReference` stays **`true` by default**, but the dev hook only syncs skill Markdown files.
- Skills are written to a Katlux-owned namespace, e.g. `.agents/skills/katlux/` (or the existing `katlux-*` prefixed folders only). Never write outside that namespace.
- **Never overwrite user-edited files**: track a content hash per synced file (e.g. in `.katlux-version` / a manifest). If the on-disk hash differs from the last-synced hash, skip that file and log a warning.
- Do **not** scaffold `AGENTS.md` / `rules.md` from the dev hook. Move this to `katlux-ai-init`.
- On first sync, print one clear log line explaining what was written and how to disable it:
  `[Katlux] Synced N AI skill files to .agents/skills/katlux/ — disable with katlux: { autoAiReference: false }`
- Continue to skip syncing inside the Katlux monorepo.

### 2. Remove Side Effects From the Dev Hook
- `module.ts` must **never** write to `.cursor/`, `.vscode/`, `.agents/mcp_config.json`, or `package.json`.

### 3. `katlux-ai-init` Command (explicit, opt-in)
- Installs/updates skills (same scoped + hash-protected logic as Tier 1).
- Scaffolds `AGENTS.md` and `.agents/rules/rules.md` only if missing (current behavior).
- Registers the Katlux MCP server:
  - Always for `.agents/mcp_config.json`.
  - Use the verified schema per target:
    - **Cursor (`.cursor/mcp.json`) & Antigravity (`.agents/mcp_config.json`)**:
      ```json
      { "mcpServers": { "katlux": { "command": "npx", "args": ["-y", "@katlux/mcp@<version>"] } } }
      ```
    - **VS Code (`.vscode/mcp.json`)**:
      ```json
      { "servers": { "katlux": { "type": "stdio", "command": "npx", "args": ["-y", "@katlux/mcp@<version>"] } } }
      ```
- **Non-destructive merge**: preserve all existing entries. Support JSONC (comments / trailing commas) when reading. If parsing still fails, print a warning with the manual snippet and **leave the file untouched**.
- **Pinned version**: write `["-y", "@katlux/mcp@<exact-version>"]` matching the installed toolkit's compatible MCP version, never unpinned.
- `ai:check` script injection only via an explicit flag (`--scripts`), and preserve the original `package.json` indentation. Use a cross-platform script (no `grep`/`head`).
- `--dry-run` flag lists every file that would be created/modified without writing.
- Print a final summary of exactly which files were created, updated, or skipped.

### 4. MCP Release & Tag Consistency
- Publish `@katlux/mcp` with matching release tags; fix the `latest` dist-tag so it no longer points to `0.1.0-alpha.2`.
- Add a release check (CI or publish script) that fails if `@katlux/mcp` and `@katlux/toolkit` tags diverge.

### 5. Documentation — `katlux-ai-init` Page
- Update `apps/showcase/pages/home/install.vue` "AI Assistant Integration & MCP Server" section:
  - Replace `katlux-add-ref` with `npx @katlux/toolkit katlux-ai-init`.
  - Remove "Zero Manual Config … automatically writes `.cursor/mcp.json`, `.vscode/mcp.json`" claims.
  - Document the two tiers: what happens automatically on `nuxt dev` vs. what `katlux-ai-init` does.
  - Document all flags (`--cursor`, `--vscode`, `--all`, `--scripts`, `--dry-run`) and the deprecated `katlux-add-ref` alias.
  - Update manual MCP snippets (Cursor, Claude Desktop, VS Code) to use the pinned `@katlux/mcp@<version>`, and the correct VS Code `servers` schema.
- Document the `autoAiReference` module option (default, scope, how to disable) in the module options reference.
- Update `apps/showcase/pages/index.vue` (L38) quick-install text and `README.md` (L59).
- Update `bin/cli.mjs` help output and the `package.json` `bin` entries (`katlux-ai-init` + alias).
- Update the `auto-generated by katlux-add-ref` notes in `apps/showcase/server/routes/ai-reference/index.ts` and `bundle.ts`.

### 6. Tests
- Dev hook: writes only into the skills namespace; never touches `.cursor`, `.vscode`, `mcp_config.json`, or `package.json`.
- Dev hook: a user-edited skill file is not overwritten on version bump.
- `katlux-ai-init`: existing MCP entries preserved; JSONC config merged correctly; unparseable config left byte-identical with a warning.
- `katlux-ai-init`: `.cursor`/`.vscode` untouched without the corresponding flag; `--dry-run` writes nothing.
- `katlux-ai-init`: MCP args contain a pinned version.
- `katlux-add-ref` alias forwards to `katlux-ai-init` and prints a deprecation notice.
