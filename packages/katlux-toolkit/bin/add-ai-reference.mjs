#!/usr/bin/env node
/**
 * katlux-add-ref
 * Downloads Katlux AI skill files from the official showcase and installs them
 * into the current project. Safe to re-run at any time to update to the latest.
 *
 * What it does:
 *   1. Installs .agents/skills/KATLUX_INDEX.md   (always overwritten, auto-maintained)
 *   2. Installs .agents/skills/katlux-[skill]/SKILL.md and all atomic specs under components/ & providers/
 *   3. Scaffolds AGENTS.md                        (created once, never overwritten)
 *   4. Scaffolds .agents/rules/rules.md           (created once, never overwritten)
 *   5. Auto-configures MCP server for Antigravity, Cursor, and VS Code
 *
 * Usage:
 *   npx @katlux/toolkit katlux-add-ref
 */

import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'fs'
import { resolve, join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const BASE_URL = process.env.KATLUX_REF_URL || 'https://katlux.dev/ai-reference'

// Local packaged skills directory inside @katlux/toolkit
const packagedSkillsDir = resolve(__dirname, '../dist/skills')
const hasPackagedSkills = existsSync(join(packagedSkillsDir, 'KATLUX_INDEX.md'))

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

function copyDirRecursive(src, dest) {
	if (!existsSync(dest)) mkdirSync(dest, { recursive: true })
	const entries = readdirSync(src, { withFileTypes: true })
	let count = 0
	for (const entry of entries) {
		const srcPath = join(src, entry.name)
		const destPath = join(dest, entry.name)
		if (entry.isDirectory()) {
			count += copyDirRecursive(srcPath, destPath)
		} else if (entry.name.endsWith('.md')) {
			writeFileSync(destPath, readFileSync(srcPath, 'utf-8'), 'utf-8')
			count++
		}
	}
	return count
}

// ── Start ────────────────────────────────────────────────────────────────────
console.log()
log(CYAN, '[katlux-add-ref]', `Installing Katlux AI skill files...`)
console.log()

const projectRoot = process.cwd()
const agentsDir = resolve(projectRoot, '.agents')
const skillsDir = resolve(agentsDir, 'skills')
const rulesDir = resolve(agentsDir, 'rules')

// Ensure base directories exist
if (!existsSync(skillsDir)) mkdirSync(skillsDir, { recursive: true })
if (!existsSync(rulesDir)) mkdirSync(rulesDir, { recursive: true })

let installedFilesCount = 0
let bundleInstalled = false

// Check if user explicitly asked for remote fetch
const forceRemote = process.argv.includes('--remote') || process.env.KATLUX_FORCE_REMOTE === 'true'

// ── 1. Priority: Local packaged skills (strictly version-matched to installed @katlux/toolkit, offline, instant) ──
if (hasPackagedSkills && !forceRemote) {
	process.stdout.write(`  ${DIM}Installing version-matched skills from @katlux/toolkit package...${RESET}`)
	installedFilesCount = copyDirRecursive(packagedSkillsDir, skillsDir)
	process.stdout.write(` ${GREEN}✔ (${installedFilesCount} files)${RESET}\n`)
	bundleInstalled = true
}

// ── 2. Fallback / Forced Remote: Fetch remote skills bundle from showcase ──
if (!bundleInstalled) {
	process.stdout.write(`  ${DIM}Fetching skills bundle from ${BASE_URL}/bundle...${RESET}`)
	try {
		const res = await fetch(`${BASE_URL}/bundle`)
		if (res.ok) {
			const bundle = await res.json()
			if (bundle.files && typeof bundle.files === 'object') {
				for (const [relPath, content] of Object.entries(bundle.files)) {
					const destPath = join(skillsDir, relPath)
					const fileDir = dirname(destPath)
					if (!existsSync(fileDir)) mkdirSync(fileDir, { recursive: true })
					writeFileSync(destPath, content, 'utf-8')
					installedFilesCount++
				}
				process.stdout.write(` ${GREEN}✔ (${installedFilesCount} files)${RESET}\n`)
				bundleInstalled = true
			}
		} else {
			process.stdout.write(` ${YELLOW}HTTP ${res.status}${RESET}\n`)
		}
	} catch {
		process.stdout.write(` ${YELLOW}remote unavailable${RESET}\n`)
	}
}

// ── 3. Fallback: Legacy individual HTTP fetch ────────────────────────────
if (!bundleInstalled) {
	log(YELLOW, '  fallback', `Fetching individual skills from ${BASE_URL}...`)
	try {
		const indexContent = await fetchText(BASE_URL).catch(() => fetchText(`${BASE_URL}/index`))
		writeFileSync(join(skillsDir, 'KATLUX_INDEX.md'), indexContent, 'utf-8')
		installedFilesCount++
	} catch (err) {
		log(RED, '[katlux-add-ref] ✖', `Failed to fetch index: ${err.message}`)
		process.exit(1)
	}

	const SKILLS = ['katlux-config', 'katlux-components', 'katlux-providers', 'katlux-presets', 'katlux-tokens']
	for (const skill of SKILLS) {
		try {
			const content = await fetchText(`${BASE_URL}/${skill}`)
			const skillDir = join(skillsDir, skill)
			if (!existsSync(skillDir)) mkdirSync(skillDir, { recursive: true })
			writeFileSync(join(skillDir, 'SKILL.md'), content, 'utf-8')
			installedFilesCount++
		} catch (err) {
			log(RED, '[katlux-add-ref] ✖', `Failed to fetch ${skill}: ${err.message}`)
		}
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

// ── 6. Inject AI-Condensed Typechecker Script (`npm run ai:check`) ─────────────
const pkgJsonPath = resolve(projectRoot, 'package.json')
if (existsSync(pkgJsonPath)) {
	try {
		const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'))
		if (!pkg.scripts) pkg.scripts = {}
		if (!pkg.scripts['ai:check']) {
			pkg.scripts['ai:check'] = "vue-tsc --noEmit --pretty false | grep -E 'error TS' | head -n 15"
			writeFileSync(pkgJsonPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8')
			log(GREEN, '  injected', 'package.json "ai:check" script (token-efficient typechecker)')
		}
	} catch {
		// Ignore package.json read/parse errors
	}
}

// ── Done ─────────────────────────────────────────────────────────────────────
console.log()
log(GREEN, '[katlux-add-ref] ✔', `Done! ${installedFilesCount} skill files (including atomic components & providers) + index installed and MCP server configured.`)
console.log()
console.log(`  ${CYAN}Skills:${RESET} .agents/skills/katlux-*/SKILL.md`)
console.log(`  ${CYAN}Components:${RESET} .agents/skills/katlux-components/components/*.md (46 atomic specs)`)
console.log(`  ${CYAN}Providers:${RESET}  .agents/skills/katlux-providers/providers/*.md (18 atomic specs)`)
console.log(`  ${CYAN}Index:${RESET}  .agents/skills/KATLUX_INDEX.md  ${DIM}(auto-updated each run)${RESET}`)
console.log(`  ${CYAN}MCP:${RESET}    @katlux/mcp server ready on stdio`)
console.log()
console.log(`  ${YELLOW}Next:${RESET} Add your project-specific rules to ${CYAN}.agents/rules/rules.md${RESET}`)
console.log(`  ${YELLOW}💡 AI Token Tip:${RESET} When AI pairing, use compact test reporters (e.g. Vitest ${CYAN}--reporter=agent${RESET}, Jest ${CYAN}--reporters=summary${RESET}) or git-changed flags (${CYAN}-o${RESET} / ${CYAN}--changed${RESET}) to prevent log noise and save context tokens.`)
console.log()
console.log(`  Re-run any time to update to the latest version:`)
console.log(`  ${CYAN}npx @katlux/toolkit katlux-add-ref${RESET}`)
console.log()
