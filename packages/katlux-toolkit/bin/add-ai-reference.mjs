#!/usr/bin/env node
/**
 * katlux-add-ref
 * Downloads Katlux AI skill files from the official showcase and installs them
 * into the current project. Safe to re-run at any time to update to the latest.
 *
 * What it does:
 *   1. Downloads .agents/skills/KATLUX_INDEX.md   (always overwritten, auto-maintained)
 *   2. Downloads .agents/skills/katlux-[skill]/SKILL.md (always overwritten, auto-maintained)
 *   3. Scaffolds AGENTS.md                        (created once, never overwritten)
 *   4. Scaffolds .agents/rules/rules.md           (created once, never overwritten)
 *
 * Usage:
 *   npx @katlux/toolkit katlux-add-ref
 */

import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs'
import { resolve, join } from 'path'

const BASE_URL = 'https://katlux.dev/ai-reference'

// Skills to download — script is the only place this list lives on the client side.
// The server-generated KATLUX_INDEX.md is the canonical skill routing table for agents.
const SKILLS = [
	'katlux-config',
	'katlux-components',
	'katlux-providers',
	'katlux-presets',
	'katlux-tokens',
]

const RESET = '\x1b[0m'
const GREEN = '\x1b[32m'
const CYAN = '\x1b[36m'
const YELLOW = '\x1b[33m'
const RED = '\x1b[31m'
const BOLD = '\x1b[1m'
const DIM = '\x1b[2m'

function log(color, prefix, message) {
	console.log(`${color}${BOLD}${prefix}${RESET} ${message}`)
}

async function fetchText(url) {
	const response = await fetch(url)
	if (!response.ok) throw new Error(`${response.status} ${response.statusText} — ${url}`)
	return response.text()
}

// ── Start ────────────────────────────────────────────────────────────────────
console.log()
log(CYAN, '[katlux-add-ref]', `Downloading Katlux AI skill files...`)
console.log(`  ${DIM}${BASE_URL}${RESET}`)
console.log()

const projectRoot = process.cwd()
const agentsDir = resolve(projectRoot, '.agents')
const skillsDir = resolve(agentsDir, 'skills')
const rulesDir = resolve(agentsDir, 'rules')

// Ensure base directories exist
if (!existsSync(skillsDir)) mkdirSync(skillsDir, { recursive: true })
if (!existsSync(rulesDir)) mkdirSync(rulesDir, { recursive: true })

// ── 1. Download KATLUX_INDEX.md (always overwrite) ──────────────────────────
process.stdout.write(`  ${DIM}Fetching index...${RESET}`)
let indexContent
try {
	indexContent = await fetchText(BASE_URL).catch(() => fetchText(`${BASE_URL}/index`))
	process.stdout.write(` ${GREEN}✔${RESET}\n`)
} catch (err) {
	process.stdout.write(` ${RED}✖${RESET}\n`)
	log(RED, '[katlux-add-ref] ✖', `Failed to fetch skill index:`)
	console.log(`  ${err.message}`)
	console.log(`\n  Check your internet connection and try again.`)
	process.exit(1)
}

writeFileSync(join(skillsDir, 'KATLUX_INDEX.md'), indexContent, 'utf-8')
log(GREEN, '  written', '.agents/skills/KATLUX_INDEX.md')
console.log()

// ── 2. Download individual skill files (always overwrite) ────────────────────
for (const skill of SKILLS) {
	try {
		process.stdout.write(`  ${DIM}Fetching ${skill}...${RESET}`)
		const content = await fetchText(`${BASE_URL}/${skill}`)
		process.stdout.write(` ${GREEN}✔${RESET}\n`)

		const skillDir = join(skillsDir, skill)
		if (!existsSync(skillDir)) mkdirSync(skillDir, { recursive: true })
		writeFileSync(join(skillDir, 'SKILL.md'), content, 'utf-8')
	} catch (err) {
		process.stdout.write(` ${RED}✖${RESET}\n`)
		log(RED, '[katlux-add-ref] ✖', `Failed to fetch ${skill}:`)
		console.log(`  ${err.message}`)
		process.exit(1)
	}
}

// ── 3. Scaffold AGENTS.md — created once, never overwritten ─────────────────
// Intentionally minimal: just two stable references that never need updating.
// KATLUX_INDEX.md (downloaded above) is what carries the skill routing table.
console.log()
const agentsMdPath = resolve(projectRoot, 'AGENTS.md')
if (!existsSync(agentsMdPath)) {
	writeFileSync(agentsMdPath, `# Agent Context and Guidelines

This file serves as the main entry point for AI agents to understand the workspace structure and guidelines.

- [Project Rules](.agents/rules/rules.md)
- [Katlux Skills Index](.agents/skills/KATLUX_INDEX.md)
`, 'utf-8')
	log(GREEN, '  created', `AGENTS.md ${DIM}(edit this to add project-specific context)${RESET}`)
} else {
	log(DIM, '  skipped', `AGENTS.md already exists`)
}

// ── 4. Scaffold .agents/rules/rules.md — created once, never overwritten ────
// Users add their own project rules here. Katlux standards live in KATLUX_INDEX.md.
const rulesMdPath = join(rulesDir, 'rules.md')
if (!existsSync(rulesMdPath)) {
	writeFileSync(rulesMdPath, `# Agent Rules

## Project-Specific Rules

<!-- Add your own project rules here. -->
<!-- Example: always use the "users" Pinia store for auth state. -->

## Katlux Code Standards

1. **Template**: Always use **Pug** (\`lang="pug"\`). Use **Tabs** for indentation.
2. **Styling**: Use CSS variables (e.g. \`var(--primary-500)\`, \`var(--border-radius-md)\`). Never hardcode colors or sizes.
3. **Preset Selectors**: Scope CSS rules under \`[data-preset~="preset-name"]\`. Avoid \`!important\`.
4. **Imports**: Use workspace aliases (e.g. \`#toolkit/composables/...\`). Avoid deep relative imports.
5. **i18n**: Use \`t('...')\` for all user-facing strings and ARIA labels.
`, 'utf-8')
	log(GREEN, '  created', `.agents/rules/rules.md ${DIM}(add your project-specific rules here)${RESET}`)
} else {
	log(DIM, '  skipped', `.agents/rules/rules.md already exists`)
}

// ── 5. Auto-configure MCP (Model Context Protocol) ───────────────────────────
// Enables surgical on-demand tool access for Cursor, Antigravity, and VS Code
// with zero manual JSON configuration required from the developer.
const localMcpPath = resolve(projectRoot, 'packages/katlux-mcp/bin/katlux-mcp.mjs')
const isMonorepo = existsSync(localMcpPath)

const KATLUX_MCP_SERVER = isMonorepo
	? { command: 'node', args: ['packages/katlux-mcp/bin/katlux-mcp.mjs'] }
	: { command: 'npx', args: ['-y', '@katlux/mcp'] }

function updateMcpConfigFile(filePath) {
	let config = {}
	if (existsSync(filePath)) {
		try {
			config = JSON.parse(readFileSync(filePath, 'utf-8'))
		} catch {
			config = {}
		}
	}
	if (!config.mcpServers) config.mcpServers = {}
	config.mcpServers.katlux = KATLUX_MCP_SERVER
	writeFileSync(filePath, JSON.stringify(config, null, 2), 'utf-8')
}

// 5a. Antigravity / Agents (.agents/mcp_config.json)
updateMcpConfigFile(join(agentsDir, 'mcp_config.json'))
log(GREEN, '  configured', '.agents/mcp_config.json (Antigravity MCP server enabled)')

// 5b. Cursor (.cursor/mcp.json)
const cursorDir = resolve(projectRoot, '.cursor')
if (existsSync(cursorDir)) {
	updateMcpConfigFile(join(cursorDir, 'mcp.json'))
	log(GREEN, '  configured', '.cursor/mcp.json (Cursor MCP server enabled)')
}

// 5c. VS Code (.vscode/mcp.json)
const vscodeDir = resolve(projectRoot, '.vscode')
if (existsSync(vscodeDir)) {
	updateMcpConfigFile(join(vscodeDir, 'mcp.json'))
	log(GREEN, '  configured', '.vscode/mcp.json (VS Code MCP server enabled)')
}

// ── Done ─────────────────────────────────────────────────────────────────────
console.log()
log(GREEN, '[katlux-add-ref] ✔', `Done! ${SKILLS.length} skill files + index installed and MCP server configured.`)
console.log()
console.log(`  ${CYAN}Skills:${RESET} .agents/skills/katlux-*/SKILL.md`)
console.log(`  ${CYAN}Index:${RESET}  .agents/skills/KATLUX_INDEX.md  ${DIM}(auto-updated each run)${RESET}`)
console.log(`  ${CYAN}MCP:${RESET}    @katlux/mcp server ready on stdio`)
console.log()
console.log(`  ${YELLOW}Next:${RESET} Add your project-specific rules to ${CYAN}.agents/rules/rules.md${RESET}`)
console.log()
console.log(`  Re-run any time to update to the latest version:`)
console.log(`  ${CYAN}npx @katlux/toolkit katlux-add-ref${RESET}`)
console.log()
