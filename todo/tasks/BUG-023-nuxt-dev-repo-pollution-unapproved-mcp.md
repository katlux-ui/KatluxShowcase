# [BUG-023] Nuxt Dev Module Unprompted Repository File Injections & Outdated MCP Registration

- **Status**: `[ ] TODO`
- **Priority**: `P1 (Critical / Supply Chain / Security)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` / Nuxt Module (`src/module.ts`)
- **Related Files**: `packages/katlux-toolkit/src/module.ts:7, 17, 158, 226-297`, `npm dist-tags @katlux/mcp`
- **Assignee**: Unassigned

---

## Description

When `@katlux/toolkit` is added to a Nuxt application and `nuxt dev` runs, the module automatically performs aggressive file modifications in the consumer's repository without prompting or requesting confirmation:
1. Copies ~80 Markdown files into `<consumer-root>/.agents/skills/`.
2. Scaffolds `AGENTS.md` and `.agents/rules/rules.md`.
3. Overwrites `.agents/mcp_config.json` and, if the directories exist, `.cursor/mcp.json` and `.vscode/mcp.json` with:
   ```json
   { "command": "npx", "args": ["-y", "@katlux/mcp"] }
   ```
4. If a malformed JSON file is encountered during parsing, it overwrites the file with `{}` and deletes all entries for other user-configured MCP servers.
5. Injects scripts into the consumer's `package.json` (`ai:check`).
6. Because `latest` dist-tag for `@katlux/mcp` on npm points to an old release (`0.1.0-alpha.2`), Cursor automatically runs `npx -y @katlux/mcp` on subsequent startup without warning, which downloads an obsolete MCP server and the entire toolkit bundle as a dependency.
7. This behavior is enabled by default (`autoAiReference: true`) and is undocumented in the public module options.

---

## Acceptance Criteria

1. **Opt-in / Safe Defaults**:
   - `autoAiReference` must default to `false`.
   - Never write files to `.cursor/` or `.vscode/` directories. Developers must configure their IDE tools voluntarily.
2. **Non-Destructive Config Merging**:
   - If writing MCP config is explicitly requested by the consumer (`katlux: { autoAiReference: true }`), existing MCP entries from other servers must be strictly preserved. Malformed JSON must trigger a warning without wiping file contents.
3. **MCP Release & Tag Consistency**:
   - Ensure `@katlux/mcp` is published with matching release tags, and pin the exact version in the starter documentation rather than unpinned `npx -y @katlux/mcp`.
4. **Documentation**:
   - Document all AI/MCP assistant options in module options reference.
