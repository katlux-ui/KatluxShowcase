#!/usr/bin/env node
/**
 * @katlux/toolkit katlux-ai-init
 *
 * Configures Katlux AI assistant skills, agent rules, and Model Context Protocol (MCP)
 * servers for your development workspace.
 *
 * What it does:
 *   1. Installs/updates Katlux AI skills in .agents/skills/katlux-* with content-hash protection
 *   2. Scaffolds AGENTS.md and .agents/rules/rules.md (if missing)
 *   3. Configures Katlux MCP server in .agents/mcp_config.json (always)
 *   4. Optionally configures Cursor (.cursor/mcp.json & .cursorignore) with --cursor or --all
 *   5. Optionally configures VS Code (.vscode/mcp.json & .vscode/settings.json) and local AI rules with --vscode or --all
 *   6. Optionally configures local VS Code AI rules (.continuerules, .continue/mcpServers/katlux.yaml, .clinerules, .github/copilot-instructions.md) with --local, --continue, or --cline
 *   7. Optionally adds "ai:check" (and "tasks" when @katlux/mcp-workflow is installed) to package.json with --scripts
 *
 * Usage:
 *   npx @katlux/toolkit@alpha katlux-ai-init [options]
 *
 * Options:
 *   --cursor     Configure Cursor MCP (.cursor/mcp.json)
 *   --vscode     Configure VS Code Copilot MCP (.vscode/mcp.json) and local AI rules
 *   --continue   Configure Continue local AI rules (.continuerules & .continue/mcpServers/katlux.yaml)
 *   --cline      Configure Cline/Roo local AI rules (.clinerules)
 *   --local      Configure all VS Code local AI rules (Continue, Cline, Copilot instructions)
 *   --all        Configure all IDEs (.agents, .cursor, .vscode, and local AI rules)
 *   --scripts    Add "ai:check" (and "tasks": "katlux-tasks" if @katlux/mcp-workflow is installed) to package.json
 *   --dry-run    Display changes without modifying any files
 *   --force      Overwrite local skill and rule files even if locally modified
 *   --help, -h   Show this help message
 */

import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs'
import { resolve, join, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

const RESET = '\x1b[0m'
const GREEN = '\x1b[32m'
const CYAN = '\x1b[36m'
const YELLOW = '\x1b[33m'
const RED = '\x1b[31m'
const BOLD = '\x1b[1m'
const DIM = '\x1b[2m'

export function log(color, prefix, message) {
	console.log(`${color}${BOLD}${prefix}${RESET} ${message}`)
}

export function hashContent(content) {
	return createHash('sha256').update(content, 'utf-8').digest('hex')
}

/**
 * Strips single-line and multi-line comments from JSON string while preserving string literals.
 * Also removes trailing commas before closing braces/brackets.
 */
export function stripJsonComments(jsonString) {
	if (typeof jsonString !== 'string') return ''
	return jsonString
		.replace(/\\"|"(?:\\"|[^"])*"|(\/\/.*|\/\*[\s\S]*?\*\/)/g, (match, group) => group ? '' : match)
		.replace(/,(\s*[}\]])/g, '$1')
}

const CONCRETE_SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/
export const OFFICIAL_MCP_PLUGINS = ['@katlux/mcp-helper', '@katlux/mcp-workflow']

function isConcreteSemver(value) {
	return typeof value === 'string' && CONCRETE_SEMVER_RE.test(value.trim())
}

function escapeRegExp(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Resolves declared or locked version for a Katlux MCP package from consumer
 * package.json/lockfiles without ever reading inside node_modules.
 */
function resolveConsumerPackageVersion(projectRoot, packageName) {
	if (!projectRoot || !packageName) return null
	const escapedPkg = escapeRegExp(packageName)

	// 1. npm package-lock.json (read JSON metadata only; never read node_modules on disk)
	const packageLockPath = resolve(projectRoot, 'package-lock.json')
	if (existsSync(packageLockPath)) {
		try {
			const lock = JSON.parse(readFileSync(packageLockPath, 'utf-8'))
			const lockPkgKey = ['node_modules', ...packageName.split('/')].join('/')
			const v2Version = lock?.packages?.[lockPkgKey]?.version
			if (isConcreteSemver(v2Version)) return v2Version.trim()
			const v1Version = lock?.dependencies?.[packageName]?.version
			if (isConcreteSemver(v1Version)) return v1Version.trim()
		} catch { /* ignore unreadable package-lock.json */ }
	}

	// 2. pnpm-lock.yaml
	const pnpmLockPath = resolve(projectRoot, 'pnpm-lock.yaml')
	if (existsSync(pnpmLockPath)) {
		try {
			const yaml = readFileSync(pnpmLockPath, 'utf-8')
			const pkgMatch = yaml.match(new RegExp(`['"]?\\/?${escapedPkg}@(\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?)['"]?\\s*:`))
			if (pkgMatch?.[1] && isConcreteSemver(pkgMatch[1])) return pkgMatch[1]
			const depMatch = yaml.match(new RegExp(`['"]?${escapedPkg}['"]?\\s*:\\s*\\r?\\n(?:[ \\t]+[^\\r\\n]*\\r?\\n)*?[ \\t]+version\\s*:\\s*['"]?(\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?)['"]?`))
			if (depMatch?.[1] && isConcreteSemver(depMatch[1])) return depMatch[1]
		} catch { /* ignore unreadable pnpm-lock.yaml */ }
	}

	// 3. yarn.lock
	const yarnLockPath = resolve(projectRoot, 'yarn.lock')
	if (existsSync(yarnLockPath)) {
		try {
			const yarnLock = readFileSync(yarnLockPath, 'utf-8')
			const yarnMatch = yarnLock.match(new RegExp(`(?:^|\\r?\\n)"?${escapedPkg}@[^"\\r\\n:]+"?:\\s*\\r?\\n[ \\t]+version(?:\\s*:\\s*|\\s+)"?(\\d+\\.\\d+\\.\\d+(?:-[0-9A-Za-z.-]+)?)"?`))
			if (yarnMatch?.[1] && isConcreteSemver(yarnMatch[1])) return yarnMatch[1]
		} catch { /* ignore unreadable yarn.lock */ }
	}

	// 4. consumer package.json declared dependency or katlux.mcpVersion
	const consumerPkgPath = resolve(projectRoot, 'package.json')
	if (existsSync(consumerPkgPath)) {
		try {
			const consumerPkg = JSON.parse(readFileSync(consumerPkgPath, 'utf-8'))
			if (packageName === '@katlux/mcp-core' && isConcreteSemver(consumerPkg?.katlux?.mcpVersion)) {
				return consumerPkg.katlux.mcpVersion.trim()
			}
			const rawSpec = consumerPkg?.dependencies?.[packageName]
				|| consumerPkg?.devDependencies?.[packageName]
				|| consumerPkg?.peerDependencies?.[packageName]
				|| consumerPkg?.optionalDependencies?.[packageName]
			if (typeof rawSpec === 'string') {
				const cleaned = rawSpec.replace(/^[v^~=><\s]+/, '').trim()
				if (isConcreteSemver(cleaned)) return cleaned
			}
		} catch { /* ignore unreadable consumer package.json */ }
	}

	return null
}

/**
 * Determines current Katlux package version and compatible pinned MCP core and plugin versions.
 */
export function resolvePackageVersions(projectRoot) {
	let toolkitVersion = '0.1.1-alpha.153'
	let mcpVersion = '0.1.0-alpha.32'

	try {
		const pkgPath = resolve(__dirname, '../package.json')
		if (existsSync(pkgPath)) {
			const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'))
			if (pkg.version) toolkitVersion = pkg.version
			if (pkg.katlux?.mcpVersion) mcpVersion = pkg.katlux.mcpVersion
		}
	} catch { /* fall back to default versions when package.json is unreadable */ }

	let mcpHelperVersion = mcpVersion
	let mcpWorkflowVersion = mcpVersion

	for (const [dirName, setter] of [
		['katlux-mcp-core', (v) => { mcpVersion = v; mcpHelperVersion = v; mcpWorkflowVersion = v }],
		['katlux-mcp-helper', (v) => { mcpHelperVersion = v }],
		['katlux-mcp-workflow', (v) => { mcpWorkflowVersion = v }]
	]) {
		try {
			const mcpPkgPath = resolve(__dirname, `../../${dirName}/package.json`)
			if (existsSync(mcpPkgPath)) {
				const mcpPkg = JSON.parse(readFileSync(mcpPkgPath, 'utf-8'))
				if (isConcreteSemver(mcpPkg.version)) setter(mcpPkg.version.trim())
			}
		} catch { /* fall back to default MCP version */ }
	}

	const consumerCoreVersion = resolveConsumerPackageVersion(projectRoot, '@katlux/mcp-core')
	const consumerHelperVersion = resolveConsumerPackageVersion(projectRoot, '@katlux/mcp-helper')
	const consumerWorkflowVersion = resolveConsumerPackageVersion(projectRoot, '@katlux/mcp-workflow')
	const baseConsumerVersion = consumerCoreVersion || consumerHelperVersion || consumerWorkflowVersion

	if (baseConsumerVersion) {
		mcpVersion = consumerCoreVersion || baseConsumerVersion
		mcpHelperVersion = consumerHelperVersion || mcpVersion
		mcpWorkflowVersion = consumerWorkflowVersion || mcpVersion
	}

	return {
		toolkitVersion,
		mcpVersion,
		mcpHelperVersion,
		mcpWorkflowVersion
	}
}

/**
 * Builds the CLI arguments for spawning @katlux/mcp-core with co-installed and
 * explicitly wired official companion plugins (@katlux/mcp-helper, @katlux/mcp-workflow).
 */
export function buildMcpArgs({
	mcpVersion,
	mcpHelperVersion = mcpVersion,
	mcpWorkflowVersion = mcpVersion,
	isMonorepo = false
}) {
	if (isMonorepo) {
		return [
			'packages/katlux-mcp-core/bin/katlux-mcp-core.mjs',
			'--plugin',
			'./packages/katlux-mcp-helper',
			'--plugin',
			'./packages/katlux-mcp-workflow'
		]
	}

	return [
		'-y',
		'-p',
		`@katlux/mcp-core@${mcpVersion}`,
		'-p',
		`@katlux/mcp-helper@${mcpHelperVersion}`,
		'-p',
		`@katlux/mcp-workflow@${mcpWorkflowVersion}`,
		'katlux-mcp-core',
		'--plugin',
		'@katlux/mcp-helper',
		'--plugin',
		'@katlux/mcp-workflow'
	]
}

/**
 * Updates an MCP configuration file non-destructively, supporting JSONC (comments) and
 * formatting correctly based on target type ('vscode' vs 'cursor' / 'agents').
 */
export function updateMcpConfig({
	filePath,
	targetType,
	mcpVersion,
	mcpHelperVersion = mcpVersion,
	mcpWorkflowVersion = mcpVersion,
	isMonorepo = false,
	dryRun = false
}) {
	const dir = dirname(filePath)
	let config = {}

	if (existsSync(filePath)) {
		try {
			const rawContent = readFileSync(filePath, 'utf-8')
			const cleanJson = stripJsonComments(rawContent)
			config = JSON.parse(cleanJson)
		} catch (err) {
			return {
				status: 'parse_error',
				error: err.message,
				filePath
			}
		}
	}

	if (typeof config !== 'object' || config === null || Array.isArray(config)) {
		config = {}
	}

	const command = isMonorepo ? 'node' : 'npx'
	const args = buildMcpArgs({
		mcpVersion,
		mcpHelperVersion,
		mcpWorkflowVersion,
		isMonorepo
	})

	if (targetType === 'vscode') {
		// VS Code native format uses root "servers" and requires "type": "stdio"
		if (!config.servers || typeof config.servers !== 'object' || Array.isArray(config.servers)) {
			config.servers = {}
		}
		config.servers.katlux = {
			type: 'stdio',
			command,
			args
		}
	} else {
		// Cursor & Antigravity/Agents format uses root "mcpServers"
		if (!config.mcpServers || typeof config.mcpServers !== 'object' || Array.isArray(config.mcpServers)) {
			config.mcpServers = {}
		}
		config.mcpServers.katlux = {
			command,
			args
		}
	}

	if (!dryRun) {
		if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
		writeFileSync(filePath, JSON.stringify(config, null, 2) + '\n', 'utf-8')
	}

	return {
		status: 'success',
		filePath,
		config
	}
}

/**
 * Updates VS Code workspace settings (.vscode/settings.json) non-destructively
 * to enable MCP server autostart and discovery.
 */
export function updateVsCodeSettings({ filePath, dryRun = false }) {
	const dir = dirname(filePath)
	let config = {}

	if (existsSync(filePath)) {
		try {
			const rawContent = readFileSync(filePath, 'utf-8')
			const cleanJson = stripJsonComments(rawContent)
			config = JSON.parse(cleanJson)
		} catch (err) {
			return {
				status: 'parse_error',
				error: err.message,
				filePath
			}
		}
	}

	if (typeof config !== 'object' || config === null || Array.isArray(config)) {
		config = {}
	}

	config['chat.mcp.autostart'] = 'newAndOutdated'
	config['chat.mcp.discovery.enabled'] = true

	for (const [settingKey, pattern] of [
		['search.exclude', '**/node_modules'],
		['files.exclude', '**/node_modules'],
		['files.watcherExclude', '**/node_modules/**']
	]) {
		if (!config[settingKey] || typeof config[settingKey] !== 'object' || Array.isArray(config[settingKey])) {
			config[settingKey] = {}
		}
		config[settingKey][pattern] = true
	}

	if (!dryRun) {
		if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
		writeFileSync(filePath, JSON.stringify(config, null, 2) + '\n', 'utf-8')
	}

	return {
		status: 'success',
		filePath,
		config
	}
}

/**
 * Creates or non-destructively updates .cursorignore to exclude node_modules
 * from Cursor AI context indexing.
 */
export function updateCursorIgnore({ filePath, dryRun = false }) {
	const dir = dirname(filePath)
	const existingContent = existsSync(filePath) ? readFileSync(filePath, 'utf-8') : ''
	const lines = existingContent
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line.length > 0 && !line.startsWith('#'))

	const hasRootNodeModules = lines.some((line) =>
		line === 'node_modules' || line === 'node_modules/' || line === 'node_modules/**'
	)
	const hasNestedNodeModules = lines.some((line) =>
		line === '**/node_modules' || line === '**/node_modules/' || line === '**/node_modules/**'
	)

	const added = []
	if (!hasRootNodeModules) added.push('node_modules/')
	if (!hasNestedNodeModules) added.push('**/node_modules/')

	let nextContent = existingContent
	if (added.length > 0) {
		const block = `# Katlux AI exclusions (keep node_modules out of AI context indexing)\n${added.join('\n')}\n`
		if (!existingContent) {
			nextContent = block
		} else {
			const separator = existingContent.endsWith('\n') ? '\n' : '\n\n'
			nextContent = `${existingContent}${separator}${block}`
		}

		if (!dryRun) {
			if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
			writeFileSync(filePath, nextContent, 'utf-8')
		}
	}

	return {
		status: 'success',
		filePath,
		changed: added.length > 0,
		added,
		content: nextContent
	}
}

/**
 * Scaffolds AGENTS.md and .agents/rules/rules.md only if missing.
 */
export function scaffoldAgentFiles({ projectRoot, dryRun = false }) {
	const created = []
	const skipped = []

	const agentsMdPath = resolve(projectRoot, 'AGENTS.md')
	if (!existsSync(agentsMdPath)) {
		if (!dryRun) {
			writeFileSync(agentsMdPath, `# Agent Context and Guidelines

This file serves as the main entry point for AI agents to understand the workspace structure and guidelines.

- [Project Rules](.agents/rules/rules.md)
- [Katlux Skills Index](.agents/skills/KATLUX_INDEX.md)

## Mandatory \`node_modules\` Prohibition

- **NEVER read, list, search, or inspect \`node_modules\` (\`node_modules/**\`) via any file or command tool** (\`read_file\`, \`list_dir\`, \`find_by_name\`, \`grep_search\`, \`run_command\`, \`ls\`, \`cat\`, \`find\`, \`grep\`, \`rg\`, etc.). Resolve package versions, types, and Katlux APIs exclusively from workspace \`package.json\`/lockfiles or Katlux MCP tools (\`katlux_query\`, \`katlux_inspect_project\`).

## Turn & Prompt-Cache Optimization

- **No Standalone Status Turns**: Never open a turn solely for a status/progress update or commentary; batch it in parallel with a real tool call, or omit it when entering closeout.
- **Combined & Parallel Closeout**: Send final \`criteriaUpdates\`, \`notes\`, \`tokensSpent\`, and \`status: "[x] CLOSED"\` in **one** \`katlux_workflow_task\` call (\`action: "update"\` or \`"transition"\`), and run \`git status -s\` in parallel in that same turn instead of serial follow-up turns.
- **No Redundant Closeout Re-Reads**: Rely on the initial task read and the compact MCP response summary (\`ID\`, \`Status\`, \`Criteria: X/Y checked\`) instead of re-reading task files or MCP schemas.
- **No Polling on Background Builds**: Wait synchronously for verification, typecheck, and test commands when supported; if a command moves to the background, wait for its completion notification instead of polling in a loop.

## Mandatory Verification Before Closing Tasks

- Before closing any task, inspect \`package.json\` \`scripts\` and run the project's **typecheck/lint** and **test** scripts, recording the exact commands and pass/fail results in the closing verification notes.
- **Never skip verification because a script name differs.** If a project has no check or test script configured, report that explicitly to the user instead of closing silently.
`, 'utf-8')
		}
		created.push('AGENTS.md')
	} else {
		skipped.push('AGENTS.md')
	}

	const claudeMdPath = resolve(projectRoot, 'CLAUDE.md')
	if (!existsSync(claudeMdPath)) {
		if (!dryRun) {
			writeFileSync(claudeMdPath, '@AGENTS.md\n', 'utf-8')
		}
		created.push('CLAUDE.md')
	} else {
		skipped.push('CLAUDE.md')
	}

	const rulesDir = resolve(projectRoot, '.agents/rules')
	const rulesMdPath = resolve(rulesDir, 'rules.md')
	if (!existsSync(rulesMdPath)) {
		if (!dryRun) {
			if (!existsSync(rulesDir)) mkdirSync(rulesDir, { recursive: true })
			writeFileSync(rulesMdPath, `# Agent Rules

## Project-Specific Rules

<!-- Add your own project rules here. -->
<!-- Example: always use the "users" Pinia store for auth state. -->

## Katlux Code Standards

1. **Zero-Import Standard**: All \`K*\` components (\`KDatatable\`, \`KModal\`, etc.), \`C*\` provider classes (\`CAPIFlatServerDataProvider\`, \`CFlatClientDataProvider\`, etc.), and \`E*\` enums (\`ECacheStrategy\`, \`EDataFilterOperator\`) are auto-imported by \`katlux()\` (standalone Vue 3 + Vite) and \`@katlux/toolkit\` (Nuxt 3). **DO NOT generate top-level import statements for Katlux components, providers, or enums in Vue SFC files.** Config entry imports (\`@katlux/toolkit/vite\`, \`@katlux/toolkit/vue\`, preset/block \`/vite\` and \`/vue\`) belong only in \`vite.config.ts\` and \`src/main.ts\`.
2. **Template**: Always use **Pug** (\`lang="pug"\`). Use **Tabs** for indentation.
3. **Styling**: Use CSS variables (e.g. \`var(--primary-500)\`, \`var(--border-radius-md)\`). Never hardcode colors or sizes.
4. **Preset Selectors**: Scope CSS rules under \`[data-preset~="preset-name"]\`. Avoid \`!important\`.
5. **Imports**: Use workspace aliases (e.g. \`#toolkit/composables/...\`). Avoid deep relative imports.
6. **i18n**: Use \`t('...')\` for all user-facing strings and ARIA labels.

## Katlux AI Pairing & Token Efficiency Standards

1. **Strict \`node_modules\` Prohibition**: NEVER read, list, search, or inspect any file or directory inside \`node_modules\` (\`node_modules/**\`) via any file or command tool (\`read_file\`, \`list_dir\`, \`grep\`, \`rg\`, \`find\`, \`ls\`, \`cat\`, etc.). Resolve package versions and APIs exclusively from workspace \`package.json\`/lockfiles or Katlux MCP tools (\`katlux_query\`, \`katlux_inspect_project\`).
2. **MCP Tools First**: Always call Katlux MCP tools (\`katlux_inspect_project\`, \`katlux_query\`, \`katlux_scaffold\`, \`katlux_validate_code\`) for exact component APIs, slots, props, and provider options (~200 tokens) instead of searching or reading deep package source files.
3. **Surgical File Reads**: When inspecting code, use targeted line ranges (30–50 lines maximum). Pinpoint lines with symbol searches or grep before reading.
4. **Compact Verification & Test Execution**: Before closing any task, inspect \`package.json\` \`scripts\` and run the project's check/typecheck/lint and test scripts (using compact flags such as \`--changed\`, \`--reporter=summary\`, or \`--reporter=agent\` when supported) and record the commands and results in the closing notes. Never skip verification if a script name differs; report missing check/test scripts explicitly instead of closing silently.
5. **Focused Sessions**: Complete one feature or bug per conversation session. Start a fresh session when moving to an unrelated task to keep the AI context lean and token-efficient.
6. **Turn & Prompt-Cache Optimization**: Never open a standalone turn solely for status/progress commentary. Combine final \`criteriaUpdates\`, \`notes\`, \`tokensSpent\`, and \`status: "[x] CLOSED"\` into one \`katlux_workflow_task\` call (\`action: "update"\` or \`"transition"\`) in parallel with \`git status -s\`, skip redundant closeout re-reads, and wait for background build completion notifications instead of polling.
`, 'utf-8')
		}
		created.push('.agents/rules/rules.md')
	} else {
		skipped.push('.agents/rules/rules.md')
	}

	return { created, skipped }
}

/**
 * Builds the compact (~350-token) Katlux Local AI Cheat Card for small 7B-32B models
 * in Continue, Cline/Roo, and GitHub Copilot BYOK/Ollama.
 */
export function buildKatluxLocalCheatCard() {
	return `# Katlux Local AI Cheat Card
Use Katlux, not raw HTML.

## Setup & Standards
- **Vue 3/Nuxt:** \`katlux()\`+\`createKatlux()\` (Vite) or Nuxt; presets via \`useKatluxPreset()\`.
- **Zero-Import:** K*, C*, E*, use* are auto-imported. NEVER import in .vue; no raw <table>/<button>/<input>/<dialog>.
- **Pug/Tokens:** <template lang="pug"> + Tabs + t('...'). <style lang="scss" scoped>, var(--primary-500), var(--border-radius-md), no style="...", [data-preset~="name"].
- **Ban:** NEVER read/search node_modules/**.

## Core Symbols
- **Layout/Form:** KLayout, KPanel, KGrid, KTabs, KTabItem, KAccordion, KDropdown, KButton, KTextbox, KTextarea, KCombobox, KCheckbox, KRadiobox, KDatePicker
- **Data/UI:** KDatatable, KDataIterator, KTree, KGantt, KPagination, KModal, KAlert, KToast, KIcon, KLineChart, KBarChart, KPieChart
- **Providers (:dataProvider="p", never :rows/:items):** CFlatClientDataProvider, CAPIFlatClientDataProvider, CAPIFlatServerDataProvider, CFlatServerDataProvider, CTreeClientDataProvider, CAPITreeServerDataProvider

## MCP First
- katlux_query({ query: "component:KDatatable" }) | config:vue | token:color
- katlux_inspect_project({ scope: "slice", target: "<sym>", limit: 5, includeCode: true })
- katlux_scaffold | katlux_validate_code({ code }) | katlux_workflow_task
`
}

/**
 * Builds Continue workspace MCP server YAML (.continue/mcpServers/katlux.yaml).
 */
export function buildContinueMcpYaml({
	mcpVersion,
	mcpHelperVersion = mcpVersion,
	mcpWorkflowVersion = mcpVersion,
	isMonorepo = false
}) {
	const command = isMonorepo ? 'node' : 'npx'
	const argsLines = buildMcpArgs({
		mcpVersion,
		mcpHelperVersion,
		mcpWorkflowVersion,
		isMonorepo
	}).map(arg => (arg.includes('@') ? `      - "${arg}"` : `      - ${arg}`))

	return [
		'name: Katlux MCP',
		'version: 0.0.1',
		'schema: v1',
		'mcpServers:',
		'  - name: katlux',
		`    command: ${command}`,
		'    args:',
		...argsLines,
		''
	].join('\n')
}

/**
 * Scaffolds VS Code local AI rule files and Continue MCP YAML non-destructively
 * unless force is true.
 */
export function scaffoldLocalAiRules({
	projectRoot,
	withContinue = false,
	withCline = false,
	withCopilot = false,
	mcpVersion,
	mcpHelperVersion = mcpVersion,
	mcpWorkflowVersion = mcpVersion,
	isMonorepo = false,
	force = false,
	dryRun = false
}) {
	const cheatCard = buildKatluxLocalCheatCard()
	const targets = []

	if (withContinue) {
		targets.push({ relPath: '.continuerules', content: cheatCard })
		targets.push({
			relPath: '.continue/mcpServers/katlux.yaml',
			content: buildContinueMcpYaml({ mcpVersion, mcpHelperVersion, mcpWorkflowVersion, isMonorepo })
		})
	}
	if (withCline) {
		targets.push({ relPath: '.clinerules', content: cheatCard })
	}
	if (withCopilot) {
		targets.push({ relPath: '.github/copilot-instructions.md', content: cheatCard })
	}

	const created = []
	const overwritten = []
	const preserved = []

	for (const { relPath, content } of targets) {
		const absPath = resolve(projectRoot, relPath)
		const existed = existsSync(absPath)

		if (existed && !force) {
			preserved.push(relPath)
			continue
		}

		if (!dryRun) {
			const parentDir = dirname(absPath)
			if (!existsSync(parentDir)) mkdirSync(parentDir, { recursive: true })
			writeFileSync(absPath, content, 'utf-8')
		}

		if (existed) {
			overwritten.push(relPath)
		} else {
			created.push(relPath)
		}
	}

	return { created, overwritten, preserved }
}

const STANDARD_CHECK_SCRIPTS = ['ai:check', 'check', 'typecheck', 'lint']
const STANDARD_TEST_SCRIPTS = ['ai:test', 'test:unit', 'test']

function isPlaceholderTestScript(command) {
	return typeof command === 'string' && /echo\s+["']?Error:\s*no test specified/i.test(command)
}

/**
 * Injects token-efficient typechecker (and "tasks" CLI when @katlux/mcp-workflow is declared)
 * into package.json preserving formatting. Skips injecting "ai:check" when the project
 * already defines a standard check/typecheck/lint script.
 */
export function injectPackageScript({ projectRoot, dryRun = false }) {
	const pkgPath = resolve(projectRoot, 'package.json')
	if (!existsSync(pkgPath)) return { status: 'no_package_json' }

	try {
		const raw = readFileSync(pkgPath, 'utf-8')
		const indent = raw.includes('\t') ? '\t' : (raw.match(/^[ ]+/m)?.[0]?.length || 2)
		const pkg = JSON.parse(raw)

		if (!pkg.scripts) pkg.scripts = {}
		let dirty = false
		let status = 'already_exists'
		let script = pkg.scripts['ai:check']
		const detectedCheckScripts = STANDARD_CHECK_SCRIPTS.filter(name => typeof pkg.scripts[name] === 'string')
		const detectedTestScripts = STANDARD_TEST_SCRIPTS.filter(
			name => typeof pkg.scripts[name] === 'string' && (name !== 'test' || !isPlaceholderTestScript(pkg.scripts[name]))
		)

		if (pkg.scripts['ai:check']) {
			status = 'already_exists'
			script = pkg.scripts['ai:check']
		} else if (detectedCheckScripts.length > 0) {
			status = 'covered_by_existing'
			script = pkg.scripts[detectedCheckScripts[0]]
		} else {
			// Cross-platform command avoiding grep/head pipelines
			pkg.scripts['ai:check'] = 'vue-tsc --noEmit --pretty false'
			script = pkg.scripts['ai:check']
			status = 'injected'
			detectedCheckScripts.push('ai:check')
			dirty = true
		}

		const hasWorkflowPkg = Boolean(
			pkg.dependencies?.['@katlux/mcp-workflow'] ||
			pkg.devDependencies?.['@katlux/mcp-workflow']
		)
		let tasks = { status: 'skipped_no_workflow' }
		if (hasWorkflowPkg) {
			if (pkg.scripts['tasks']) {
				tasks = { status: 'already_exists', script: pkg.scripts['tasks'] }
			} else {
				pkg.scripts['tasks'] = 'katlux-tasks'
				tasks = { status: 'injected', script: 'katlux-tasks' }
				dirty = true
			}
		}

		if (dirty && !dryRun) {
			writeFileSync(pkgPath, JSON.stringify(pkg, null, indent) + '\n', 'utf-8')
		}
		return { status, script, tasks, detectedCheckScripts, detectedTestScripts }
	} catch (err) {
		return { status: 'error', error: err.message }
	}
}

/**
 * Syncs Katlux skill files with hash-based modification protection.
 */
export async function syncSkills({
	projectRoot,
	skillsDir,
	packagedSkillsDir,
	force = false,
	dryRun = false
}) {
	const manifestFile = resolve(skillsDir, '.katlux-manifest.json')
	const versionFile = resolve(skillsDir, '.katlux-version')

	let manifest = {}
	if (existsSync(manifestFile)) {
		try {
			manifest = JSON.parse(readFileSync(manifestFile, 'utf-8'))
		} catch { /* ignore corrupt manifest and recreate */ }
	}
	if (!manifest.hashes) manifest.hashes = {}

	let copied = 0
	let skippedUserModified = 0
	const preservedFiles = []

	const hasPackaged = packagedSkillsDir && existsSync(join(packagedSkillsDir, 'KATLUX_INDEX.md'))
	if (!hasPackaged) {
		return {
			status: 'no_packaged_skills',
			error: `Packaged skills not found in ${packagedSkillsDir || 'default location'}`,
			copied: 0,
			skippedUserModified: 0,
			preservedFiles: []
		}
	}

	// Helper to copy directory files
	function copyFilesRecursive(src, dest, relBase = '') {
		if (!dryRun && !existsSync(dest)) mkdirSync(dest, { recursive: true })
		const entries = readdirSync(src, { withFileTypes: true })
		for (const entry of entries) {
			const relPath = relBase ? `${relBase}/${entry.name}` : entry.name
			if (!relBase && entry.name !== 'KATLUX_INDEX.md' && !entry.name.startsWith('katlux-')) {
				continue
			}

			const srcPath = join(src, entry.name)
			const destPath = join(dest, entry.name)

			if (entry.isDirectory()) {
				copyFilesRecursive(srcPath, destPath, relPath)
			} else if (entry.name.endsWith('.md')) {
				const srcContent = readFileSync(srcPath, 'utf-8')
				const newHash = hashContent(srcContent)

				if (existsSync(destPath) && !force) {
					const diskContent = readFileSync(destPath, 'utf-8')
					const diskHash = hashContent(diskContent)
					const prevHash = manifest.hashes?.[relPath]

					if (prevHash && diskHash !== prevHash && diskHash !== newHash) {
						skippedUserModified++
						preservedFiles.push(relPath)
						continue
					}
				}

				if (!dryRun) {
					const targetDir = dirname(destPath)
					if (!existsSync(targetDir)) mkdirSync(targetDir, { recursive: true })
					writeFileSync(destPath, srcContent, 'utf-8')
					manifest.hashes[relPath] = newHash
				}
				copied++
			}
		}
	}

	copyFilesRecursive(packagedSkillsDir, skillsDir)

	if (!dryRun) {
		const { toolkitVersion } = resolvePackageVersions(projectRoot)
		manifest.version = toolkitVersion
		if (!existsSync(skillsDir)) mkdirSync(skillsDir, { recursive: true })
		writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), 'utf-8')
		writeFileSync(versionFile, toolkitVersion, 'utf-8')
	}

	return {
		status: 'success',
		copied,
		skippedUserModified,
		preservedFiles
	}
}

/**
 * Main dispatcher for katlux-ai-init CLI
 */
export async function runAiInit(options = {}) {
	const projectRoot = options.projectRoot || process.cwd()
	const args = options.args || process.argv.slice(2)

	const isHelp = args.includes('--help') || args.includes('-h')
	if (isHelp) {
		console.log(`
${BOLD}Katlux AI Assistant & MCP Initializer${RESET}

${BOLD}Usage:${RESET}
  npx @katlux/toolkit@alpha katlux-ai-init [options]

${BOLD}Options:${RESET}
  ${CYAN}--cursor${RESET}     Configure Cursor MCP (.cursor/mcp.json) and .cursorignore
  ${CYAN}--vscode${RESET}     Configure VS Code Copilot MCP (.vscode/mcp.json, .vscode/settings.json) and local AI rules
  ${CYAN}--continue${RESET}   Configure Continue local AI rules (.continuerules & .continue/mcpServers/katlux.yaml)
  ${CYAN}--cline${RESET}      Configure Cline/Roo local AI rules (.clinerules)
  ${CYAN}--local${RESET}      Configure all VS Code local AI rules (Continue, Cline, Copilot instructions)
  ${CYAN}--all${RESET}        Configure all IDEs (.agents, .cursor, .vscode, and local AI rules)
  ${CYAN}--scripts${RESET}    Inject token-efficient "ai:check" script into package.json
  ${CYAN}--dry-run${RESET}    Preview all changes without writing to disk
  ${CYAN}--force${RESET}      Overwrite skill and rule files even if locally modified
  ${CYAN}--help, -h${RESET}   Show this help screen
`)
		return 0
	}

	const dryRun = args.includes('--dry-run') || options.dryRun || false
	const force = args.includes('--force') || options.force || false
	const withAll = args.includes('--all') || options.all || false
	const withCursor = args.includes('--cursor') || withAll || options.cursor || false
	const withVsCode = args.includes('--vscode') || withAll || options.vscode || false
	const withLocal = args.includes('--local') || withAll || withVsCode || options.local || false
	const withContinue = args.includes('--continue') || withLocal || options.continue || false
	const withCline = args.includes('--cline') || withLocal || options.cline || false
	const withCopilot = withLocal || options.copilot || false
	const withScripts = args.includes('--scripts') || options.scripts || false

	const localMcpPath = resolve(projectRoot, 'packages/katlux-mcp-core/bin/katlux-mcp-core.mjs')
	const isMonorepo = existsSync(localMcpPath)

	const { mcpVersion, mcpHelperVersion, mcpWorkflowVersion } = resolvePackageVersions(projectRoot)

	console.log()
	log(CYAN, '[katlux-ai-init]', `Initializing Katlux AI assistant context & tools...${dryRun ? ` ${YELLOW}(dry-run)${RESET}` : ''}`)
	console.log()

	const skillsDir = resolve(projectRoot, '.agents/skills')
	const packagedSkillsDir = resolve(__dirname, '../dist/skills')

	// 1. Sync skills
	process.stdout.write(`  ${DIM}Syncing Katlux AI skill files to .agents/skills/...${RESET}`)
	const skillResult = await syncSkills({
		projectRoot,
		skillsDir,
		packagedSkillsDir,
		force,
		dryRun
	})
	if (skillResult.status === 'no_packaged_skills') {
		process.stdout.write(` ${YELLOW}⚠ (${skillResult.error})${RESET}\n`)
	} else {
		process.stdout.write(` ${GREEN}✔ (${skillResult.copied} files synced)${RESET}\n`)
	}
	if (skillResult.skippedUserModified > 0) {
		log(YELLOW, '  preserved', `${skillResult.skippedUserModified} locally modified skill files were kept intact (use --force to overwrite)`)
	}

	// 2. Scaffold agent files
	const agentScaffold = scaffoldAgentFiles({ projectRoot, dryRun })
	if (agentScaffold.created.includes('AGENTS.md')) {
		log(GREEN, '  created', `AGENTS.md ${DIM}(primary entry point for AI context)${RESET}`)
	} else {
		log(DIM, '  skipped', `AGENTS.md (already exists)`)
	}

	if (agentScaffold.created.includes('.agents/rules/rules.md')) {
		log(GREEN, '  created', `.agents/rules/rules.md ${DIM}(project-specific agent rules)${RESET}`)
	} else {
		log(DIM, '  skipped', `.agents/rules/rules.md (already exists)`)
	}

	// 3. Configure .agents/mcp_config.json (standard)
	const agentsMcpPath = resolve(projectRoot, '.agents/mcp_config.json')
	const agentsMcp = updateMcpConfig({
		filePath: agentsMcpPath,
		targetType: 'agents',
		mcpVersion,
		mcpHelperVersion,
		mcpWorkflowVersion,
		isMonorepo,
		dryRun
	})
	if (agentsMcp.status === 'success') {
		log(GREEN, '  configured', `.agents/mcp_config.json ${DIM}(@katlux/mcp-core@${mcpVersion}, helper@${mcpHelperVersion}, workflow@${mcpWorkflowVersion})${RESET}`)
	} else {
		log(YELLOW, '  warning', `Failed to parse .agents/mcp_config.json: ${agentsMcp.error}. File was left untouched.`)
	}

	// 4. Configure Cursor if requested
	if (withCursor) {
		const cursorMcpPath = resolve(projectRoot, '.cursor/mcp.json')
		const cursorMcp = updateMcpConfig({
			filePath: cursorMcpPath,
			targetType: 'cursor',
			mcpVersion,
			mcpHelperVersion,
			mcpWorkflowVersion,
			isMonorepo,
			dryRun
		})
		if (cursorMcp.status === 'success') {
			log(GREEN, '  configured', `.cursor/mcp.json ${DIM}(Cursor MCP server enabled)${RESET}`)
		} else {
			log(YELLOW, '  warning', `Failed to parse .cursor/mcp.json: ${cursorMcp.error}. File was left untouched.`)
		}

		const cursorIgnorePath = resolve(projectRoot, '.cursorignore')
		const cursorIgnore = updateCursorIgnore({
			filePath: cursorIgnorePath,
			dryRun
		})
		if (cursorIgnore.changed) {
			log(GREEN, '  configured', `.cursorignore ${DIM}(node_modules excluded from AI context indexing)${RESET}`)
		} else {
			log(DIM, '  skipped', `.cursorignore (node_modules already excluded)`)
		}
	} else {
		log(DIM, '  info', `Run with --cursor to configure Cursor (.cursor/mcp.json & .cursorignore)`)
	}

	// 5. Configure VS Code if requested
	if (withVsCode) {
		const vscodeMcpPath = resolve(projectRoot, '.vscode/mcp.json')
		const vscodeMcp = updateMcpConfig({
			filePath: vscodeMcpPath,
			targetType: 'vscode',
			mcpVersion,
			mcpHelperVersion,
			mcpWorkflowVersion,
			isMonorepo,
			dryRun
		})
		if (vscodeMcp.status === 'success') {
			log(GREEN, '  configured', `.vscode/mcp.json ${DIM}(VS Code Copilot "servers" with type: stdio)${RESET}`)
		} else {
			log(YELLOW, '  warning', `Failed to parse .vscode/mcp.json: ${vscodeMcp.error}. File was left untouched.`)
		}

		const vscodeSettingsPath = resolve(projectRoot, '.vscode/settings.json')
		const vscodeSettings = updateVsCodeSettings({
			filePath: vscodeSettingsPath,
			dryRun
		})
		if (vscodeSettings.status === 'success') {
			log(GREEN, '  configured', `.vscode/settings.json ${DIM}(chat.mcp.autostart, discovery & node_modules exclusions enabled)${RESET}`)
		} else {
			log(YELLOW, '  warning', `Failed to parse .vscode/settings.json: ${vscodeSettings.error}. File was left untouched.`)
		}
	} else {
		log(DIM, '  info', `Run with --vscode to configure VS Code (.vscode/mcp.json & .vscode/settings.json)`)
	}

	// 5b. Configure VS Code local AI rules (Continue, Cline/Roo, Copilot BYOK/Ollama)
	if (withContinue || withCline || withCopilot) {
		const localRules = scaffoldLocalAiRules({
			projectRoot,
			withContinue,
			withCline,
			withCopilot,
			mcpVersion,
			mcpHelperVersion,
			mcpWorkflowVersion,
			isMonorepo,
			force,
			dryRun
		})
		for (const file of localRules.created) {
			log(GREEN, '  created', `${file} ${DIM}(Katlux Local AI Cheat Card / MCP config)${RESET}`)
		}
		for (const file of localRules.overwritten) {
			log(YELLOW, '  overwritten', `${file} ${DIM}(--force)${RESET}`)
		}
		for (const file of localRules.preserved) {
			log(DIM, '  preserved', `${file} (already exists; use --force to overwrite)`)
		}
	} else {
		log(DIM, '  info', `Run with --local (or --continue / --cline / --vscode) for local AI rules (.continuerules, .clinerules, .github/copilot-instructions.md)`)
	}

	// 6. Scripts injection if requested
	if (withScripts) {
		const scriptResult = injectPackageScript({ projectRoot, dryRun })
		if (scriptResult.status === 'injected') {
			log(GREEN, '  injected', `package.json "ai:check" script: ${scriptResult.script}`)
		} else if (scriptResult.status === 'covered_by_existing') {
			log(DIM, '  skipped', `package.json already defines check script(s): ${scriptResult.detectedCheckScripts.join(', ')}`)
		} else if (scriptResult.status === 'already_exists') {
			log(DIM, '  skipped', `package.json "ai:check" already exists`)
		}
		if (scriptResult.tasks?.status === 'injected') {
			log(GREEN, '  injected', `package.json "tasks" script: ${scriptResult.tasks.script}`)
		} else if (scriptResult.tasks?.status === 'already_exists') {
			log(DIM, '  skipped', `package.json "tasks" already exists`)
		}
		if (Array.isArray(scriptResult.detectedTestScripts) && scriptResult.detectedTestScripts.length === 0) {
			log(YELLOW, '  notice', `No test script detected in package.json (expected one of: ${STANDARD_TEST_SCRIPTS.join(', ')}).`)
		}
	} else {
		const pkgPath = resolve(projectRoot, 'package.json')
		if (existsSync(pkgPath)) {
			try {
				const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'))
				const scripts = pkg.scripts && typeof pkg.scripts === 'object' ? pkg.scripts : {}
				const hasCheck = STANDARD_CHECK_SCRIPTS.some(name => typeof scripts[name] === 'string')
				const hasTest = STANDARD_TEST_SCRIPTS.some(
					name => typeof scripts[name] === 'string' && (name !== 'test' || !isPlaceholderTestScript(scripts[name]))
				)
				if (!hasCheck || !hasTest) {
					const missing = [...(!hasCheck ? ['check'] : []), ...(!hasTest ? ['test'] : [])].join(' and ')
					log(YELLOW, '  notice', `No standard ${missing} script detected in package.json (check: ${STANDARD_CHECK_SCRIPTS.join('/')}; test: ${STANDARD_TEST_SCRIPTS.join('/')}).`)
				}
			} catch { /* ignore unreadable package.json */ }
		}
	}

	console.log()
	log(GREEN, '[katlux-ai-init] ✔', `Katlux AI assistant integration successfully initialized!`)
	console.log()
	console.log(`  ${CYAN}Skills:${RESET}     .agents/skills/katlux-*/SKILL.md`)
	console.log(`  ${CYAN}Index:${RESET}      .agents/skills/KATLUX_INDEX.md`)
	console.log(`  ${CYAN}Context:${RESET}    AGENTS.md`)
	console.log(`  ${CYAN}Rules:${RESET}      .agents/rules/rules.md`)
	console.log(`  ${CYAN}MCP Server:${RESET} @katlux/mcp-core@${mcpVersion} (+ helper@${mcpHelperVersion}, workflow@${mcpWorkflowVersion})`)
	if (withVsCode) {
		console.log()
		console.log(`  ${DIM}💡 VS Code Notice:${RESET} Ensure ${CYAN}Workspace Trust${RESET} is granted and Copilot is in ${CYAN}Agent Mode${RESET}.`)
		console.log(`     MCP tools connect on the first prompt or via ${CYAN}MCP: List Servers${RESET}.`)
	}
	console.log()
	return 0
}

// Execute directly if run as CLI script
const isMain = process.argv[1] && (
	process.argv[1].endsWith('ai-init.mjs') ||
	process.argv[1].endsWith('katlux-ai-init')
)
if (isMain) {
	runAiInit().catch(err => {
		console.error(`${RED}[katlux-ai-init] ✖${RESET} ${err.message}`)
		process.exit(1)
	})
}
