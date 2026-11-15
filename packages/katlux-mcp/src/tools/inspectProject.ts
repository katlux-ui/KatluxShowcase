/**
 * Project introspection and architectural inspection tool (katlux_inspect_project).
 * Delivers compact structural maps, bidirectional dependency graphs, and token-efficient slices.
 */

import { z } from 'zod'
import { resolve, relative, basename, dirname } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { assertInspectableRoot, safeReadFile } from '../utils/pathConfinement.js'
import { getOrSyncWorkspaceIndex } from '../introspection/cache.js'
import { redactProviderOptions, redactSourceSecrets } from '../introspection/redact.js'
import { analyzePresets } from '../introspection/analyzers/presetAnalyzer.js'
import { resolveExternalTypeDeclaration } from '../introspection/scanner.js'
import type {
	IInspectProjectArgs,
	IMcpToolResult
} from '../types/tools.js'
import type {
	IWorkspaceIndex,
	IFileRecord,
	IComponentUsageFact,
	IProviderFact,
	IRouteFact,
	IGraphNode,
	IDatabaseTableFact,
	IDatabaseAlteration,
	IEmbeddedQueryFact,
	ITypeFact,
	IExternalTypeDeclaration
} from '../introspection/types.js'

export const inspectProjectSchema = {
	scope: z
		.enum(['overview', 'stats', 'components', 'providers', 'presets', 'types', 'sql', 'slice'])
		.optional()
		.default('overview')
		.describe('Inspection scope: "overview" (default), "stats", "components", "providers", "presets", "types", "sql", or "slice"'),
	target: z
		.string()
		.optional()
		.describe('Target keyword, entity, page, component (e.g. "KDatatable"), CSS class/token, route, or relative path. Required for "slice".'),
	includeCode: z
		.boolean()
		.optional()
		.default(false)
		.describe('If true (with target), includes exact source code snippet with line numbers (redacting sensitive keys). Default: false.'),
	includeGit: z
		.boolean()
		.optional()
		.default(false)
		.describe('If true (with target), runs on-demand git log for matched files and lists linked issue keys or task annotations. Default: false.'),
	limit: z
		.number()
		.optional()
		.describe('Max items before truncation (bounded by ~800 tokens cap)'),
	offset: z
		.number()
		.optional()
		.default(0)
		.describe('Pagination offset index for list scopes (default: 0)'),
	format: z
		.enum(['text', 'json'])
		.optional()
		.default('text')
		.describe('Output format: "text" (default compact lossless text) or "json"'),
	cwd: z
		.string()
		.optional()
		.describe('Project root directory (defaults to process.cwd())')
}

// Approximate character budget for ~800 tokens
export const MAX_TEXT_CHARS = 3400

/**
 * Truncates text at the nearest line boundary before maxChars without splitting words or mid-lines.
 * Automatically closes unclosed markdown code blocks (```) and appends an actionable narrowing/pagination hint.
 */
export function truncateAtLineBoundary(text: string, maxChars: number, hint?: string): string {
	if (text.length <= maxChars) {
		return text
	}

	// Find the last newline character at or before maxChars
	let sliceEnd = text.lastIndexOf('\n', maxChars)
	if (sliceEnd <= 0) {
		sliceEnd = maxChars
	}

	let truncated = text.slice(0, sliceEnd).trimEnd()

	// Check if there is an unclosed markdown code fence (odd number of ```)
	const codeFenceMatches = truncated.match(/```/g)
	if (codeFenceMatches && codeFenceMatches.length % 2 !== 0) {
		truncated += '\n```'
	}

	// Ensure any open untrusted-workspace-content wrapper is closed when truncated
	const openWrapperCount = (truncated.match(/<untrusted-workspace-content\b/g) || []).length
	const closeWrapperCount = (truncated.match(/<\/untrusted-workspace-content>/g) || []).length
	if (openWrapperCount > closeWrapperCount) {
		truncated += '\n      </untrusted-workspace-content>'
	}

	const suffix = hint
		? `\n… (truncated at ~800 tokens cap) — ${hint}`
		: '\n… (truncated at ~800 tokens cap)'

	return truncated + suffix
}

/**
 * Formats an extracted workspace source snippet inside an explicit untrusted-content
 * boundary, escaping any embedded closing tag to prevent delimiter breakout.
 */
function formatUntrustedSourceSnippet(
	relPath: string,
	lineStart: number,
	lineEnd: number | undefined,
	lang: 'vue' | 'ts',
	code: string
): string {
	const safePath = relPath.replace(/"/g, '&quot;')
	const lineRange = lineEnd && lineEnd > lineStart ? `L${lineStart}-L${lineEnd}` : `L${lineStart}`
	const escapedCode = code.replace(/<\/untrusted-workspace-content>/gi, '<\\/untrusted-workspace-content>')
	return (
		`      <untrusted-workspace-content path="${safePath}" lines="${lineRange}">\n` +
		`      \`\`\`${lang}\n${escapedCode}\n      \`\`\`\n` +
		`      </untrusted-workspace-content>`
	)
}

/**
 * Extracts installed framework and @katlux/* package versions from root package.json.
 */
function getProjectPackageInfo(root: string): {
	frameworks: Record<string, string>
	katluxPackages: Record<string, string>
} {
	const frameworks: Record<string, string> = {}
	const katluxPackages: Record<string, string> = {}

	const pkgPath = resolve(root, 'package.json')
	if (existsSync(pkgPath)) {
		try {
			const content = JSON.parse(readFileSync(pkgPath, 'utf-8'))
			const allDeps = {
				...(content.dependencies || {}),
				...(content.devDependencies || {})
			}
			for (const [name, ver] of Object.entries(allDeps)) {
				if (name === 'nuxt' || name === 'vue') {
					frameworks[name] = String(ver)
				} else if (name.startsWith('@katlux/')) {
					katluxPackages[name] = String(ver)
				}
			}
		} catch {
			// ignore
		}
	}

	return { frameworks, katluxPackages }
}

const GIT_SAFE_PREFIX_ARGS = [
	'-c',
	'core.fsmonitor=false',
	'-c',
	'core.hooksPath=/dev/null',
	'-c',
	'diff.external=',
	'--no-pager'
]

/**
 * Executes a read-only git subcommand with repo-local fsmonitor, hooks,
 * external diff drivers, and pager disabled.
 */
export function runGit(root: string, subcommand: string, args: string[], timeoutMs: number = 2000): string {
	return execFileSync('git', [...GIT_SAFE_PREFIX_ARGS, subcommand, ...args], {
		cwd: root,
		timeout: timeoutMs,
		encoding: 'utf-8',
		stdio: ['ignore', 'pipe', 'ignore']
	})
}

/**
 * Executes fast, hardened git log for a given file.
 */
export function getGitHistory(root: string, relPath: string): string[] {
	try {
		const out = runGit(root, 'log', [
			'--no-ext-diff',
			'--no-textconv',
			'-n',
			'3',
			'--oneline',
			'--end-of-options',
			'--',
			relPath
		])
		return out.trim().split('\n').filter(Boolean)
	} catch {
		return []
	}
}

/**
 * Detects workspace library prefixes (e.g. "packages/") declared in root package.json workspaces.
 */
function getWorkspacePackagePrefixes(root: string): string[] {
	const pkgPath = resolve(root, 'package.json')
	if (!existsSync(pkgPath)) return []
	try {
		const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'))
		const rawWorkspaces = Array.isArray(pkg.workspaces)
			? pkg.workspaces
			: Array.isArray(pkg.workspaces?.packages)
				? pkg.workspaces.packages
				: []
		const prefixes: string[] = []
		for (const pattern of rawWorkspaces) {
			if (typeof pattern !== 'string') continue
			const norm = pattern.replace(/\\/g, '/').replace(/\/+$/, '')
			if (norm === 'packages/*' || norm === 'packages/**') {
				prefixes.push('packages/')
			} else if (norm.startsWith('packages/')) {
				const clean = norm.replace(/\/\*+$/, '')
				prefixes.push(`${clean}/`)
			}
		}
		return prefixes
	} catch {
		return []
	}
}

function isWorkspacePackagePath(filePath: string, prefixes: string[]): boolean {
	return prefixes.some(prefix => filePath.startsWith(prefix))
}

/**
 * Returns sorted non-test, non-todo application file callers for a given file path.
 */
function getAppCallers(index: IWorkspaceIndex, filePath: string): string[] {
	const fileNode = index.graph.getNode(filePath)
	if (!fileNode) return []
	const callers = new Set<string>()
	for (const callerId of fileNode.usedBy) {
		const [callerFile] = callerId.split('#')
		if (!callerFile || callerFile === filePath) continue
		const callerRec = index.files.get(callerFile)
		if (!callerRec) continue
		if (callerRec.facts.kind === 'test' || callerRec.facts.kind === 'todo') continue
		callers.add(callerFile)
	}
	return Array.from(callers).sort()
}

/**
 * Extracts source code snippet for a line range and applies redaction.
 */
function extractSourceSnippet(
	root: string,
	relPath: string,
	lineStart: number,
	lineEnd: number
): string {
	const content = safeReadFile(root, relPath)
	if (!content) return ''

	// Redact full content prior to slicing so multi-line secrets (e.g. PEM private keys)
	// are caught even when a snippet starts or ends mid-block, while preserving line numbers.
	const redactedContent = redactSourceSecrets(content)
	const lines = redactedContent.split('\n')
	const startIdx = Math.max(0, lineStart - 1)
	const endIdx = Math.min(lines.length, lineEnd)
	const sliceLines = lines.slice(startIdx, endIdx)

	const formatted = sliceLines.map((line, idx) => {
		const currentLineNum = lineStart + idx
		return `${currentLineNum}: ${line}`
	})

	return formatted.join('\n')
}

/**
 * Handles 'overview' scope.
 */
function handleOverview(index: IWorkspaceIndex, format: 'text' | 'json'): string {
	const { frameworks, katluxPackages } = getProjectPackageInfo(index.root)

	let pageCount = 0
	let customCompCount = 0
	let providerCount = 0
	let routeCount = 0
	const katluxUsageCounts = new Map<string, number>()

	for (const record of index.files.values()) {
		if (record.facts.kind === 'test' || record.facts.kind === 'todo') continue
		if (record.facts.kind === 'vue-page') pageCount++
		if (record.facts.kind === 'vue-component') customCompCount++
		if (record.facts.providers) providerCount += record.facts.providers.length
		if (record.facts.routes) routeCount += record.facts.routes.length

		if (record.facts.katluxComponents) {
			for (const comp of record.facts.katluxComponents) {
				katluxUsageCounts.set(comp, (katluxUsageCounts.get(comp) || 0) + 1)
			}
		}
	}

	const topKatlux = Array.from(katluxUsageCounts.entries())
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.slice(0, 10)

	const totalRamMb = ((index.stats.memory.filesBytes + index.stats.memory.graphBytes) / (1024 * 1024)).toFixed(2)

	// Collect ready workarounds across the workspace
	const readyWorkarounds: Array<{
		file: string
		line: number
		packageName: string
		installedVersion?: string
		targetVersion: string
		operator: string
		taskId?: string
		message: string
	}> = []

	for (const [relPath, record] of index.files.entries()) {
		if (record.facts.annotations) {
			for (const ann of record.facts.annotations) {
				if (ann.packageGate && ann.packageGate.status === 'ready') {
					readyWorkarounds.push({
						file: relPath,
						line: ann.line,
						packageName: ann.packageGate.packageName,
						installedVersion: ann.packageGate.installedVersion,
						targetVersion: ann.packageGate.targetVersion,
						operator: ann.packageGate.operator,
						taskId: ann.taskId,
						message: ann.message
					})
				}
			}
		}
	}

	if (format === 'json') {
		const result: Record<string, any> = {
			frameworks,
			katluxPackages,
			counts: {
				pages: pageCount,
				customComponents: customCompCount,
				providers: providerCount,
				routes: routeCount,
				topKatluxComponents: Object.fromEntries(topKatlux)
			},
			index: {
				files: index.files.size,
				ramMb: Number(totalRamMb),
				coldMs: index.stats.coldMs,
				warmMs: index.stats.warmMs
			}
		}
		if (readyWorkarounds.length > 0) {
			result.actionableWorkarounds = readyWorkarounds
		}
		return JSON.stringify(result, null, 2)
	}

	const fwStr = Object.entries(frameworks).map(([k, v]) => `${k}@${v}`).join(', ') || 'Vue 3 / Nuxt'
	const katluxStr = Object.entries(katluxPackages).map(([k, v]) => `${k}@${v}`).join(', ') || 'Katlux Toolkit'
	const topCompStr = topKatlux.map(([name, count]) => `${name} (${count})`).join(', ') || 'None'

	const lines = [
		`[overview] Project: ${basename(index.root)}`,
		`  Framework: ${fwStr} | Packages: ${katluxStr}`,
		`  Counts: ${pageCount} pages, ${customCompCount} custom components, ${providerCount} providers, ${routeCount} server routes`,
		`  Top Katlux usages: ${topCompStr}`,
		`  Index: ${index.files.size} files, ${totalRamMb} MB RAM, cold ${index.stats.coldMs}ms / warm ${index.stats.warmMs}ms`,
		`  Hint: Use scope:'slice' target:'<entity>' for a cross-stack view, or scope:'stats' for memory & index diagnostics.`
	]

	if (readyWorkarounds.length > 0) {
		lines.push(`  ⚡ Actionable Workarounds (${readyWorkarounds.length} ready to refactor after package update):`)
		for (const w of readyWorkarounds) {
			const taskStr = w.taskId ? ` [${w.taskId}]` : ''
			lines.push(`    - ${w.file}:${w.line} [${w.packageName}@${w.installedVersion} ${w.operator} ${w.targetVersion}]${taskStr}: ${w.message}`)
		}
	}

	return lines.join('\n')
}

/**
 * Handles 'stats' scope.
 */
function handleStats(index: IWorkspaceIndex, format: 'text' | 'json'): string {
	const stats = index.stats
	const mem = stats.memory

	// File categories count
	const breakdown = {
		vuePages: 0,
		vueComponents: 0,
		routes: 0,
		composables: 0,
		providers: 0,
		types: 0,
		tests: 0,
		todo: 0,
		other: 0
	}

	let totalKatluxUsages = 0
	let customComponentsCount = 0
	let providerInstancesCount = 0
	let serverRoutesCount = 0
	let warningsCount = 0

	for (const record of index.files.values()) {
		switch (record.facts.kind) {
			case 'vue-page': breakdown.vuePages++; break
			case 'vue-component': breakdown.vueComponents++; break
			case 'server-route': breakdown.routes++; break
			case 'composable': breakdown.composables++; break
			case 'provider': breakdown.providers++; break
			case 'type-declaration': breakdown.types++; break
			case 'test': breakdown.tests++; break
			case 'todo': breakdown.todo++; break
			default: breakdown.other++; break
		}

		if (record.facts.katluxComponents) totalKatluxUsages += record.facts.katluxComponents.length
		if (record.facts.components) customComponentsCount += record.facts.components.length
		if (record.facts.providers) providerInstancesCount += record.facts.providers.length
		if (record.facts.routes) serverRoutesCount += record.facts.routes.length

		if (record.facts.componentUsages) {
			for (const u of record.facts.componentUsages) {
				if (u.warnings) warningsCount += u.warnings.length
			}
		}
	}

	// Graph edges breakdown
	let totalEdges = 0
	for (const node of index.graph.nodes.values()) {
		totalEdges += node.uses.size
	}

	if (format === 'json') {
		return JSON.stringify(
			{
				performance: {
					coldMs: stats.coldMs,
					warmMs: stats.warmMs,
					syncCount: stats.syncCount,
					lastSyncedAt: stats.lastSyncedAt,
					cached: stats.cached,
					reparsed: stats.reparsed,
					deleted: stats.deleted
				},
				memory: {
					filesBytes: mem.filesBytes,
					graphBytes: mem.graphBytes,
					externalTypesBytes: mem.externalTypesBytes,
					heapUsed: mem.heapUsed,
					heapTotal: mem.heapTotal,
					rss: mem.rss
				},
				filesAnalyzed: {
					totalIndexed: index.files.size,
					breakdown,
					skipped: stats.skipped
				},
				graph: {
					totalNodes: index.graph.nodes.size,
					totalEdges,
					totalKatluxUsages,
					customComponentsCount,
					providerInstancesCount,
					serverRoutesCount,
					warningsCount
				}
			},
			null,
			2
		)
	}

	const formatBytes = (b: number) => (b / 1024).toFixed(1) + ' KB'
	const formatMb = (b: number) => (b / (1024 * 1024)).toFixed(2) + ' MB'

	const lines = [
		`[stats] Workspace Index Diagnostics (${basename(index.root)})`,
		`1. Performance & Timing:`,
		`   Cold scan: ${stats.coldMs}ms | Warm sync: ${stats.warmMs}ms | Total syncs: ${stats.syncCount}`,
		`   Cache hits: ${stats.cached} unchanged, ${stats.reparsed} reparsed, ${stats.deleted} deleted`,
		`2. Memory (RAM) Usage:`,
		`   Layer 1 Files: ${formatBytes(mem.filesBytes)} | Layer 2 Graph: ${formatBytes(mem.graphBytes)} | External Types: ${formatBytes(mem.externalTypesBytes)}`,
		`   Node process: heapUsed ${formatMb(mem.heapUsed)} / heapTotal ${formatMb(mem.heapTotal)} | rss ${formatMb(mem.rss)}`,
		`3. Files Analyzed Breakdown (${index.files.size} indexed):`,
		`   Vue Pages: ${breakdown.vuePages} | Vue Components: ${breakdown.vueComponents} | Server Routes: ${breakdown.routes}`,
		`   Composables: ${breakdown.composables} | Providers: ${breakdown.providers} | Tests: ${breakdown.tests} | Tasks: ${breakdown.todo}`,
		`   Skipped: ${stats.skipped.gitignore} gitignored, ${stats.skipped.denylist} denylisted, ${stats.skipped.binary} binary, ${stats.skipped.oversized} oversized`,
		`4. Bidirectional Graph & Entities:`,
		`   Graph Nodes: ${index.graph.nodes.size} | Cross-stack Edges: ${totalEdges}`,
		`   Katlux Component Usages: ${totalKatluxUsages} | Custom Components: ${customComponentsCount}`,
		`   Provider Instances: ${providerInstancesCount} | Server Routes: ${serverRoutesCount}`,
		`   Flagged Warnings: ${warningsCount}`
	]

	return lines.join('\n')
}

/**
 * Formats component definition metadata (declaredProps, declaredEmits, declaredSlots) into a compact string.
 */
function formatComponentDefinitionLine(
	declaredProps?: string[],
	declaredEmits?: string[],
	declaredSlots?: string[]
): string | null {
	const parts: string[] = []
	if (declaredProps && declaredProps.length > 0) {
		parts.push(`props: [ ${declaredProps.join(', ')} ]`)
	}
	if (declaredEmits && declaredEmits.length > 0) {
		parts.push(`emits: [ ${declaredEmits.join(', ')} ]`)
	}
	if (declaredSlots && declaredSlots.length > 0) {
		parts.push(`slots: [ ${declaredSlots.map(s => `#${s}`).join(', ')} ]`)
	}
	return parts.length > 0 ? parts.join(' | ') : null
}

/**
 * Handles 'components' scope.
 */
function handleComponents(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const results: Array<{
		filePath: string
		usages: IComponentUsageFact[]
		declaredProps?: string[]
		declaredEmits?: string[]
		declaredSlots?: string[]
		styles?: any
		usedBy?: string[]
		isDefiningMatch?: boolean
	}> = []

	const targetLower = target?.toLowerCase()

	// Sort file paths deterministically
	const sortedPaths = Array.from(index.files.keys()).sort()

	for (const relPath of sortedPaths) {
		const record = index.files.get(relPath)!
		if (record.facts.kind === 'test' || record.facts.kind === 'todo') continue

		const isVueFile = record.facts.kind === 'vue-component' || record.facts.kind === 'vue-page'
		const declaredProps = record.facts.declaredProps
		const declaredEmits = record.facts.declaredEmits
		const declaredSlots = record.facts.declaredSlots
		const hasDefinitions = Boolean(
			(declaredProps && declaredProps.length > 0) ||
			(declaredEmits && declaredEmits.length > 0) ||
			(declaredSlots && declaredSlots.length > 0)
		)
		const fileMatchesTarget = Boolean(targetLower && relPath.toLowerCase().includes(targetLower))
		const allUsages = record.facts.componentUsages || []

		const matchedUsages = allUsages.filter(u => {
			if (!targetLower) return true
			return (
				u.name.toLowerCase().includes(targetLower) ||
				u.rawName.toLowerCase().includes(targetLower) ||
				relPath.toLowerCase().includes(targetLower)
			)
		})

		const includeLeafComponent =
			(targetLower && fileMatchesTarget && isVueFile) ||
			(!targetLower && record.facts.kind === 'vue-component' && hasDefinitions)

		if (matchedUsages.length > 0 || includeLeafComponent) {
			const usedBy = getAppCallers(index, relPath)
			const fileStem = basename(relPath, '.vue').toLowerCase()
			const isDefiningMatch = Boolean(
				targetLower &&
				isVueFile &&
				(relPath.toLowerCase().includes(targetLower) || fileStem === targetLower)
			)

			results.push({
				filePath: relPath,
				usages: matchedUsages,
				declaredProps: declaredProps && declaredProps.length > 0 ? declaredProps : undefined,
				declaredEmits: declaredEmits && declaredEmits.length > 0 ? declaredEmits : undefined,
				declaredSlots: declaredSlots && declaredSlots.length > 0 ? declaredSlots : undefined,
				styles: record.facts.styles,
				usedBy: usedBy.length > 0 ? usedBy : undefined,
				isDefiningMatch
			})
		}
	}

	if (results.length === 0) {
		return `No components matched target: "${target || ''}".`
	}

	// Prioritize defining component file(s) before caller pages
	results.sort((a, b) => {
		const aDef = a.isDefiningMatch ? 0 : 1
		const bDef = b.isDefiningMatch ? 0 : 1
		return aDef - bDef || a.filePath.localeCompare(b.filePath)
	})

	const startIdx = Math.min(offset, results.length)
	const endIdx = Math.min(offset + limit, results.length)
	const sliced = results.slice(startIdx, endIdx)

	if (format === 'json') {
		return JSON.stringify(
			{
				total: results.length,
				offset,
				limit,
				components: sliced.map(({ isDefiningMatch: _flag, ...rest }) => rest)
			},
			null,
			2
		)
	}

	const outputBlocks: string[] = []
	const showingRange = (offset > 0 || results.length > limit)
		? ` (showing ${startIdx + 1}–${endIdx} of ${results.length})`
		: ''
	const header = target
		? `[components] Matched components for "${target}": ${results.length}${showingRange}`
		: `[components] Matched components: ${results.length}${showingRange}`
	outputBlocks.push(header)

	let currentChars = header.length
	let truncatedCount = 0

	for (let i = 0; i < sliced.length; i++) {
		if (currentChars >= MAX_TEXT_CHARS) {
			truncatedCount = results.length - (startIdx + i)
			break
		}

		const item = sliced[i]
		const blockLines: string[] = [`[components] ${item.filePath}`]

		const defLine = formatComponentDefinitionLine(item.declaredProps, item.declaredEmits, item.declaredSlots)
		if (defLine) {
			blockLines.push(`  definition: ${defLine}`)
		}

		for (const u of item.usages) {
			const propStr = u.props.length > 0 ? u.props.map(p => `${p.isBound ? ':' : ''}${p.name}${p.value !== undefined ? `="${p.value}"` : ''}`).join(', ') : 'none'
			const slotStr = u.slots.length > 0 ? u.slots.map(s => `#${s.name}`).join(', ') : ''
			const evtStr = u.events.length > 0 ? u.events.map(e => `@${e.name}`).join(', ') : ''

			let lineInfo = `  L${u.lineStart}-L${u.lineEnd} <${u.name}> props: { ${propStr} }`
			if (slotStr) lineInfo += ` slots: [ ${slotStr} ]`
			if (evtStr) lineInfo += ` events: [ ${evtStr} ]`
			if (u.dataProviderBinding) lineInfo += ` [boundTo: ${u.dataProviderBinding}]`
			blockLines.push(lineInfo)

			if (u.warnings) {
				for (const w of u.warnings) {
					blockLines.push(`    [warning] ${w}`)
				}
			}
		}

		if (item.styles?.tokens && item.styles.tokens.length > 0) {
			blockLines.push(`  tokens: ${item.styles.tokens.join(', ')}`)
		}

		if (item.usedBy && item.usedBy.length > 0) {
			if (item.usedBy.length > 5) {
				blockLines.push(`  usedBy: ${item.usedBy.length} files (top 5: ${item.usedBy.slice(0, 5).join(', ')})`)
			} else {
				blockLines.push(`  usedBy: ${item.usedBy.join(', ')}`)
			}
		}

		const blockText = blockLines.join('\n')
		currentChars += blockText.length
		outputBlocks.push(blockText)
	}

	const remaining = truncatedCount > 0 ? truncatedCount : results.length - endIdx
	if (remaining > 0) {
		const suggestedTarget = target ? target : 'KDatatable'
		outputBlocks.push(`… ${remaining} more (truncated) — narrow with target:"${suggestedTarget}" or pass offset=${endIdx}`)
	}

	return outputBlocks.join('\n')
}

/**
 * Handles 'providers' scope.
 */
function handleProviders(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const results: Array<{
		filePath: string
		providers: IProviderFact[]
	}> = []

	const targetLower = target?.toLowerCase()
	const sortedPaths = Array.from(index.files.keys()).sort()

	for (const relPath of sortedPaths) {
		const record = index.files.get(relPath)!
		if (record.facts.kind === 'test' || record.facts.kind === 'todo') continue
		if (!record.facts.providers || record.facts.providers.length === 0) continue

		const matchedProviders = record.facts.providers.filter(p => {
			if (!targetLower) return true
			return (
				p.name.toLowerCase().includes(targetLower) ||
				p.type.toLowerCase().includes(targetLower) ||
				(p.apiUrl?.url && p.apiUrl.url.toLowerCase().includes(targetLower)) ||
				relPath.toLowerCase().includes(targetLower)
			)
		})

		if (matchedProviders.length > 0) {
			results.push({
				filePath: relPath,
				providers: matchedProviders
			})
		}
	}

	if (results.length === 0) {
		return `No providers matched target: "${target || ''}".`
	}

	const startIdx = Math.min(offset, results.length)
	const endIdx = Math.min(offset + limit, results.length)
	const sliced = results.slice(startIdx, endIdx)

	if (format === 'json') {
		return JSON.stringify(
			{
				total: results.length,
				offset,
				limit,
				providers: sliced
			},
			null,
			2
		)
	}

	const outputBlocks: string[] = []
	const showingRange = (offset > 0 || results.length > limit)
		? ` (showing ${startIdx + 1}–${endIdx} of ${results.length})`
		: ''
	const header = target
		? `[providers] Matched providers for "${target}": ${results.length}${showingRange}`
		: `[providers] Matched providers: ${results.length}${showingRange}`
	outputBlocks.push(header)

	let currentChars = header.length
	let truncatedCount = 0

	for (let i = 0; i < sliced.length; i++) {
		if (currentChars >= MAX_TEXT_CHARS) {
			truncatedCount = results.length - (startIdx + i)
			break
		}

		const item = sliced[i]
		const blockLines: string[] = [`[providers] ${item.filePath}`]

		for (const p of item.providers) {
			const optsStr = p.options ? JSON.stringify(p.options).replace(/"/g, '') : '{}'
			blockLines.push(`  L${p.lineStart ?? 1}-L${p.lineEnd ?? 1} ${p.name} = ${p.type} ${optsStr}`)

			if (p.apiUrl) {
				const conf = p.apiUrl.confidence
				if (p.apiUrl.routeFilePath) {
					blockLines.push(
						`    apiUrl ${conf} '${p.apiUrl.url}' -> ${p.apiUrl.routeFilePath} L${p.apiUrl.routeLineStart ?? 1}-L${p.apiUrl.routeLineEnd ?? 1}`
					)
				} else if (p.apiUrl.candidates && p.apiUrl.candidates.length > 0) {
					blockLines.push(
						`    apiUrl ${conf} '${p.apiUrl.url}' -> candidates: ${p.apiUrl.candidates.join(', ')}`
					)
				} else {
					blockLines.push(`    apiUrl ${conf} '${p.apiUrl.url}'`)
				}
			}

			if (p.deprecated) {
				blockLines.push(`    [deprecated] ${p.deprecated}`)
			}

			// Show reverse usage (which components / pages use this provider)
			const provSymbolId = `${item.filePath}#${p.name}`
			const node = index.graph.getNode(provSymbolId)
			if (node && node.usedBy.size > 0) {
				const usedByList = Array.from(node.usedBy).sort()
				blockLines.push(`    usedBy: ${usedByList.join(', ')}`)
			}
		}

		const blockText = blockLines.join('\n')
		currentChars += blockText.length
		outputBlocks.push(blockText)
	}

	const remaining = truncatedCount > 0 ? truncatedCount : results.length - endIdx
	if (remaining > 0) {
		const suggestedTarget = target ? target : 'orders'
		outputBlocks.push(`… ${remaining} more (truncated) — narrow with target:"${suggestedTarget}" or pass offset=${endIdx}`)
	}

	return outputBlocks.join('\n')
}

/**
 * Handles 'presets' scope (theme presets, component overrides, contract drift, and tokens).
 */
function handlePresets(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const analysis = analyzePresets(index.files)
	const targetLower = target?.toLowerCase()

	// Filter overrides if target
	let overrides = analysis.presets.flatMap(p =>
		p.overrides.map(o => ({ preset: p.name, override: o }))
	)
	if (targetLower) {
		overrides = overrides.filter(
			item =>
				item.override.componentName.toLowerCase().includes(targetLower) ||
				item.override.filePath.toLowerCase().includes(targetLower) ||
				item.preset.toLowerCase().includes(targetLower)
		)
	}

	// Filter tokens if target
	let tokens = Array.from(analysis.tokenUsage.entries())
	if (targetLower) {
		tokens = tokens.filter(
			([tok, info]) =>
				tok.toLowerCase().includes(targetLower) ||
				info.definedIn.some(f => f.toLowerCase().includes(targetLower)) ||
				info.usedIn.some(f => f.toLowerCase().includes(targetLower))
		)
	}

	const startO = Math.min(offset, overrides.length)
	const endO = Math.min(offset + limit, overrides.length)
	const startT = Math.min(offset, tokens.length)
	const endT = Math.min(offset + limit, tokens.length)

	if (format === 'json') {
		return JSON.stringify(
			{
				activePreset: analysis.activePreset,
				cascade: analysis.cascade,
				presets: analysis.presets,
				totalOverrides: overrides.length,
				totalTokens: tokens.length,
				offset,
				limit,
				overrides: overrides.slice(startO, endO),
				tokens: Object.fromEntries(tokens.slice(startT, endT)),
				unknownTokens: Object.fromEntries(analysis.unknownTokens)
			},
			null,
			2
		)
	}

	const lines: string[] = [
		`Active Preset: ${analysis.activePreset} (cascade: ${analysis.cascade.join(' -> ')})`,
		`Discovered Presets (${analysis.presets.length}):`
	]

	for (const p of analysis.presets) {
		lines.push(`  - ${p.name}: ${p.path}${p.isWorkspacePackage ? ' (workspace package)' : ''}`)
	}

	const showingOStr = (offset > 0 || overrides.length > limit) ? ` (showing ${startO + 1}–${endO} of ${overrides.length})` : ''
	lines.push(`\nPreset Component Overrides (${overrides.length}${showingOStr}):`)
	if (overrides.length === 0) {
		lines.push(`  None`)
	} else {
		for (const item of overrides.slice(startO, endO)) {
			const o = item.override
			lines.push(`  [presets/${item.preset}] ${o.filePath} L${o.lineStart}-L${o.lineEnd} <${o.componentName}>`)
			lines.push(`    status: ${o.status}`)
			if (o.driftWarnings && o.driftWarnings.length > 0) {
				for (const w of o.driftWarnings) {
					lines.push(`    ! contract drift: ${w}`)
				}
			}
		}
		if (endO < overrides.length) {
			lines.push(`  … ${overrides.length - endO} more overrides (truncated) — pass offset=${endO}`)
		}
	}

	const showingTStr = (offset > 0 || tokens.length > limit) ? ` (showing ${startT + 1}–${endT} of ${tokens.length})` : ''
	lines.push(`\nCSS Variables & Design Tokens (${tokens.length}${showingTStr}):`)
	if (tokens.length === 0) {
		lines.push(`  None`)
	} else {
		for (const [tok, info] of tokens.slice(startT, endT)) {
			let line = `  ${tok}`
			if (info.definedIn.length > 0) {
				line += ` (defined in ${info.definedIn.join(', ')})`
			}
			if (info.usedIn.length > 0) {
				line += ` -> used by ${info.usedIn.length} file(s)`
			}
			lines.push(line)
		}
		if (endT < tokens.length) {
			lines.push(`  … ${tokens.length - endT} more tokens (truncated) — pass offset=${endT}`)
		}
	}

	let unknownTokens = Array.from(analysis.unknownTokens.entries())
	if (targetLower) {
		unknownTokens = unknownTokens.filter(([tok]) => tok.toLowerCase().includes(targetLower))
	}

	if (unknownTokens.length > 0) {
		lines.push(`\n! Unknown Design Tokens (${unknownTokens.length}) [not in tokens.manifest.json]:`)
		for (const [tok, files] of unknownTokens.slice(0, 10)) {
			lines.push(`  ${tok} (used in: ${files.slice(0, 3).join(', ')})`)
		}
		if (unknownTokens.length > 10) {
			lines.push(`  … ${unknownTokens.length - 10} more unknown tokens (truncated)`)
		}
	}

	return lines.join('\n')
}

/**
 * Handles 'types' scope (Katlux-connected and workspace TypeScript types, classes, interfaces, and enums).
 */
function handleTypes(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const targetLower = target?.toLowerCase()
	const results: Array<{
		filePath: string
		type: ITypeFact
		usedBy: string[]
	}> = []

	// Collect types from files
	const sortedFiles = Array.from(index.files.keys()).sort()
	for (const filePath of sortedFiles) {
		const rec = index.files.get(filePath)!
		if (rec.facts.kind === 'test' || rec.facts.kind === 'todo') continue
		if (!rec.facts.types || rec.facts.types.length === 0) continue

		for (const t of rec.facts.types) {
			let matched = false
			if (targetLower) {
				matched =
					t.name.toLowerCase().includes(targetLower) ||
					filePath.toLowerCase().includes(targetLower)
			} else {
				matched = Boolean(t.isKatluxConnected)
			}

			if (matched) {
				const node = index.graph.getNode(`${filePath}#${t.name}`) || index.graph.getNode(`type#${t.name}`)
				const callers = new Set<string>()
				if (node) {
					for (const callerId of node.usedBy) {
						const [callerFile] = callerId.split('#')
						if (callerFile !== filePath && !callerFile.startsWith('type#') && index.files.has(callerFile)) {
							callers.add(callerFile)
						}
					}
				}
				results.push({
					filePath,
					type: t,
					usedBy: Array.from(callers).sort()
				})
			}
		}
	}

	// Also check external types if target provided
	let externalTypeResult: IExternalTypeDeclaration | null = null
	if (targetLower && results.length === 0) {
		// Check external packages imported in files
		for (const rec of index.files.values()) {
			for (const imp of rec.imports) {
				const matchingSpec = imp.specifiers.find(
					s => s.imported.toLowerCase() === targetLower || s.local.toLowerCase() === targetLower
				)
				if (
					matchingSpec &&
					!imp.source.startsWith('.') &&
					!imp.source.startsWith('~/') &&
					!imp.source.startsWith('@/')
				) {
					const extSymbol = matchingSpec.imported
					const cached = index.externalTypes.get(`${imp.source}#${extSymbol}`)
					if (cached) {
						externalTypeResult = cached
						break
					}
					externalTypeResult = resolveExternalTypeDeclaration(index.root, imp.source, extSymbol)
					if (externalTypeResult) {
						index.externalTypes.set(`${imp.source}#${extSymbol}`, externalTypeResult)
						break
					}
				}
			}
			if (externalTypeResult) break
		}
	}

	const startIdx = Math.min(offset, results.length)
	const endIdx = Math.min(offset + limit, results.length)

	if (format === 'json') {
		return JSON.stringify(
			{
				total: results.length + (externalTypeResult ? 1 : 0),
				offset,
				limit,
				types: results.slice(startIdx, endIdx),
				externalType: externalTypeResult
			},
			null,
			2
		)
	}

	const outputBlocks: string[] = []
	const showingStr = (offset > 0 || results.length > limit)
		? ` (showing ${startIdx + 1}–${endIdx} of ${results.length})`
		: ''
	const header = target
		? `[types] Matching Types & Interfaces for "${target}" (${results.length}${showingStr}):`
		: `[types] Katlux-Connected Types & Interfaces (${results.length}${showingStr}):`
	outputBlocks.push(header)

	if (results.length === 0 && !externalTypeResult) {
		outputBlocks.push(
			target
				? `  No types or interfaces matched target "${target}".`
				: `  No Katlux-connected types found. Specify target="<Name>" to search all types.`
		)
	}

	for (const item of results.slice(startIdx, endIdx)) {
		const t = item.type
		const usedByStr = item.usedBy.length > 0 ? ` (used by: ${item.usedBy.join(', ')})` : ''
		const depStr = t.deprecated ? ` [deprecated: ${t.deprecated}]` : ''
		let headerLine: string
		if (t.kind === 'function') {
			const sig = t.signature || '()'
			headerLine = `  fn ${t.name}${sig}${depStr}${usedByStr} [L${t.lineStart ?? 1}-L${t.lineEnd ?? 1}]`
		} else {
			headerLine = `  L${t.lineStart ?? 1}-L${t.lineEnd ?? 1} ${t.kind} ${t.name}${depStr}${usedByStr}`
		}
		const blockLines = [
			`[types] ${item.filePath}`,
			headerLine
		]

		if (t.members && t.members.length > 0) {
			for (const m of t.members.slice(0, 15)) {
				const mDep = m.deprecated ? ` [deprecated: ${m.deprecated}]` : ''
				const rangeStr = (m.lineStart && m.lineEnd) ? ` [L${m.lineStart}-L${m.lineEnd}]` : ''
				if (m.signature) {
					blockLines.push(`    ${m.name}${m.signature}${mDep}${rangeStr}`)
				} else if (m.type) {
					blockLines.push(`    ${m.name}${m.optional ? '?' : ''}: ${m.type}${mDep}${rangeStr}`)
				} else {
					blockLines.push(`    ${m.name}${mDep}${rangeStr}`)
				}
			}
			if (t.members.length > 15) {
				blockLines.push(`    … and ${t.members.length - 15} more members`)
			}
		}

		outputBlocks.push(blockLines.join('\n'))
	}

	if (endIdx < results.length) {
		outputBlocks.push(`… ${results.length - endIdx} more types (truncated) — narrow with target:"${target || ''}" or pass offset=${endIdx}`)
	}

	if (externalTypeResult) {
		const ext = externalTypeResult
		const extDep = ext.deprecated ? ` [deprecated: ${ext.deprecated}]` : ''
		const blockLines = [
			`[external-type] ${ext.packageName}#${ext.symbolName} (${ext.filePath})`,
			`  ${ext.kind} ${ext.symbolName}${extDep}`
		]
		for (const f of ext.fields.slice(0, 15)) {
			const fDep = f.deprecated ? ` [deprecated: ${f.deprecated}]` : ''
			blockLines.push(`    ${f.name}${f.optional ? '?' : ''}: ${f.type || 'any'}${fDep}`)
		}
		outputBlocks.push(blockLines.join('\n'))
	}

	return outputBlocks.join('\n\n')
}

/**
 * Retrieves all alterations recorded across any file for a specific table.
 */
function getTableAlterations(index: IWorkspaceIndex, tableName: string): IDatabaseAlteration[] {
	const alts: IDatabaseAlteration[] = []
	for (const rec of index.files.values()) {
		if (rec.facts.database?.alterations) {
			for (const a of rec.facts.database.alterations) {
				if (a.tableName === tableName) {
					alts.push(a)
				}
			}
		}
	}
	return alts
}

/**
 * Retrieves total seed INSERT statements count for a specific table across all seed files.
 */
function getTableSeedCount(index: IWorkspaceIndex, tableName: string): number {
	let count = 0
	for (const rec of index.files.values()) {
		if (rec.facts.database?.seedInserts?.[tableName]) {
			count += rec.facts.database.seedInserts[tableName]
		}
	}
	return count
}

/**
 * Handles 'sql' scope (database schemas, tables, collections, alterations, and embedded queries).
 */
function handleDatabase(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	offset: number = 0,
	format: 'text' | 'json' = 'text'
): string {
	const targetLower = target?.toLowerCase()
	const results: Array<{
		filePath: string
		table: IDatabaseTableFact
	}> = []
	const embeddedQueries: Array<{
		filePath: string
		query: IEmbeddedQueryFact
	}> = []

	const sortedFiles = Array.from(index.files.keys()).sort()
	for (const filePath of sortedFiles) {
		const rec = index.files.get(filePath)!
		if (rec.facts.kind === 'test' || rec.facts.kind === 'todo') continue

		// 1. Check database schemas (SQL DDL, ORM, NoSQL)
		if (rec.facts.database?.schemas && rec.facts.database.schemas.length > 0) {
			for (const s of rec.facts.database.schemas) {
				let matched = false
				if (targetLower) {
					matched =
						s.name.toLowerCase().includes(targetLower) ||
						filePath.toLowerCase().includes(targetLower) ||
						s.columns.some(c => c.name.toLowerCase().includes(targetLower))
				} else {
					matched = true
				}

				if (matched) {
					results.push({
						filePath,
						table: s
					})
				}
			}
		}

		// 2. Check alterations matching target
		if (rec.facts.database?.alterations) {
			for (const alt of rec.facts.database.alterations) {
				if (
					targetLower &&
					((alt.tableName && alt.tableName.toLowerCase().includes(targetLower)) ||
					(alt.columnName && alt.columnName.toLowerCase().includes(targetLower)) ||
					alt.statement.toLowerCase().includes(targetLower))
				) {
					if (alt.tableName && !results.some(r => r.table.name === alt.tableName)) {
						const dbNode = index.graph.getNode(`db#${alt.tableName}`)
						if (dbNode && dbNode.metadata?.columns) {
							results.push({
								filePath: dbNode.filePath,
								table: {
									name: alt.tableName,
									kind: dbNode.kind === 'database-collection' ? 'collection' : dbNode.kind === 'database-view' ? 'view' : 'table',
									source: dbNode.metadata.source || 'sql',
									lineStart: dbNode.metadata.lineStart,
									lineEnd: dbNode.metadata.lineEnd,
									columns: dbNode.metadata.columns
								}
							})
						}
					}
				}
			}
		}

		// 3. Check embedded queries
		if (rec.facts.database?.queries) {
			for (const q of rec.facts.database.queries) {
				let matched = false
				if (targetLower) {
					matched =
						q.target.toLowerCase().includes(targetLower) ||
						q.operation.toLowerCase().includes(targetLower) ||
						filePath.toLowerCase().includes(targetLower)
				} else {
					matched = true
				}

				if (matched) {
					embeddedQueries.push({
						filePath,
						query: q
					})
				}
			}
		}
	}

	const startIdx = Math.min(offset, results.length)
	const endIdx = Math.min(offset + limit, results.length)
	const startQ = Math.min(offset, embeddedQueries.length)
	const endQ = Math.min(offset + limit, embeddedQueries.length)

	if (format === 'json') {
		return JSON.stringify(
			{
				totalTables: results.length,
				totalQueries: embeddedQueries.length,
				offset,
				limit,
				tables: results.slice(startIdx, endIdx),
				embeddedQueries: embeddedQueries.slice(startQ, endQ)
			},
			null,
			2
		)
	}

	const outputBlocks: string[] = []
	const showingStr = (offset > 0 || results.length > limit)
		? ` (showing ${startIdx + 1}–${endIdx} of ${results.length})`
		: ''
	const header = `[database] Database Schemas, Tables & Collections (${results.length}${showingStr}):`
	outputBlocks.push(header)

	if (results.length === 0 && embeddedQueries.length === 0) {
		outputBlocks.push(
			target
				? `  No tables, collections, or embedded queries matched target "${target}".`
				: `  No database schemas or queries found in project.`
		)
	}

	for (const item of results.slice(startIdx, endIdx)) {
		const t = item.table
		const blockLines = [
			`[database] ${item.filePath} (${t.source})`,
			`  ${t.kind} ${t.name} (${t.columns.length} columns/fields) L${t.lineStart ?? 1}-L${t.lineEnd ?? 1}`
		]

		for (const col of t.columns) {
			const tags: string[] = []
			if (col.isPrimaryKey) tags.push('PK')
			if (col.isUnique) tags.push('unique')
			if (col.isForeignKey) tags.push(col.references ? `ref: ${col.references}` : 'FK')
			if (col.isNullable) tags.push('nullable')

			const tagStr = tags.length > 0 ? ` [${tags.join(', ')}]` : ''
			blockLines.push(`    ${col.name}: ${col.type}${tagStr}`)
		}

		// Alterations for this table
		const alts = getTableAlterations(index, t.name)
		for (const alt of alts) {
			blockLines.push(`    + altered in ${alt.filePath}:L${alt.line} (${alt.statement})`)
		}

		// Seed data count
		const seedCount = getTableSeedCount(index, t.name)
		if (seedCount) {
			blockLines.push(`    + seed data: ${seedCount} INSERT statements`)
		}

		outputBlocks.push(blockLines.join('\n'))
	}

	if (endIdx < results.length) {
		outputBlocks.push(`… ${results.length - endIdx} more tables (truncated) — pass offset=${endIdx}`)
	}

	if (embeddedQueries.length > 0) {
		const showingQStr = ` (showing ${startQ + 1}–${endQ} of ${embeddedQueries.length})`
		const queryHeader = `[database-queries] Embedded SQL & NoSQL Queries (${embeddedQueries.length}${showingQStr}):`
		const queryLines = [queryHeader]
		for (const item of embeddedQueries.slice(startQ, endQ)) {
			const q = item.query
			queryLines.push(`  ${item.filePath}:L${q.line} (${q.kind}) ${q.operation} -> ${q.target} [${q.confidence}]`)
		}
		if (endQ < embeddedQueries.length) {
			queryLines.push(`  … ${embeddedQueries.length - endQ} more queries (truncated) — pass offset=${endQ}`)
		}
		outputBlocks.push(queryLines.join('\n'))
	}

	return outputBlocks.join('\n\n')
}

function stripCodeExt(filePath: string): string {
	return basename(filePath).replace(/\.(vue|ts|js|mjs)$/i, '').toLowerCase()
}

function stripTestExt(filePath: string): string {
	return basename(filePath).replace(/\.(spec|test)\.(ts|js|mjs)$/i, '').toLowerCase()
}

function resolveImportPathForMatch(filePath: string, files: Map<string, IFileRecord>): string | undefined {
	if (files.has(filePath)) return filePath
	for (const ext of ['.ts', '.js', '.mjs', '.vue', '/index.ts', '/index.js', '/index.vue']) {
		if (files.has(`${filePath}${ext}`)) return `${filePath}${ext}`
	}
	return undefined
}

/**
 * Finds test files related to matched/seed files by import graph, sibling naming, or stem convention.
 */
function collectRelatedTests(
	index: IWorkspaceIndex,
	seedFiles: Set<string>,
	matchedFiles: Set<string>,
	matchedTests: Set<string>
): void {
	const seedEntries = Array.from(seedFiles).map(seed => ({
		path: seed,
		dir: dirname(seed),
		base: basename(seed).toLowerCase(),
		stem: stripCodeExt(seed)
	}))

	for (const [testPath, testRec] of index.files.entries()) {
		if (testRec.facts.kind !== 'test') continue
		if (matchedTests.has(testPath)) continue

		// 1. Import match against matchedFiles or seedFiles
		let isRelated = false
		for (const imp of testRec.imports) {
			if (imp.resolvedPath) {
				const resolved = resolveImportPathForMatch(imp.resolvedPath, index.files)
				if (resolved && matchedFiles.has(resolved)) {
					isRelated = true
					break
				}
			}
			const sourceLower = imp.source.toLowerCase()
			if (
				seedEntries.some(
					s =>
						s.stem.length > 3 &&
						(sourceLower.endsWith(`/${s.stem}`) || sourceLower.endsWith(`/${s.base}`))
				)
			) {
				isRelated = true
				break
			}
		}

		// 2. Sibling or stem naming match against seedFiles
		if (!isRelated && seedEntries.length > 0) {
			const testDir = dirname(testPath)
			const testStem = stripTestExt(testPath)
			for (const s of seedEntries) {
				const isSiblingDir =
					testDir === s.dir ||
					testDir === `${s.dir}/__tests__` ||
					(s.dir === '.' && testDir === '__tests__')
				const stemMatches = testStem === s.stem || testStem.startsWith(`${s.stem}.`)
				if (isSiblingDir && stemMatches) {
					isRelated = true
					break
				}
				if (!isSiblingDir && s.stem.length > 3 && s.stem !== 'index' && stemMatches) {
					isRelated = true
					break
				}
			}
		}

		if (isRelated) {
			matchedTests.add(testPath)
		}
	}
}

/**
 * Handles 'slice' scope (bidirectional cross-stack inspection).
 */
function handleSlice(
	index: IWorkspaceIndex,
	target: string,
	includeCode: boolean,
	includeGit: boolean,
	limit: number = 30,
	format: 'text' | 'json'
): string {
	const targetLower = target.trim().toLowerCase()
	const matchedFiles = new Set<string>()
	const directFileMatches = new Set<string>()
	const usageOnlyFiles = new Set<string>()
	const usageOnlyComponents: Array<{ file: string; usage: IComponentUsageFact }> = []
	const matchedTests = new Set<string>()
	const matchedProviders: Array<{ file: string; fact: IProviderFact }> = []
	const matchedComponents: Array<{ file: string; usage: IComponentUsageFact }> = []
	const matchedRoutes: Array<{ file: string; route: IRouteFact }> = []
	const matchedTokens = new Set<string>()
	const matchedClasses = new Set<string>()
	const matchedTasks = new Set<string>()

	// 1. Direct symbol / file matching
	for (const [relPath, record] of index.files.entries()) {
		if (record.facts.kind === 'todo') continue

		const fileMatches = relPath.toLowerCase().includes(targetLower)

		if (record.facts.kind === 'test') {
			const taskMatch = record.facts.todoTasks?.some(t => t.toLowerCase().includes(targetLower))
			if (fileMatches || taskMatch) {
				matchedTests.add(relPath)
			}
			continue
		}

		if (fileMatches) {
			matchedFiles.add(relPath)
			directFileMatches.add(relPath)
		}

		// Match pages & components
		if (record.facts.componentUsages) {
			for (const u of record.facts.componentUsages) {
				if (fileMatches) {
					matchedComponents.push({ file: relPath, usage: u })
					matchedFiles.add(relPath)
				} else if (
					u.name.toLowerCase().includes(targetLower) ||
					u.rawName.toLowerCase().includes(targetLower) ||
					(u.dataProviderBinding && u.dataProviderBinding.toLowerCase().includes(targetLower))
				) {
					usageOnlyComponents.push({ file: relPath, usage: u })
					usageOnlyFiles.add(relPath)
				}
			}
		}

		// Match providers
		if (record.facts.providers) {
			for (const p of record.facts.providers) {
				if (
					fileMatches ||
					p.name.toLowerCase().includes(targetLower) ||
					p.type.toLowerCase().includes(targetLower) ||
					(p.apiUrl?.url && p.apiUrl.url.toLowerCase().includes(targetLower))
				) {
					matchedProviders.push({ file: relPath, fact: p })
					matchedFiles.add(relPath)
				}
			}
		}

		// Match server routes
		if (record.facts.routes) {
			for (const r of record.facts.routes) {
				if (fileMatches || r.path.toLowerCase().includes(targetLower)) {
					matchedRoutes.push({ file: relPath, route: r })
					matchedFiles.add(relPath)
				}
			}
		}

		// Match styles / tokens / classes
		if (record.facts.styles) {
			if (record.facts.styles.tokens) {
				for (const tok of record.facts.styles.tokens) {
					if (tok.toLowerCase().includes(targetLower)) {
						matchedTokens.add(tok)
						matchedFiles.add(relPath)
					}
				}
			}
			if (record.facts.styles.classes) {
				for (const cls of record.facts.styles.classes) {
					if (cls.toLowerCase().includes(targetLower)) {
						matchedClasses.add(cls)
						matchedFiles.add(relPath)
					}
				}
			}
		}

		// Match database schemas & models
		if (record.facts.database?.schemas) {
			for (const s of record.facts.database.schemas) {
				if (
					fileMatches ||
					s.name.toLowerCase().includes(targetLower) ||
					s.columns.some(c => c.name.toLowerCase().includes(targetLower))
				) {
					matchedFiles.add(relPath)
				}
			}
		}

		// Match database alterations
		if (record.facts.database?.alterations) {
			for (const alt of record.facts.database.alterations) {
				if (
					fileMatches ||
					(alt.tableName && alt.tableName.toLowerCase().includes(targetLower)) ||
					(alt.columnName && alt.columnName.toLowerCase().includes(targetLower)) ||
					alt.statement.toLowerCase().includes(targetLower)
				) {
					matchedFiles.add(relPath)
				}
			}
		}

		// Match database embedded queries
		if (record.facts.database?.queries) {
			for (const q of record.facts.database.queries) {
				if (
					fileMatches ||
					q.target.toLowerCase().includes(targetLower) ||
					q.operation.toLowerCase().includes(targetLower)
				) {
					matchedFiles.add(relPath)
				}
			}
		}

		// Match types & classes
		if (record.facts.types) {
			for (const t of record.facts.types) {
				if (
					fileMatches ||
					t.name.toLowerCase().includes(targetLower) ||
					(t.members && t.members.some(m => m.name.toLowerCase().includes(targetLower)))
				) {
					matchedFiles.add(relPath)
				}
			}
		}

		// Match TODO / issue keys
		if (record.facts.todoTasks) {
			for (const t of record.facts.todoTasks) {
				if (t.toLowerCase().includes(targetLower) || fileMatches) {
					matchedTasks.add(t)
				}
			}
		}

		// Match annotations & workarounds
		if (record.facts.annotations) {
			for (const ann of record.facts.annotations) {
				if (
					fileMatches ||
					ann.message.toLowerCase().includes(targetLower) ||
					(ann.taskId && ann.taskId.toLowerCase().includes(targetLower)) ||
					(ann.packageGate && ann.packageGate.packageName.toLowerCase().includes(targetLower))
				) {
					matchedFiles.add(relPath)
					if (ann.taskId) {
						matchedTasks.add(ann.taskId)
					}
				}
			}
		}
	}

	const hasDirectComponentMatch = Array.from(directFileMatches).some(
		f => index.files.get(f)?.facts.kind === 'vue-component'
	)
	if (!(hasDirectComponentMatch && usageOnlyFiles.size > 15)) {
		for (const item of usageOnlyComponents) {
			matchedComponents.push(item)
		}
		for (const f of usageOnlyFiles) {
			matchedFiles.add(f)
		}
	}

	// 2. Transitive graph traversal (bounded cross-stack BFS without sibling fan-out)
	const seedFiles = new Set<string>(matchedFiles)
	const visitedNodes = new Set<string>()
	const queue: Array<{ id: string; depth: number; dir: 'seed' | 'down' | 'up' }> = []
	const workspacePkgPrefixes = getWorkspacePackagePrefixes(index.root)
	const targetIsInWorkspacePkg =
		targetLower.startsWith('packages/') ||
		Array.from(seedFiles).some(f => isWorkspacePackagePath(f, workspacePkgPrefixes))
	const isBlockedWorkspacePkg = (filePath: string): boolean =>
		!targetIsInWorkspacePkg && isWorkspacePackagePath(filePath, workspacePkgPrefixes)
	const cappedHighFanoutCallers = new Map<string, string[]>()
	const MAX_SLICE_DEPTH = 4

	// Initialize queue with all node IDs belonging to matched files or matching symbols
	for (const [nodeId, node] of index.graph.nodes.entries()) {
		if (node.kind === 'todo' || node.kind === 'test' || nodeId.startsWith('todo#')) continue
		const [filePath, symbolName] = nodeId.split('#')
		const fileRec = index.files.get(filePath)
		if (fileRec && (fileRec.facts.kind === 'todo' || fileRec.facts.kind === 'test')) continue
		if (isBlockedWorkspacePkg(filePath)) continue

		if (
			matchedFiles.has(filePath) ||
			(symbolName && symbolName.toLowerCase().includes(targetLower)) ||
			nodeId.toLowerCase().includes(targetLower) ||
			nodeId.toLowerCase() === `db#${targetLower}` ||
			nodeId.toLowerCase() === `type#${targetLower}` ||
			nodeId.toLowerCase() === `token#${targetLower}` ||
			nodeId.toLowerCase() === `class#${targetLower}` ||
			(node.metadata?.columns && node.metadata.columns.some((c: any) => c.name.toLowerCase().includes(targetLower))) ||
			(node.metadata?.alterations && node.metadata.alterations.some((a: any) => (a.columnName && a.columnName.toLowerCase().includes(targetLower)) || a.statement.toLowerCase().includes(targetLower)))
		) {
			queue.push({ id: nodeId, depth: 0, dir: 'seed' })
			visitedNodes.add(nodeId)
			if (fileRec) {
				matchedFiles.add(filePath)
				seedFiles.add(filePath)
			}
		}
	}

	while (queue.length > 0) {
		const { id: currentId, depth, dir } = queue.shift()!
		if (depth >= MAX_SLICE_DEPTH) continue
		const node = index.graph.getNode(currentId)
		if (!node || node.kind === 'todo' || node.kind === 'test' || currentId.startsWith('todo#')) continue

		// Downward uses: traverse from seeds, downward chains, or 1-hop from upward backend/composable nodes
		const allowDownward =
			dir === 'seed' ||
			dir === 'down' ||
			(dir === 'up' && node.kind !== 'vue-page' && node.kind !== 'vue-component')

		if (allowDownward) {
			for (const targetId of node.uses) {
				if (!visitedNodes.has(targetId)) {
					const [depFile] = targetId.split('#')
					const depRec = index.files.get(depFile)
					if (depRec?.facts.kind === 'todo' || targetId.startsWith('todo#')) {
						continue
					}
					if (depRec?.facts.kind === 'test') {
						matchedTests.add(depFile)
						continue
					}
					// Avoid pulling monorepo workspace library implementation files into app feature slices
					if (isBlockedWorkspacePkg(depFile)) {
						continue
					}
					visitedNodes.add(targetId)
					const nextDir = dir === 'up' ? 'down' : 'down'
					const nextDepth = dir === 'up' ? MAX_SLICE_DEPTH - 1 : depth + 1
					queue.push({ id: targetId, depth: nextDepth, dir: nextDir })
					if (depRec) {
						matchedFiles.add(depFile)
					}
				}
			}
		}

		// Upward usedBy: traverse upward from seeds, upward chains, or db#* entity hubs
		if (dir === 'seed' || dir === 'up' || currentId.startsWith('db#')) {
			const appCallerIds: string[] = []
			for (const callerId of node.usedBy) {
				const [callerFile] = callerId.split('#')
				const callerRec = index.files.get(callerFile)
				if (callerRec?.facts.kind === 'test') {
					matchedTests.add(callerFile)
					continue
				}
				if (callerRec?.facts.kind === 'todo' || callerId.startsWith('todo#')) {
					continue
				}
				appCallerIds.push(callerId)
			}

			const appCallerFiles = Array.from(
				new Set(appCallerIds.map(id => id.split('#')[0]).filter(f => index.files.has(f)))
			).sort()
			const isHighFanout = appCallerFiles.length > 15 || node.usedBy.size > 15
			if (isHighFanout && index.files.has(currentId)) {
				cappedHighFanoutCallers.set(currentId, appCallerFiles)
			}

			const isSharedPrimitive =
				currentId.startsWith('katlux#') ||
				currentId.startsWith('token#') ||
				currentId.startsWith('class#')
			const shouldTraverseUpward = !isHighFanout && (!isSharedPrimitive || currentId.toLowerCase().includes(targetLower))

			if (shouldTraverseUpward) {
				for (const callerId of appCallerIds) {
					if (!visitedNodes.has(callerId)) {
						const [callerFile] = callerId.split('#')
						if (isBlockedWorkspacePkg(callerFile)) {
							continue
						}
						visitedNodes.add(callerId)
						queue.push({ id: callerId, depth: depth + 1, dir: 'up' })
						if (index.files.has(callerFile)) {
							matchedFiles.add(callerFile)
						}
					}
				}
			}
		}
	}

	// Collect sibling and importing test files for matched/seed files
	collectRelatedTests(index, seedFiles, matchedFiles, matchedTests)

	// Match task markdown files that reference matched files or target (never bare directory names)
	for (const [filePath, rec] of index.files.entries()) {
		if (rec.facts.kind === 'todo') {
			const fileBase = basename(filePath).toLowerCase()
			let isLinked = targetLower.length >= 2 && fileBase.includes(targetLower)
			if (!isLinked && rec.facts.referencedFiles) {
				for (const mf of matchedFiles) {
					if (
						rec.facts.referencedFiles.some(
							ref => mf === ref || (ref.includes('/') && mf.endsWith(`/${ref}`))
						)
					) {
						isLinked = true
						break
					}
				}
			}
			if (isLinked) {
				matchedTasks.add(filePath)
			}
		}
	}

	// If no matched files found
	if (matchedFiles.size === 0 && matchedTasks.size === 0 && matchedTests.size === 0) {
		return `No project items matched slice target: "${target}".`
	}

	// Prioritize seedFiles first so targeted components/files are never drowned by callers
	const orderedMatchedFiles = Array.from(matchedFiles).sort((a, b) => {
		const aSeed = seedFiles.has(a) ? 0 : 1
		const bSeed = seedFiles.has(b) ? 0 : 1
		return aSeed - bSeed || a.localeCompare(b)
	})

	// Collect final matched entities across ordered matched files
	const finalComponentDefs: Array<{
		file: string
		kind: string
		declaredProps?: string[]
		declaredEmits?: string[]
		declaredSlots?: string[]
		usedBy?: string[]
	}> = []
	const finalProviders: Array<{ file: string; fact: IProviderFact }> = []
	const finalComponents: Array<{ file: string; usage: IComponentUsageFact }> = []
	const finalRoutes: Array<{ file: string; route: IRouteFact }> = []
	const finalTypes: Array<{ file: string; type: ITypeFact }> = []
	const finalSchemas: Array<{ file: string; table: IDatabaseTableFact }> = []
	const finalQueries: Array<{ file: string; query: IEmbeddedQueryFact }> = []
	const finalTokens = new Set<string>()

	for (const f of orderedMatchedFiles) {
		const rec = index.files.get(f)
		if (!rec || rec.facts.kind === 'test' || rec.facts.kind === 'todo') continue

		if (rec.facts.kind === 'vue-component' || rec.facts.kind === 'vue-page') {
			const hasDefs = Boolean(
				rec.facts.declaredProps?.length ||
				rec.facts.declaredEmits?.length ||
				rec.facts.declaredSlots?.length
			)
			const cappedCallers = cappedHighFanoutCallers.get(f)
			const allAppCallers = cappedCallers || (rec.facts.kind === 'vue-component' ? getAppCallers(index, f) : [])
			if (hasDefs || (seedFiles.has(f) && rec.facts.kind === 'vue-component') || allAppCallers.length > 15) {
				finalComponentDefs.push({
					file: f,
					kind: rec.facts.kind,
					declaredProps: rec.facts.declaredProps,
					declaredEmits: rec.facts.declaredEmits,
					declaredSlots: rec.facts.declaredSlots,
					usedBy: allAppCallers.length > 0 ? allAppCallers : undefined
				})
			}
		}

		if (rec.facts.providers) {
			for (const p of rec.facts.providers) finalProviders.push({ file: f, fact: p })
		}
		if (rec.facts.componentUsages) {
			for (const u of rec.facts.componentUsages) finalComponents.push({ file: f, usage: u })
		}
		if (rec.facts.routes) {
			for (const r of rec.facts.routes) finalRoutes.push({ file: f, route: r })
		}
		if (rec.facts.types) {
			const fileStem = basename(f).replace(/\.[^.]+$/, '').toLowerCase()
			const isExactFileTarget =
				f.toLowerCase() === targetLower ||
				basename(f).toLowerCase() === targetLower ||
				(rec.facts.kind === 'vue-component' && fileStem === targetLower)
			for (const t of rec.facts.types) {
				const nameMatches = t.name.toLowerCase().includes(targetLower)
				if (t.kind !== 'function' || nameMatches || isExactFileTarget || !f.endsWith('.vue')) {
					finalTypes.push({ file: f, type: t })
				}
			}
		}
		if (rec.facts.database?.schemas) {
			for (const s of rec.facts.database.schemas) finalSchemas.push({ file: f, table: s })
		}
		if (rec.facts.database?.queries) {
			for (const q of rec.facts.database.queries) finalQueries.push({ file: f, query: q })
		}
		if (rec.facts.styles?.tokens) {
			for (const tok of rec.facts.styles.tokens) finalTokens.add(tok)
		}
		if (rec.facts.todoTasks) {
			for (const t of rec.facts.todoTasks) matchedTasks.add(t)
		}
	}

	const allMatchedTokens = Array.from(new Set([...matchedTokens, ...finalTokens])).sort()
	const sortedRelatedTests = Array.from(matchedTests).sort()

	if (format === 'json') {
		return JSON.stringify(
			{
				target,
				filesCount: matchedFiles.size,
				files: Array.from(matchedFiles).sort(),
				componentDefinitions: finalComponentDefs.length > 0 ? finalComponentDefs : undefined,
				components: finalComponents,
				providers: finalProviders,
				routes: finalRoutes,
				types: finalTypes,
				databaseSchemas: finalSchemas,
				databaseQueries: finalQueries,
				tokens: allMatchedTokens,
				relatedTests: sortedRelatedTests.length > 0 ? sortedRelatedTests : undefined,
				tasks: Array.from(matchedTasks)
			},
			null,
			2
		)
	}

	const structuredSections: ISliceSection[] = []

	// 1. Pages and Components section (seed definitions first, then template usages)
	const compItems: ISliceItem[] = []
	const compFooters: string[] = []

	for (const def of finalComponentDefs) {
		const leadLines: string[] = [`  ${def.file} (${def.kind})`]
		const defLine = formatComponentDefinitionLine(def.declaredProps, def.declaredEmits, def.declaredSlots)
		if (defLine) {
			leadLines.push(`    definition: ${defLine}`)
		}
		if (def.usedBy && def.usedBy.length > 15) {
			leadLines.push(`    usedBy: ${def.usedBy.length} files (top 5: ${def.usedBy.slice(0, 5).join(', ')})`)
		} else if (def.usedBy && def.usedBy.length > 0 && cappedHighFanoutCallers.has(def.file)) {
			leadLines.push(`    usedBy: ${def.usedBy.join(', ')}`)
		}
		let codeSnippet: string | undefined
		if (includeCode && seedFiles.has(def.file)) {
			const code = extractSourceSnippet(index.root, def.file, 1, 40)
			if (code) {
				codeSnippet = formatUntrustedSourceSnippet(def.file, 1, 40, 'vue', code)
			}
		}
		compItems.push({ leadLines, codeSnippet })
	}

	if (finalComponents.length > 0) {
		const byFile = new Map<string, IComponentUsageFact[]>()
		for (const { file, usage } of finalComponents) {
			if (seedFiles.size > 0 && !seedFiles.has(file) && index.files.get(file)?.facts.kind === 'vue-component') {
				continue
			}
			if (!byFile.has(file)) byFile.set(file, [])
			byFile.get(file)!.push(usage)
		}

		const maxUsagesPerFile = 6
		for (const [file, usages] of byFile.entries()) {
			const prioritized = usages.length > maxUsagesPerFile
				? [...usages].sort((a, b) => {
						const score = (u: IComponentUsageFact) =>
							(u.dataProviderBinding ? 4 : 0) +
							(u.warnings?.length ? 3 : 0) +
							(u.name.toLowerCase().includes(targetLower) ? 2 : 0) +
							(u.slots.length > 0 ? 1 : 0)
						return score(b) - score(a) || a.lineStart - b.lineStart
					})
				: usages
			const displayed = prioritized.slice(0, maxUsagesPerFile)

			for (let i = 0; i < displayed.length; i++) {
				const u = displayed[i]
				const propStr = u.props.length > 0 ? u.props.map(p => `${p.isBound ? ':' : ''}${p.name}${p.value !== undefined ? `="${p.value}"` : ''}`).join(', ') : 'none'
				let line = `    L${u.lineStart}-L${u.lineEnd} <${u.name}> props: { ${propStr} }`
				if (u.dataProviderBinding) line += ` [boundTo: ${u.dataProviderBinding}]`
				if (u.parentComponent) line += ` [parent: ${u.parentComponent}]`

				const leadLines = i === 0 ? [`  ${file}`, line] : [line]
				const detailLines: string[] = []
				if (u.warnings) {
					for (const w of u.warnings) detailLines.push(`      [warning] ${w}`)
				}

				let codeSnippet: string | undefined
				if (includeCode) {
					const code = extractSourceSnippet(index.root, file, u.lineStart, u.lineEnd)
					if (code) {
						codeSnippet = formatUntrustedSourceSnippet(file, u.lineStart, u.lineEnd, 'vue', code)
					}
				}

				compItems.push({
					leadLines,
					detailLines: detailLines.length > 0 ? detailLines : undefined,
					codeSnippet
				})
			}

			if (usages.length > maxUsagesPerFile) {
				compFooters.push(`    … and ${usages.length - maxUsagesPerFile} more component usages in ${file}`)
			}
		}
	}
	if (compItems.length > 0) {
		structuredSections.push({
			title: 'Components & UI Tree:',
			items: compItems,
			footerLines: compFooters.length > 0 ? compFooters : undefined
		})
	}

	// 2. Providers section
	const provItems: ISliceItem[] = []
	const provFooters: string[] = []

	if (finalProviders.length > 0) {
		const provByFile = new Map<string, IProviderFact[]>()
		for (const { file, fact } of finalProviders) {
			if (!provByFile.has(file)) provByFile.set(file, [])
			provByFile.get(file)!.push(fact)
		}
		const maxProvidersPerFile = 4
		for (const [file, provs] of provByFile.entries()) {
			for (let i = 0; i < provs.slice(0, maxProvidersPerFile).length; i++) {
				const p = provs[i]
				const optsStr = p.options ? JSON.stringify(p.options).replace(/"/g, '') : '{}'
				const pLine = `    L${p.lineStart ?? 1}-L${p.lineEnd ?? 1} ${p.name} = ${p.type} ${optsStr}`
				const leadLines = i === 0 ? [`  ${file}`, pLine] : [pLine]

				if (p.apiUrl) {
					const conf = p.apiUrl.confidence
					if (p.apiUrl.routeFilePath) {
						leadLines.push(
							`      apiUrl ${conf} '${p.apiUrl.url}' -> ${p.apiUrl.routeFilePath} L${p.apiUrl.routeLineStart ?? 1}-L${p.apiUrl.routeLineEnd ?? 1}`
						)
					} else if (p.apiUrl.candidates && p.apiUrl.candidates.length > 0) {
						leadLines.push(
							`      apiUrl ${conf} '${p.apiUrl.url}' -> candidates: ${p.apiUrl.candidates.join(', ')}`
						)
					}
				}

				let codeSnippet: string | undefined
				if (includeCode && p.lineStart && p.lineEnd) {
					const code = extractSourceSnippet(index.root, file, p.lineStart, p.lineEnd)
					if (code) {
						codeSnippet = formatUntrustedSourceSnippet(file, p.lineStart, p.lineEnd, 'ts', code)
					}
				}

				provItems.push({
					leadLines,
					codeSnippet
				})
			}
			if (provs.length > maxProvidersPerFile) {
				provFooters.push(`    … and ${provs.length - maxProvidersPerFile} more providers in ${file}`)
			}
		}
	}
	if (provItems.length > 0) {
		structuredSections.push({
			title: 'Data Providers:',
			items: provItems,
			footerLines: provFooters.length > 0 ? provFooters : undefined
		})
	}

	// 3. API Routes section
	const routeItems: ISliceItem[] = []
	if (finalRoutes.length > 0) {
		for (const { file, route: r } of finalRoutes) {
			let line = `  ${file} -> ${r.method || 'ALL'} ${r.path}`
			if (r.usesDataFilter) {
				line += ` (uses Katlux IDataFilter / pagination server utilities)`
			}
			routeItems.push({ leadLines: [line] })
		}
		structuredSections.push({
			title: 'Server API Routes:',
			items: routeItems
		})
	}

	// 4. Types, Classes & Functions section
	const typeItems: ISliceItem[] = []
	if (finalTypes.length > 0) {
		for (const { file, type: t } of finalTypes) {
			const dep = t.deprecated ? ` [deprecated: ${t.deprecated}]` : ''
			const isFn = t.kind === 'function'
			const leadLine = isFn
				? `  ${file} -> fn ${t.name}${t.signature || '()'} [L${t.lineStart ?? 1}-L${t.lineEnd ?? 1}]${dep}`
				: `  ${file} -> ${t.kind} ${t.name} [L${t.lineStart ?? 1}-L${t.lineEnd ?? 1}]${dep}`
			const leadLines = [leadLine]
			const detailLines: string[] = []
			if (t.members && t.members.length > 0) {
				for (const m of t.members.slice(0, 5)) {
					const rangeStr = (m.lineStart && m.lineEnd) ? ` [L${m.lineStart}-L${m.lineEnd}]` : ''
					if (m.signature) detailLines.push(`    ${m.name}${m.signature}${rangeStr}`)
					else if (m.type) detailLines.push(`    ${m.name}: ${m.type}${rangeStr}`)
				}
			}
			let codeSnippet: string | undefined
			if (includeCode && t.lineStart && t.lineEnd) {
				const code = extractSourceSnippet(index.root, file, t.lineStart, t.lineEnd)
				if (code) {
					codeSnippet = formatUntrustedSourceSnippet(file, t.lineStart, t.lineEnd, 'ts', code)
				}
			}
			typeItems.push({
				leadLines,
				detailLines: detailLines.length > 0 ? detailLines : undefined,
				codeSnippet
			})
		}
		structuredSections.push({
			title: 'Types, Classes & Functions:',
			items: typeItems
		})
	}

	// 5. Database Schemas & Models section
	const schemaItems: ISliceItem[] = []
	if (finalSchemas.length > 0) {
		for (const { file, table: s } of finalSchemas) {
			const leadLines = [
				`  ${file} (${s.source}) -> ${s.kind} ${s.name} (${s.columns.length} columns) L${s.lineStart ?? 1}-L${s.lineEnd ?? 1}`
			]
			const detailLines: string[] = []
			for (const col of s.columns.slice(0, 10)) {
				const tags: string[] = []
				if (col.isPrimaryKey) tags.push('PK')
				if (col.isUnique) tags.push('unique')
				if (col.isForeignKey) tags.push(col.references ? `ref: ${col.references}` : 'FK')
				if (col.isNullable) tags.push('nullable')
				const tagStr = tags.length > 0 ? ` [${tags.join(', ')}]` : ''
				detailLines.push(`    ${col.name}: ${col.type}${tagStr}`)
			}
			if (s.columns.length > 10) {
				detailLines.push(`    … and ${s.columns.length - 10} more columns`)
			}

			// Alterations for this table
			const alts = getTableAlterations(index, s.name)
			for (const alt of alts) {
				detailLines.push(`    + altered in ${alt.filePath}:L${alt.line} (${alt.statement})`)
			}

			// Seed data count
			const seedCount = getTableSeedCount(index, s.name)
			if (seedCount) {
				detailLines.push(`    + seed data: ${seedCount} INSERT statements`)
			}

			let codeSnippet: string | undefined
			if (includeCode && s.lineStart && s.lineEnd) {
				const code = extractSourceSnippet(index.root, file, s.lineStart, s.lineEnd)
				if (code) {
					codeSnippet = formatUntrustedSourceSnippet(file, s.lineStart, s.lineEnd, 'ts', code)
				}
			}

			schemaItems.push({
				leadLines,
				detailLines: detailLines.length > 0 ? detailLines : undefined,
				codeSnippet
			})
		}
		structuredSections.push({
			title: 'Database Schemas & Models:',
			items: schemaItems
		})
	}

	// 6. Database Queries & NoSQL Operations section
	const queryItems: ISliceItem[] = []
	if (finalQueries.length > 0) {
		for (const { file, query: q } of finalQueries) {
			queryItems.push({
				leadLines: [`  ${file}:L${q.line} (${q.kind}) ${q.operation} -> ${q.target} [${q.confidence}]`]
			})
		}
		structuredSections.push({
			title: 'Database Queries & NoSQL Operations:',
			items: queryItems
		})
	}

	// 7. Stylings & Tokens
	const styleItems: ISliceItem[] = []
	if (allMatchedTokens.length > 0 || matchedClasses.size > 0) {
		const lines: string[] = []
		for (const tok of allMatchedTokens.slice(0, 8)) {
			lines.push(`  - token: ${tok}`)
		}
		for (const cls of Array.from(matchedClasses).slice(0, 8)) {
			lines.push(`  - class: .${cls}`)
		}
		styleItems.push({ leadLines: lines })
		structuredSections.push({
			title: 'Stylings & Design Tokens:',
			items: styleItems
		})
	}

	// 8. Related Tests
	if (sortedRelatedTests.length > 0) {
		const maxTestsShown = 10
		const testItems: ISliceItem[] = sortedRelatedTests.slice(0, maxTestsShown).map(t => ({
			leadLines: [`  - ${t}`]
		}))
		const testFooters =
			sortedRelatedTests.length > maxTestsShown
				? [`  … and ${sortedRelatedTests.length - maxTestsShown} more test file(s)`]
				: undefined
		structuredSections.push({
			title: 'Related Tests:',
			items: testItems,
			footerLines: testFooters
		})
	}

	// 9. Linked Tasks & Annotations
	const taskItems: ISliceItem[] = []
	const annotationLines: string[] = []

	for (const relPath of Array.from(matchedFiles).sort()) {
		const rec = index.files.get(relPath)
		if (rec && rec.facts.annotations) {
			for (const ann of rec.facts.annotations) {
				let badge = `[${ann.kind.toUpperCase()}]`
				if (ann.packageGate) {
					if (ann.packageGate.status === 'ready') {
						badge = `[⚡ READY TO REFACTOR: ${ann.packageGate.packageName}@${ann.packageGate.installedVersion} ${ann.packageGate.operator} ${ann.packageGate.targetVersion}]`
					} else if (ann.packageGate.status === 'blocked') {
						badge = `[⏳ BLOCKED: ${ann.packageGate.packageName}@${ann.packageGate.installedVersion ?? 'none'} ${ann.packageGate.operator} ${ann.packageGate.targetVersion} — keep workaround]`
					} else {
						badge = `[⏳ BLOCKED: ${ann.packageGate.packageName} (uninstalled) — keep workaround]`
					}
				}
				const taskStr = ann.taskId ? ` [${ann.taskId}]` : ''
				annotationLines.push(`  - ${relPath}:${ann.line} ${badge}${taskStr}: ${ann.message}`)
			}
		}
	}

	if (matchedTasks.size > 0 || annotationLines.length > 0) {
		const lines: string[] = []
		for (const t of Array.from(matchedTasks).sort()) {
			lines.push(`  - ${t}`)
		}
		for (const a of annotationLines) {
			lines.push(a)
		}
		taskItems.push({ leadLines: lines })
		structuredSections.push({
			title: 'Linked TODO Tasks & Annotations:',
			items: taskItems
		})
	}

	// 10. On-Demand Git History (if includeGit)
	const gitItems: ISliceItem[] = []
	if (includeGit) {
		const topFiles = orderedMatchedFiles.slice(0, 3)
		for (const f of topFiles) {
			const commits = getGitHistory(index.root, f)
			if (commits.length > 0) {
				gitItems.push({
					leadLines: [`  ${f}:`, ...commits.map(c => `    ${c}`)]
				})
			}
		}
		if (gitItems.length > 0) {
			structuredSections.push({
				title: 'Recent Git Commits:',
				items: gitItems
			})
		}
	}

	return renderSliceSections(
		`[slice] Target: "${target}" — ${matchedFiles.size} matched file(s)`,
		structuredSections,
		includeCode ? 5000 : MAX_TEXT_CHARS,
		includeCode
	)
}

interface ISliceItem {
	leadLines: string[]
	detailLines?: string[]
	codeSnippet?: string
}

interface ISliceSection {
	title: string
	items: ISliceItem[]
	footerLines?: string[]
}

/**
 * Section-balanced assembly for slice inspection.
 * Guarantees that every non-empty architectural layer (UI, Provider, Route, Type, DB, Task, Git)
 * receives guaranteed presence in the skeleton output before allocating remaining budget
 * for verbose details and code snippets.
 */
function renderSliceSections(
	header: string,
	sections: ISliceSection[],
	maxChars: number,
	includeCode: boolean
): string {
	if (sections.length === 0) return header

	// Step 1: Skeleton with all headers and lead lines across all layers
	const skeletonLines: string[] = [header]
	for (const sec of sections) {
		skeletonLines.push(`\n${sec.title}`)
		for (const item of sec.items) {
			for (const line of item.leadLines) {
				skeletonLines.push(line)
			}
		}
		if (sec.footerLines) {
			for (const f of sec.footerLines) {
				skeletonLines.push(f)
			}
		}
	}

	const skeletonText = skeletonLines.join('\n')
	if (skeletonText.length >= maxChars) {
		return skeletonText
	}

	const availableChars = maxChars - skeletonText.length

	// Step 2: Assemble full lines with details and snippets up to available budget
	const fullLines: string[] = [header]
	let detailCharsUsed = 0

	for (const sec of sections) {
		fullLines.push(`\n${sec.title}`)
		for (const item of sec.items) {
			for (const line of item.leadLines) {
				fullLines.push(line)
			}
			if (item.detailLines && item.detailLines.length > 0) {
				for (const d of item.detailLines) {
					if (detailCharsUsed + d.length + 1 <= availableChars) {
						fullLines.push(d)
						detailCharsUsed += d.length + 1
					} else {
						break
					}
				}
			}
			if (includeCode && item.codeSnippet) {
				if (detailCharsUsed + item.codeSnippet.length + 1 <= availableChars) {
					fullLines.push(item.codeSnippet)
					detailCharsUsed += item.codeSnippet.length + 1
				}
			}
		}
		if (sec.footerLines) {
			for (const f of sec.footerLines) {
				fullLines.push(f)
			}
		}
	}

	return fullLines.join('\n')
}

/**
 * Main handler for katlux_inspect_project tool.
 */
export async function handleInspectProject(args: IInspectProjectArgs): Promise<IMcpToolResult> {
	try {
		const root = assertInspectableRoot(args.cwd || process.cwd())
		const index = await getOrSyncWorkspaceIndex(root)

		const scope = args.scope || 'overview'
		const format = args.format || 'text'
		const limit = args.limit ?? 30
		const offset = args.offset ?? 0

		let textOutput = ''

		switch (scope) {
			case 'overview':
				textOutput = handleOverview(index, format)
				break
			case 'stats':
				textOutput = handleStats(index, format)
				break
			case 'components':
				textOutput = handleComponents(index, args.target, limit, offset, format)
				break
			case 'providers':
				textOutput = handleProviders(index, args.target, limit, offset, format)
				break
			case 'presets':
				textOutput = handlePresets(index, args.target, limit, offset, format)
				break
			case 'types':
				textOutput = handleTypes(index, args.target, limit, offset, format)
				break
			case 'sql':
				textOutput = handleDatabase(index, args.target, limit, offset, format)
				break
			case 'slice':
				if (!args.target) {
					return {
						isError: true,
						content: [
							{
								type: 'text' as const,
								text: 'Error: scope="slice" requires a non-empty "target" argument.'
							}
						]
					}
				}
				textOutput = handleSlice(
					index,
					args.target,
					Boolean(args.includeCode),
					Boolean(args.includeGit),
					limit,
					format
				)
				break
			default:
				throw new Error(`Unsupported inspection scope: "${scope}"`)
		}

		const budget = args.includeCode ? 5000 : MAX_TEXT_CHARS
		if (format === 'text' && textOutput.length > budget) {
			const targetHint = args.target
				? `a more specific symbol/provider target (current target="${args.target}") or limit`
				: (args.offset !== undefined ? `pass offset=${offset + limit}` : 'a narrower target')
			textOutput = truncateAtLineBoundary(textOutput, budget, `narrow with ${targetHint}`)
		}

		return {
			content: [
				{
					type: 'text' as const,
					text: textOutput,
					annotations: {
						audience: ['assistant']
					},
					_meta: {
						untrustedWorkspaceContent: true,
						contentOrigin: 'workspace',
						includesSourceCode: Boolean(args.includeCode) && scope === 'slice'
					}
				}
			]
		}
	} catch (err: unknown) {
		return {
			isError: true,
			content: [
				{
					type: 'text' as const,
					text: `Error during project inspection: ${err instanceof Error ? err.message : String(err)}`
				}
			]
		}
	}
}
