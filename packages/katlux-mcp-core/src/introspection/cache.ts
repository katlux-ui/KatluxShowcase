/**
 * Strictly RAM-only workspace index cache and delta sync engine.
 * Never writes to disk.
 */

import { resolve } from 'node:path'
import { existsSync, statSync } from 'node:fs'
import { assertInspectableRoot, safeReadFile } from '../utils/pathConfinement.js'
import {
	walkProjectWorkspace,
	extractBasicFileFacts,
	isInspectableSourceFile,
	resolveInstalledPackageVersion,
	evaluatePackageGate
} from './scanner.js'
import { buildProjectGraph } from './graph.js'
import { buildWorkspaceTestSummary } from './analyzers/testAnalyzer.js'
import { buildWorkspaceI18nSummary } from './analyzers/i18nAnalyzer.js'
import type { IWorkspaceIndex, IWorkspaceIndexStats, IFileRecord } from './types.js'
import type { IActivePluginInfo, IWorkspaceEnricher } from '../plugin/types.js'

const workspaceIndexes = new Map<string, IWorkspaceIndex>()

function updateMemoryStats(index: IWorkspaceIndex): void {
	let filesBytes = 0
	for (const [path, record] of index.files.entries()) {
		filesBytes += path.length * 2 + 128
		filesBytes += JSON.stringify(record.facts).length * 2
		filesBytes += JSON.stringify(record.imports).length * 2
		filesBytes += record.exports.reduce((acc, e) => acc + e.length * 2, 0)
	}

	let graphBytes = 0
	for (const [id, node] of index.graph.nodes.entries()) {
		graphBytes += id.length * 2 + 128
		graphBytes += node.uses.size * 64
		graphBytes += node.usedBy.size * 64
	}

	let externalTypesBytes = 0
	for (const [name, decl] of index.externalTypes.entries()) {
		externalTypesBytes += name.length * 2 + 128
		externalTypesBytes += JSON.stringify(decl.fields).length * 2
	}

	const mem = process.memoryUsage()
	index.stats.memory = {
		filesBytes,
		graphBytes,
		externalTypesBytes,
		heapUsed: mem.heapUsed,
		heapTotal: mem.heapTotal,
		rss: mem.rss
	}
}

export const DEFAULT_PER_FILE_TIMEOUT_MS = 2_000

export interface ISyncOptions {
	yieldEvery?: number
	maxFiles?: number
	timeoutMs?: number
	perFileTimeoutMs?: number
	forceCold?: boolean
	enrichers?: IWorkspaceEnricher[]
	activePlugins?: IActivePluginInfo[]
}

function getEnricherSignature(enrichers: IWorkspaceEnricher[]): string {
	return enrichers.map(e => e.id).sort().join(',')
}

/**
 * Gets or delta-syncs the in-memory workspace index for the given root directory.
 */
export async function getOrSyncWorkspaceIndex(
	root: string = process.cwd(),
	options: ISyncOptions = {}
): Promise<IWorkspaceIndex> {
	const canonicalRoot = assertInspectableRoot(root)
	const activeEnrichers = (options.enrichers || []).filter(
		e => !e.isActiveForWorkspace || e.isActiveForWorkspace(canonicalRoot)
	)
	const enricherSig = getEnricherSignature(activeEnrichers)
	const perFileTimeoutMs = options.perFileTimeoutMs ?? DEFAULT_PER_FILE_TIMEOUT_MS
	const existingIndex = workspaceIndexes.get(canonicalRoot)

	if (!existingIndex || options.forceCold || (existingIndex.enricherSignature ?? '') !== enricherSig) {
		const startTime = Date.now()
		const files = new Map<string, IFileRecord>()
		const packageVersions = new Map<string, string>()

		const walkResult = await walkProjectWorkspace(
			canonicalRoot,
			async (relPath, stat, walkDeadlineMs) => {
				const check = isInspectableSourceFile(relPath)
				if (!check.inspectable) return

				let content: string | null = null
				try {
					content = safeReadFile(canonicalRoot, relPath)
				} catch {
					return
				}
				if (content === null) return

				const fileDeadlineMs = Math.min(walkDeadlineMs, Date.now() + perFileTimeoutMs)
				let extracted: ReturnType<typeof extractBasicFileFacts>
				try {
					extracted = extractBasicFileFacts(
						relPath,
						content,
						check.kind || 'other',
						canonicalRoot,
						packageVersions,
						activeEnrichers,
						{ deadlineMs: fileDeadlineMs }
					)
				} catch {
					return
				}
				files.set(relPath, {
					filePath: relPath,
					mtimeMs: stat.mtimeMs,
					size: stat.size,
					imports: extracted.imports,
					exports: extracted.exports,
					facts: extracted.facts
				})
			},
			{
				yieldEvery: options.yieldEvery,
				maxFiles: options.maxFiles,
				timeoutMs: options.timeoutMs
			}
		)

		const graph = buildProjectGraph(files, activeEnrichers, canonicalRoot)
		const testSummary = buildWorkspaceTestSummary(files, graph, canonicalRoot, packageVersions)
		const i18nSummary = buildWorkspaceI18nSummary(files)
		const coldMs = Date.now() - startTime

		const stats: IWorkspaceIndexStats = {
			coldMs,
			warmMs: 0,
			lastSyncedAt: Date.now(),
			syncCount: 1,
			mutationVersion: 1,
			filesIndexed: files.size,
			cached: 0,
			reparsed: files.size,
			deleted: 0,
			skipped: walkResult.skipped,
			truncated: walkResult.truncated,
			truncationReason: walkResult.truncationReason,
			memory: {
				filesBytes: 0,
				graphBytes: 0,
				externalTypesBytes: 0,
				heapUsed: 0,
				heapTotal: 0,
				rss: 0
			}
		}

		const index: IWorkspaceIndex = {
			root: canonicalRoot,
			stats,
			files,
			graph,
			externalTypes: new Map(),
			packageVersions,
			testSummary,
			i18nSummary,
			activePlugins: options.activePlugins,
			enrichers: activeEnrichers,
			enricherSignature: enricherSig
		}

		updateMemoryStats(index)
		workspaceIndexes.set(canonicalRoot, index)
		return index
	}

	const startTime = Date.now()
	const currentFiles = new Set<string>()
	let cached = 0
	let reparsed = 0
	let deleted = 0

	if (!existingIndex.packageVersions) {
		existingIndex.packageVersions = new Map<string, string>()
	}
	if (options.activePlugins) {
		existingIndex.activePlugins = options.activePlugins
	}

	let packageManifestChanged = false
	const manifestFiles = ['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb']
	for (const mf of manifestFiles) {
		const p = resolve(canonicalRoot, mf)
		try {
			if (existsSync(p)) {
				const st = statSync(p)
				if (st.mtimeMs > (existingIndex.stats.lastSyncedAt || 0)) {
					packageManifestChanged = true
					break
				}
			}
		} catch {
			// ignore
		}
	}

	if (packageManifestChanged) {
		existingIndex.packageVersions.clear()
	}

	const walkResult = await walkProjectWorkspace(
		canonicalRoot,
		async (relPath, stat, walkDeadlineMs) => {
			currentFiles.add(relPath)
			const existing = existingIndex.files.get(relPath)

			if (existing && existing.mtimeMs === stat.mtimeMs && existing.size === stat.size && !packageManifestChanged) {
				cached++
				return
			}

			const check = isInspectableSourceFile(relPath)
			if (!check.inspectable) return

			let content: string | null = null
			try {
				content = safeReadFile(canonicalRoot, relPath)
			} catch {
				return
			}
			if (content === null) return

			const fileDeadlineMs = Math.min(walkDeadlineMs, Date.now() + perFileTimeoutMs)
			let extracted: ReturnType<typeof extractBasicFileFacts>
			try {
				extracted = extractBasicFileFacts(
					relPath,
					content,
					check.kind || 'other',
					canonicalRoot,
					existingIndex.packageVersions,
					activeEnrichers,
					{ deadlineMs: fileDeadlineMs }
				)
			} catch {
				return
			}
			existingIndex.files.set(relPath, {
				filePath: relPath,
				mtimeMs: stat.mtimeMs,
				size: stat.size,
				imports: extracted.imports,
				exports: extracted.exports,
				facts: extracted.facts
			})
			reparsed++
		},
		{
			yieldEvery: options.yieldEvery,
			maxFiles: options.maxFiles,
			timeoutMs: options.timeoutMs
		}
	)

	if (packageManifestChanged) {
		for (const rec of existingIndex.files.values()) {
			if (rec.facts.annotations) {
				for (const ann of rec.facts.annotations) {
					if (ann.packageGate) {
						const installed = resolveInstalledPackageVersion(canonicalRoot, ann.packageGate.packageName, existingIndex.packageVersions)
						ann.packageGate.installedVersion = installed
						ann.packageGate.status = evaluatePackageGate(ann.packageGate, installed)
					}
				}
			}
		}
	}

	if (!walkResult.truncated) {
		for (const key of Array.from(existingIndex.files.keys())) {
			if (!currentFiles.has(key)) {
				existingIndex.files.delete(key)
				deleted++
			}
		}
	}

	if (reparsed > 0 || deleted > 0) {
		existingIndex.graph = buildProjectGraph(existingIndex.files, activeEnrichers, canonicalRoot)
		existingIndex.testSummary = buildWorkspaceTestSummary(
			existingIndex.files,
			existingIndex.graph,
			canonicalRoot,
			existingIndex.packageVersions
		)
		existingIndex.i18nSummary = buildWorkspaceI18nSummary(existingIndex.files)
		existingIndex.stats.mutationVersion = (existingIndex.stats.mutationVersion ?? 0) + 1
		if (existingIndex.gitCache) {
			existingIndex.gitCache.workingTree.clear()
		}
	}

	existingIndex.stats.warmMs = Date.now() - startTime
	existingIndex.stats.lastSyncedAt = Date.now()
	existingIndex.stats.syncCount++
	existingIndex.stats.cached = cached
	existingIndex.stats.reparsed = reparsed
	existingIndex.stats.deleted = deleted
	existingIndex.stats.filesIndexed = existingIndex.files.size
	existingIndex.stats.skipped = walkResult.skipped
	existingIndex.stats.truncated = walkResult.truncated
	existingIndex.stats.truncationReason = walkResult.truncationReason

	updateMemoryStats(existingIndex)
	return existingIndex
}

export function clearWorkspaceIndexCache(root?: string): void {
	if (root) {
		try {
			const canonical = assertInspectableRoot(root)
			workspaceIndexes.delete(canonical)
		} catch {
			// ignore
		}
	} else {
		workspaceIndexes.clear()
	}
}

export function schedulePrewarm(cwd: string = process.cwd(), options: ISyncOptions = {}): void {
	try {
		assertInspectableRoot(cwd)
	} catch {
		return
	}

	setImmediate(() => {
		getOrSyncWorkspaceIndex(cwd, { yieldEvery: 50, ...options })
			.then((index) => {
				index.stats.prewarmedAt = Date.now()
			})
			.catch(() => {
				// Non-blocking pre-warm never crashes MCP server
			})
	})
}
