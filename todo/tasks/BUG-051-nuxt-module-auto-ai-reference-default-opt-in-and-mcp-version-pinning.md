# [BUG-051] Supply Chain & Repo Hygiene: Default `autoAiReference` to `false` in `@katlux/toolkit` Nuxt Module & Pin `@katlux/mcp` Version in CLI

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (High / Supply Chain & DX)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/mcp`
- **Related Files**:
  - `packages/katlux-toolkit/src/module.ts`
  - `packages/katlux-toolkit/bin/cli.mjs`
  - `packages/katlux-toolkit/bin/ai-init.mjs`
  - `packages/katlux-mcp/package.json`
  - `.agents/skills/katlux-config/SKILL.md`
- **Assignee**: Unassigned

---

## 1. Problem Statement & Root Cause

In `[BUG-023]`, automatic IDE MCP registration (`.cursor/mcp.json`, `.vscode/mcp.json`, `.agents/mcp_config.json`) and root `AGENTS.md` / `.agents/rules/rules.md` creation were removed from `packages/katlux-toolkit/src/module.ts` and moved into the explicit `npx @katlux/toolkit ai-init` CLI (`bin/ai-init.mjs`).

However, two items from the supply-chain audit finding remain open:

1. **`autoAiReference` Still Defaults to `true` in `packages/katlux-toolkit/src/module.ts` (`L17-L19`)**:
   - Currently:
     ```ts
     defaults: {
     	autoAiReference: true
     },
     ```
   - When an external consumer installs `@katlux/toolkit` and runs `nuxt dev`, `module.ts` (`L331-L342`) still automatically writes ~80 Markdown files plus `.katlux-manifest.json` and `.katlux-version` into `<project>/.agents/skills/` without asking or requiring opt-in.
   - Per the audit remediation requirement (*"varsayılanı `false` yap ya da bir kez sor"*), writing files into a consumer's working tree during `nuxt dev` must be opt-in (`autoAiReference: false` by default) or explicitly initialized via `npx @katlux/toolkit ai-init`.

2. **Unpinned `npx -y @katlux/mcp` in `packages/katlux-toolkit/bin/cli.mjs` (`L80`) & npm `latest` Dist-Tag**:
   - While `bin/ai-init.mjs` (`L132, L143`) was updated to pin `@katlux/mcp@${mcpVersion}`, `bin/cli.mjs` (`L80`) still runs:
     ```js
     const child = spawn(npxCmd, ['-y', '@katlux/mcp', ...args.slice(1)], { stdio: 'inherit' })
     ```
   - Without a pinned version (`@katlux/mcp@<version>`), `npx -y @katlux/mcp` resolves the `latest` dist-tag on npm, which if left on an older alpha tag (e.g., `0.1.0-alpha.2`) pulls an outdated 7-tool build and its legacy dependency tree.

---

## 2. Proposed Solution

1. **Default `autoAiReference` to `false` in `packages/katlux-toolkit/src/module.ts`**:
   - Change `defaults: { autoAiReference: false }` in `packages/katlux-toolkit/src/module.ts` (`L18`) and check `if (nuxt.options.dev && options.autoAiReference === true)` at `L331`.
   - Update `.agents/skills/katlux-config/SKILL.md` to document that `autoAiReference` defaults to `false` and can be enabled via `katluxToolkit: { autoAiReference: true }` in `nuxt.config.ts` or run on-demand via `npx @katlux/toolkit ai-init`.
2. **Pin `@katlux/mcp@<version>` in `packages/katlux-toolkit/bin/cli.mjs`**:
   - Resolve the matching `@katlux/mcp` version from `package.json` (using the same version resolution helper as `bin/ai-init.mjs`) and invoke `npx -y @katlux/mcp@${mcpVersion}` in `bin/cli.mjs`.
3. **Ensure npm `latest` Dist-Tag Alignment**:
   - Document and/or add a release script check ensuring `@katlux/mcp`'s `latest` dist-tag on npm points to the current release version (`npm dist-tag add @katlux/mcp@<version> latest`).

---

## 3. Acceptance Criteria

- [x] `autoAiReference` defaults to `false` in `packages/katlux-toolkit/src/module.ts`; running `nuxt dev` in a consumer project with default config writes **zero** files to the consumer repository.
- [x] Setting `katluxToolkit: { autoAiReference: true }` in `nuxt.config.ts` or running `npx @katlux/toolkit ai-init` syncs the `.agents/skills/katlux-*` reference files as expected.
- [x] `packages/katlux-toolkit/bin/cli.mjs` pins `@katlux/mcp@${mcpVersion}` when spawning `npx`.
- [x] `.agents/skills/katlux-config/SKILL.md` and unit tests for `module.ts` reflect the `autoAiReference: false` default.

