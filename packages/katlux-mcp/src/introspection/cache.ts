/**
 * Strictly RAM-only workspace index cache and delta sync engine.
 * Never writes to disk (no cache files in .nuxt or node_modules).
 * Keeps Layer 1 (Per-file facts) and Layer 2 (Bidirectional cross-stack graph) in Node process memory.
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
import type { IWorkspaceIndex, IWorkspaceIndexStats, IFileRecord } from './types.js'

// In-memory workspace indexes keyed by canonical root path. Strictly RAM-only.
const workspaceIndexes = new Map<string, IWorkspaceIndex>()

/**
 * Estimates in-memory byte size of Layer 1 records, Layer 2 graph, and external types.
 */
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

export interface ISyncOptions {
	yieldEvery?: number
	maxFiles?: number
	timeoutMs?: number
	forceCold?: boolean
}

/**
 * Gets or delta-syncs the in-memory workspace index for the given root directory.
 * Cold scan: walks files, extracts basic facts, builds Layer 2 graph in RAM.
 * Warm delta sync: checks (mtimeMs, size) against cached records. Unchanged files cost 0 ms.
 * Rebuilds Layer 2 graph only if reparsed > 0 or deleted > 0.
 */
export async function getOrSyncWorkspaceIndex(
	root: string = process.cwd(),
	options: ISyncOptions = {}
): Promise<IWorkspaceIndex> {
	const canonicalRoot = assertInspectableRoot(root)
	const existingIndex = workspaceIndexes.get(canonicalRoot)

	if (!existingIndex || options.forceCold) {
		// Cold scan
		const startTime = Date.now()
		const files = new Map<string, IFileRecord>()
		const packageVersions = new Map<string, string>()

		const walkResult = await walkProjectWorkspace(
			canonicalRoot,
			async (relPath, stat) => {
				const check = isInspectableSourceFile(relPath)
				if (!check.inspectable) return

				const content = safeReadFile(canonicalRoot, relPath)
				if (content === null) return

				const extracted = extractBasicFileFacts(relPath, content, check.kind || 'other', canonicalRoot, packageVersions)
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

		const graph = buildProjectGraph(files)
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
			packageVersions
		}

		updateMemoryStats(index)
		workspaceIndexes.set(canonicalRoot, index)
		return index
	}

	// Warm delta sync
	const startTime = Date.now()
	const currentFiles = new Set<string>()
	let cached = 0
	let reparsed = 0
	let deleted = 0

	if (!existingIndex.packageVersions) {
		existingIndex.packageVersions = new Map<string, string>()
	}

	// Check if package.json or lockfiles were modified since last sync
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
		async (relPath, stat) => {
			currentFiles.add(relPath)
			const existing = existingIndex.files.get(relPath)

			if (existing && existing.mtimeMs === stat.mtimeMs && existing.size === stat.size && !packageManifestChanged) {
				cached++
				return
			}

			// Added or modified file -> reparse
			const check = isInspectableSourceFile(relPath)
			if (!check.inspectable) return

			const content = safeReadFile(canonicalRoot, relPath)
			if (content === null) return

			const extracted = extractBasicFileFacts(relPath, content, check.kind || 'other', canonicalRoot, existingIndex.packageVersions)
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

	// Refresh package gates across all files if package manifest changed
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

	// Detect deleted files (skip eviction if walk was truncated to avoid dropping unvisited cached files)
	if (!walkResult.truncated) {
		for (const key of Array.from(existingIndex.files.keys())) {
			if (!currentFiles.has(key)) {
				existingIndex.files.delete(key)
				deleted++
			}
		}
	}

	// Conditional Layer 2 graph rebuild: only when files were modified, added or deleted
	if (reparsed > 0 || deleted > 0) {
		existingIndex.graph = buildProjectGraph(existingIndex.files)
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

/**
 * Clears the RAM cache for a workspace or all workspaces (primarily for test isolation).
 */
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

/**
 * Schedules non-blocking background pre-warming of the workspace index on IDE / server startup.
 * Yields every 50 files so MCP stdio JSON-RPC requests are never delayed.
 */
export function schedulePrewarm(cwd: string = process.cwd()): void {
	try {
		// Only prewarm if current directory passes inspectable root checks
		assertInspectableRoot(cwd)
	} catch {
		return
	}

	// Schedule in next tick
	setImmediate(() => {
		getOrSyncWorkspaceIndex(cwd, { yieldEvery: 50 })
			.then((index) => {
				index.stats.prewarmedAt = Date.now()
			})
			.catch(() => {
				// Non-blocking background pre-warm should never crash the MCP server process
			})
	})
}

