/**
 * Project introspection and architectural inspection tool (katlux_inspect_project).
 * Delivers compact structural maps, bidirectional dependency graphs, and token-efficient slices.
 */

import { z } from 'zod'
import { resolve, relative, basename } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { assertInspectableRoot, safeReadFile } from '../utils/pathConfinement.js'
import { getOrSyncWorkspaceIndex } from '../introspection/cache.js'
import { redactProviderOptions } from '../introspection/redact.js'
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
	IGraphNode
} from '../introspection/types.js'

export const inspectProjectSchema = {
	scope: z
		.enum(['overview', 'stats', 'components', 'providers', 'slice'])
		.optional()
		.default('overview')
		.describe('Inspection scope: "overview" (default), "stats", "components", "providers", or "slice"'),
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
		.describe('If true (with target), runs on-demand git log for matched files and lists linked todo/ tasks. Default: false.'),
	limit: z
		.number()
		.optional()
		.describe('Max items before truncation (bounded by ~800 tokens cap)'),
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
const MAX_TEXT_CHARS = 3400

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

/**
 * Executes fast git log for a given file.
 */
function getGitHistory(root: string, relPath: string): string[] {
	try {
		const out = execFileSync('git', ['log', '-n', '3', '--oneline', '--', relPath], {
			cwd: root,
			timeout: 2000,
			encoding: 'utf-8',
			stdio: ['ignore', 'pipe', 'ignore']
		})
		return out.trim().split('\n').filter(Boolean)
	} catch {
		return []
	}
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

	const lines = content.split('\n')
	const startIdx = Math.max(0, lineStart - 1)
	const endIdx = Math.min(lines.length, lineEnd)
	const sliceLines = lines.slice(startIdx, endIdx)

	const formatted = sliceLines.map((line, idx) => {
		const currentLineNum = lineStart + idx
		// Redact potential inline secret strings if any
		let safeLine = line
		if (/(?:key|secret|password|token|passphrase)\s*[:=]\s*['"`]([^'"`]+)['"`]/i.test(safeLine)) {
			safeLine = safeLine.replace(
				/((?:key|secret|password|token|passphrase)\s*[:=]\s*['"`])([^'"`]+)(['"`])/gi,
				'$1<redacted>$3'
			)
		}
		return `${currentLineNum}: ${safeLine}`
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

	if (format === 'json') {
		return JSON.stringify(
			{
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
			},
			null,
			2
		)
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
		`   Composables: ${breakdown.composables} | Providers: ${breakdown.providers} | Todo Tasks: ${breakdown.todo}`,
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
 * Handles 'components' scope.
 */
function handleComponents(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	format: 'text' | 'json'
): string {
	const results: Array<{
		filePath: string
		usages: IComponentUsageFact[]
		styles?: any
		usedBy?: string[]
	}> = []

	const targetLower = target?.toLowerCase()

	// Sort file paths deterministically
	const sortedPaths = Array.from(index.files.keys()).sort()

	for (const relPath of sortedPaths) {
		const record = index.files.get(relPath)!
		if (!record.facts.componentUsages || record.facts.componentUsages.length === 0) continue

		const matchedUsages = record.facts.componentUsages.filter(u => {
			if (!targetLower) return true
			return (
				u.name.toLowerCase().includes(targetLower) ||
				u.rawName.toLowerCase().includes(targetLower) ||
				relPath.toLowerCase().includes(targetLower)
			)
		})

		if (matchedUsages.length > 0) {
			// Find who uses this component file if it is a component
			const fileNode = index.graph.getNode(relPath)
			const usedBy = fileNode ? Array.from(fileNode.usedBy).sort() : []

			results.push({
				filePath: relPath,
				usages: matchedUsages,
				styles: record.facts.styles,
				usedBy: usedBy.length > 0 ? usedBy : undefined
			})
		}
	}

	if (format === 'json') {
		const sliced = results.slice(0, limit)
		return JSON.stringify(
			{
				total: results.length,
				limit,
				components: sliced
			},
			null,
			2
		)
	}

	const outputBlocks: string[] = []
	let currentChars = 0
	let truncatedCount = 0

	for (let i = 0; i < results.length; i++) {
		if (i >= limit || currentChars >= MAX_TEXT_CHARS) {
			truncatedCount = results.length - i
			break
		}

		const item = results[i]
		const blockLines: string[] = [`[components] ${item.filePath}`]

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
			blockLines.push(`  usedBy: ${item.usedBy.slice(0, 5).join(', ')}${item.usedBy.length > 5 ? '…' : ''}`)
		}

		const blockText = blockLines.join('\n')
		currentChars += blockText.length
		outputBlocks.push(blockText)
	}

	if (truncatedCount > 0) {
		const suggestedTarget = target ? target : 'KDatatable'
		outputBlocks.push(`… ${truncatedCount} more (truncated) — narrow with target:"${suggestedTarget}"`)
	}

	return outputBlocks.length > 0 ? outputBlocks.join('\n') : `No components matched target: "${target || ''}".`
}

/**
 * Handles 'providers' scope.
 */
function handleProviders(
	index: IWorkspaceIndex,
	target: string | undefined,
	limit: number = 30,
	format: 'text' | 'json'
): string {
	const results: Array<{
		filePath: string
		providers: IProviderFact[]
	}> = []

	const targetLower = target?.toLowerCase()
	const sortedPaths = Array.from(index.files.keys()).sort()

	for (const relPath of sortedPaths) {
		const record = index.files.get(relPath)!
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

	if (format === 'json') {
		const sliced = results.slice(0, limit)
		return JSON.stringify(
			{
				total: results.length,
				limit,
				providers: sliced
			},
			null,
			2
		)
	}

	const outputBlocks: string[] = []
	let currentChars = 0
	let truncatedCount = 0

	for (let i = 0; i < results.length; i++) {
		if (i >= limit || currentChars >= MAX_TEXT_CHARS) {
			truncatedCount = results.length - i
			break
		}

		const item = results[i]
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

	if (truncatedCount > 0) {
		const suggestedTarget = target ? target : 'orders'
		outputBlocks.push(`… ${truncatedCount} more (truncated) — narrow with target:"${suggestedTarget}"`)
	}

	return outputBlocks.length > 0 ? outputBlocks.join('\n') : `No providers matched target: "${target || ''}".`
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
	const matchedProviders: Array<{ file: string; fact: IProviderFact }> = []
	const matchedComponents: Array<{ file: string; usage: IComponentUsageFact }> = []
	const matchedRoutes: Array<{ file: string; route: IRouteFact }> = []
	const matchedTokens = new Set<string>()
	const matchedClasses = new Set<string>()
	const matchedTasks = new Set<string>()

	// 1. Direct symbol / file matching
	for (const [relPath, record] of index.files.entries()) {
		const fileMatches = relPath.toLowerCase().includes(targetLower)

		// Match pages & components
		if (record.facts.componentUsages) {
			for (const u of record.facts.componentUsages) {
				if (
					fileMatches ||
					u.name.toLowerCase().includes(targetLower) ||
					u.rawName.toLowerCase().includes(targetLower) ||
					(u.dataProviderBinding && u.dataProviderBinding.toLowerCase().includes(targetLower))
				) {
					matchedComponents.push({ file: relPath, usage: u })
					matchedFiles.add(relPath)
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

		// Match TODO tasks
		if (record.facts.todoTasks) {
			for (const t of record.facts.todoTasks) {
				if (t.toLowerCase().includes(targetLower) || fileMatches) {
					matchedTasks.add(t)
				}
			}
		}
	}

	// 2. Transitive graph traversal (downward & upward via BFS)
	const visitedNodes = new Set<string>()
	const queue: string[] = []

	// Initialize queue with all node IDs belonging to matched files or matching symbols
	for (const [nodeId, node] of index.graph.nodes.entries()) {
		const [filePath, symbolName] = nodeId.split('#')
		if (
			matchedFiles.has(filePath) ||
			(symbolName && symbolName.toLowerCase().includes(targetLower)) ||
			nodeId.toLowerCase().includes(targetLower)
		) {
			queue.push(nodeId)
			visitedNodes.add(nodeId)
			if (index.files.has(filePath)) matchedFiles.add(filePath)
		}
	}

	while (queue.length > 0) {
		const currentId = queue.shift()!
		const node = index.graph.getNode(currentId)
		if (!node) continue

		// Downward uses
		for (const targetId of node.uses) {
			if (!visitedNodes.has(targetId)) {
				visitedNodes.add(targetId)
				queue.push(targetId)
				const [depFile] = targetId.split('#')
				if (index.files.has(depFile)) {
					matchedFiles.add(depFile)
				}
			}
		}

		// Upward usedBy
		for (const callerId of node.usedBy) {
			if (!visitedNodes.has(callerId)) {
				visitedNodes.add(callerId)
				queue.push(callerId)
				const [callerFile] = callerId.split('#')
				if (index.files.has(callerFile)) {
					matchedFiles.add(callerFile)
				}
			}
		}
	}

	// Match todo task files that reference matched files or target
	for (const [filePath, rec] of index.files.entries()) {
		if (rec.facts.kind === 'todo') {
			let isLinked = filePath.toLowerCase().includes(targetLower)
			if (!isLinked) {
				for (const mf of matchedFiles) {
					const base = basename(mf)
					if (rec.exports.some(e => e.includes(base) || base.includes(e))) {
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
	if (matchedFiles.size === 0 && matchedTasks.size === 0) {
		return `No project items matched slice target: "${target}".`
	}

	// Collect final matched providers and routes across all matched files
	const finalProviders: Array<{ file: string; fact: IProviderFact }> = []
	const finalComponents: Array<{ file: string; usage: IComponentUsageFact }> = []
	const finalRoutes: Array<{ file: string; route: IRouteFact }> = []

	for (const f of matchedFiles) {
		const rec = index.files.get(f)
		if (!rec) continue
		if (rec.facts.providers) {
			for (const p of rec.facts.providers) finalProviders.push({ file: f, fact: p })
		}
		if (rec.facts.componentUsages) {
			for (const u of rec.facts.componentUsages) finalComponents.push({ file: f, usage: u })
		}
		if (rec.facts.routes) {
			for (const r of rec.facts.routes) finalRoutes.push({ file: f, route: r })
		}
		if (rec.facts.todoTasks) {
			for (const t of rec.facts.todoTasks) matchedTasks.add(t)
		}
	}

	if (format === 'json') {
		return JSON.stringify(
			{
				target,
				filesCount: matchedFiles.size,
				files: Array.from(matchedFiles).sort(),
				components: finalComponents,
				providers: finalProviders,
				routes: finalRoutes,
				tokens: Array.from(matchedTokens),
				tasks: Array.from(matchedTasks)
			},
			null,
			2
		)
	}

	const sections: string[] = [
		`[slice] Target: "${target}" — ${matchedFiles.size} matched file(s)`
	]

	// 1. Pages and Components section
	if (finalComponents.length > 0) {
		sections.push(`\nComponents & UI Tree:`)
		// Group by file
		const byFile = new Map<string, IComponentUsageFact[]>()
		for (const { file, usage } of finalComponents) {
			if (!byFile.has(file)) byFile.set(file, [])
			byFile.get(file)!.push(usage)
		}

		for (const [file, usages] of byFile.entries()) {
			sections.push(`  ${file}`)
			for (const u of usages) {
				const propStr = u.props.length > 0 ? u.props.map(p => `${p.isBound ? ':' : ''}${p.name}${p.value !== undefined ? `="${p.value}"` : ''}`).join(', ') : 'none'
				let line = `    L${u.lineStart}-L${u.lineEnd} <${u.name}> props: { ${propStr} }`
				if (u.dataProviderBinding) line += ` [boundTo: ${u.dataProviderBinding}]`
				if (u.parentComponent) line += ` [parent: ${u.parentComponent}]`
				sections.push(line)

				if (u.warnings) {
					for (const w of u.warnings) sections.push(`      [warning] ${w}`)
				}

				if (includeCode) {
					const code = extractSourceSnippet(index.root, file, u.lineStart, u.lineEnd)
					if (code) {
						sections.push(`      \`\`\`vue\n${code}\n      \`\`\``)
					}
				}
			}
		}
	}

	// 2. Providers section
	if (finalProviders.length > 0) {
		sections.push(`\nData Providers:`)
		for (const { file, fact: p } of finalProviders) {
			const optsStr = p.options ? JSON.stringify(p.options).replace(/"/g, '') : '{}'
			sections.push(`  ${file}`)
			sections.push(`    L${p.lineStart ?? 1}-L${p.lineEnd ?? 1} ${p.name} = ${p.type} ${optsStr}`)

			if (p.apiUrl) {
				const conf = p.apiUrl.confidence
				if (p.apiUrl.routeFilePath) {
					sections.push(
						`      apiUrl ${conf} '${p.apiUrl.url}' -> ${p.apiUrl.routeFilePath} L${p.apiUrl.routeLineStart ?? 1}-L${p.apiUrl.routeLineEnd ?? 1}`
					)
				} else if (p.apiUrl.candidates && p.apiUrl.candidates.length > 0) {
					sections.push(
						`      apiUrl ${conf} '${p.apiUrl.url}' -> candidates: ${p.apiUrl.candidates.join(', ')}`
					)
				}
			}

			if (includeCode && p.lineStart && p.lineEnd) {
				const code = extractSourceSnippet(index.root, file, p.lineStart, p.lineEnd)
				if (code) {
					sections.push(`      \`\`\`ts\n${code}\n      \`\`\``)
				}
			}
		}
	}

	// 3. API Routes section
	if (finalRoutes.length > 0) {
		sections.push(`\nServer API Routes:`)
		for (const { file, route: r } of finalRoutes) {
			sections.push(`  ${file} -> ${r.method || 'ALL'} ${r.path}`)
		}
	}

	// 4. Linked Tasks
	if (matchedTasks.size > 0) {
		sections.push(`\nLinked TODO Tasks:`)
		for (const t of Array.from(matchedTasks).sort()) {
			sections.push(`  - ${t}`)
		}
	}

	// 5. On-Demand Git History (if includeGit)
	if (includeGit) {
		sections.push(`\nRecent Git Commits:`)
		const topFiles = Array.from(matchedFiles).slice(0, 3)
		for (const f of topFiles) {
			const commits = getGitHistory(index.root, f)
			if (commits.length > 0) {
				sections.push(`  ${f}:`)
				for (const c of commits) sections.push(`    ${c}`)
			}
		}
	}

	return sections.join('\n')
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

		let textOutput = ''

		switch (scope) {
			case 'overview':
				textOutput = handleOverview(index, format)
				break
			case 'stats':
				textOutput = handleStats(index, format)
				break
			case 'components':
				textOutput = handleComponents(index, args.target, limit, format)
				break
			case 'providers':
				textOutput = handleProviders(index, args.target, limit, format)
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

		return {
			content: [
				{
					type: 'text' as const,
					text: textOutput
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
