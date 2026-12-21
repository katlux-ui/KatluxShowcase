/**
 * Handlers for 'overview' and 'stats' scopes of katlux_inspect_project (Katlux-agnostic core + plugin extras).
 */

import { basename } from 'node:path'
import { getProjectPackageInfo } from './helpers.js'
import { buildWorkspacePackageSummary } from '../../introspection/packageAndCycleAnalysis.js'
import type { IWorkspaceIndex } from '../../introspection/types.js'

export function handleOverview(index: IWorkspaceIndex, format: 'text' | 'json'): string {
	const { frameworks, katluxPackages } = getProjectPackageInfo(index.root)
	const activePlugins = index.activePlugins || []
	const activeEnrichers = index.enrichers || []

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
		if (record.facts.kind === 'test') continue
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

	const pluginExtras = activeEnrichers
		.map(e => e.getOverviewExtras?.(index))
		.filter((x): x is NonNullable<typeof x> => Boolean(x))

	const hasHelperEnricher = activeEnrichers.some(e => e.id === 'helper')
	const pkgSummary = index.packageSummary ?? buildWorkspacePackageSummary(index.files, index.graph)

	if (format === 'json') {
		const result: Record<string, unknown> = {
			frameworks,
			...(hasHelperEnricher || Object.keys(katluxPackages).length > 0 ? { katluxPackages } : {}),
			activePlugins: [
				{ id: 'core', packageName: '@katlux/mcp-core', active: true },
				...activePlugins.map(p => ({
					id: p.id,
					packageName: p.packageName,
					active: p.active,
					...(p.statusReason ? { statusReason: p.statusReason } : {}),
					tools: p.tools
				}))
			],
			counts: {
				pages: pageCount,
				customComponents: customCompCount,
				...(hasHelperEnricher || providerCount > 0 ? { providers: providerCount } : {}),
				routes: routeCount,
				...(hasHelperEnricher && topKatlux.length > 0 ? { topKatluxComponents: Object.fromEntries(topKatlux) } : {})
			},
			index: {
				files: index.files.size,
				ramMb: Number(totalRamMb),
				coldMs: index.stats.coldMs,
				warmMs: index.stats.warmMs
			}
		}
		if (pkgSummary.scripts.length > 0) {
			result.scripts = pkgSummary.scripts.map(s => ({
				manifestPath: s.manifestPath,
				name: s.name,
				command: s.command
			}))
		}
		if (
			pkgSummary.missingDependencies.length > 0 ||
			pkgSummary.unusedDependencies.length > 0 ||
			pkgSummary.circularImports.length > 0
		) {
			result.packageDiagnostics = {
				missingDependencies: pkgSummary.missingDependencies.length,
				unusedDependencies: pkgSummary.unusedDependencies.length,
				circularImports: pkgSummary.circularImports.length
			}
		}
		if (readyWorkarounds.length > 0) {
			result.actionableWorkarounds = readyWorkarounds
		}
		return JSON.stringify(result, null, 2)
	}

	const fwStr = Object.entries(frameworks).map(([k, v]) => `${k}@${v}`).join(', ') || 'Generic TS/JS'
	const katluxStr = Object.entries(katluxPackages).map(([k, v]) => `${k}@${v}`).join(', ')

	const pluginNames = ['core', ...activePlugins.filter(p => p.active).map(p => p.id)]
	const inactivePlugins = activePlugins.filter(p => !p.active)

	const lines = [
		`[overview] Project: ${basename(index.root)}`,
		`  Framework: ${fwStr}${katluxStr ? ` | Packages: ${katluxStr}` : ''}`,
		`  Active MCP Plugins: ${pluginNames.join(', ')}${inactivePlugins.length > 0 ? ` (inactive: ${inactivePlugins.map(p => `${p.id}: ${p.statusReason}`).join('; ')})` : ''}`,
		hasHelperEnricher || providerCount > 0
			? `  Counts: ${pageCount} pages, ${customCompCount} custom components, ${providerCount} providers, ${routeCount} server routes`
			: `  Counts: ${pageCount} pages, ${customCompCount} custom components, ${routeCount} server routes`
	]

	if (hasHelperEnricher && topKatlux.length > 0) {
		lines.push(`  Top Katlux usages: ${topKatlux.map(([name, count]) => `${name} (${count})`).join(', ')}`)
	}

	for (const extra of pluginExtras) {
		if (extra.summaryLines) {
			for (const l of extra.summaryLines) {
				lines.push(`  ${l}`)
			}
		}
	}

	lines.push(`  Index: ${index.files.size} files, ${totalRamMb} MB RAM, cold ${index.stats.coldMs}ms / warm ${index.stats.warmMs}ms`)
	if (pkgSummary.scripts.length > 0) {
		const scriptNames = pkgSummary.scripts.slice(0, 8).map(s => (s.manifestPath === 'package.json' ? s.name : `${s.manifestPath}:${s.name}`))
		const moreScripts = pkgSummary.scripts.length > 8 ? `, +${pkgSummary.scripts.length - 8} more` : ''
		lines.push(`  Scripts (${pkgSummary.scripts.length}): ${scriptNames.join(', ')}${moreScripts}`)
	}
	if (
		pkgSummary.missingDependencies.length > 0 ||
		pkgSummary.unusedDependencies.length > 0 ||
		pkgSummary.circularImports.length > 0
	) {
		lines.push(
			`  Package & Import Diagnostics: ${pkgSummary.missingDependencies.length} missing dep(s), ${pkgSummary.unusedDependencies.length} unused dep(s), ${pkgSummary.circularImports.length} circular import(s)`
		)
	}
	lines.push(`  Hint: Use scope:'slice' target:'<entity>' for a cross-stack view, or scope:'stats' for memory & index diagnostics.`)

	for (const p of activePlugins) {
		if (p.active && p.guidance && p.guidance.length > 0) {
			for (const g of p.guidance) {
				lines.push(`  [plugin:${p.id}] ${g}`)
			}
		}
	}

	if (readyWorkarounds.length > 0) {
		lines.push(`  ⚡ Actionable Workarounds (${readyWorkarounds.length} ready to refactor after package update):`)
		for (const w of readyWorkarounds) {
			const taskStr = w.taskId ? ` [${w.taskId}]` : ''
			lines.push(`    - ${w.file}:${w.line} [${w.packageName}@${w.installedVersion} ${w.operator} ${w.targetVersion}]${taskStr}: ${w.message}`)
		}
	}

	return lines.join('\n')
}

export function handleStats(index: IWorkspaceIndex, format: 'text' | 'json'): string {
	const stats = index.stats
	const mem = stats.memory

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

	let totalEdges = 0
	for (const node of index.graph.nodes.values()) {
		totalEdges += node.uses.size
	}

	const pkgSummary = index.packageSummary ?? buildWorkspacePackageSummary(index.files, index.graph)
	const packageWarningsCount =
		pkgSummary.missingDependencies.length +
		pkgSummary.unusedDependencies.length +
		pkgSummary.circularImports.length
	warningsCount += packageWarningsCount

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
					warningsCount,
					scriptsCount: pkgSummary.scripts.length,
					missingDependenciesCount: pkgSummary.missingDependencies.length,
					unusedDependenciesCount: pkgSummary.unusedDependencies.length,
					circularImportsCount: pkgSummary.circularImports.length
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
		`   Package Scripts: ${pkgSummary.scripts.length} | Missing Deps: ${pkgSummary.missingDependencies.length} | Unused Deps: ${pkgSummary.unusedDependencies.length} | Circular Imports: ${pkgSummary.circularImports.length}`,
		`   Flagged Warnings: ${warningsCount}`
	]

	return lines.join('\n')
}
