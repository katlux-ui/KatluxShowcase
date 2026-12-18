/**
 * Strictly RAM-only workspace index cache and delta sync engine.
 * Never writes to disk.
 */

import { AsyncLocalStorage } from 'node:async_hooks'
import { resolve, dirname } from 'node:path'
import { existsSync, statSync, watch, type FSWatcher } from 'node:fs'
import { assertInspectableRoot, isDenylistedPath, safeReadFile } from '../utils/pathConfinement.js'
import { WorkspaceFS } from '../utils/workspaceFs.js'
import { redactSourceSecrets } from './redact.js'
import { GitIgnoreMatcher } from './gitignore.js'
import {
	walkProjectWorkspace,
	extractBasicFileFacts,
	isInspectableSourceFile,
	resolveInstalledPackageVersion,
	evaluatePackageGate,
	getWorkspaceImportResolver,
	clearImportResolverCache,
	EXCLUDED_DIRS
} from './scanner.js'
import { buildProjectGraph, patchProjectGraph } from './graph.js'
import { buildWorkspacePackageSummary } from './packageAndCycleAnalysis.js'
import { buildWorkspaceTestSummary } from './analyzers/testAnalyzer.js'
import { buildWorkspaceI18nSummary } from './analyzers/i18nAnalyzer.js'
import { buildWorkspaceDatabaseSummary } from './analyzers/ormAnalyzer.js'
import type { IWorkspaceIndex, IWorkspaceIndexStats, IFileRecord } from './types.js'
import type { IActivePluginInfo, IWorkspaceEnricher } from '../plugin/types.js'

interface IWorkspaceWatcherState {
	watcher: FSWatcher | null
	active: boolean
	unavailable: boolean
	dirty: boolean
	fullRescanNeeded: boolean
	packageManifestChanged: boolean
	dirtyPaths: Set<string>
	idleTimer: ReturnType<typeof setTimeout> | null
	gitignoreMatcher: GitIgnoreMatcher | null
}

const MANIFEST_FILES = new Set(['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb'])

export const MAX_DIRTY_PATHS = 200
export const WATCHER_IDLE_TTL_MS = 5 * 60 * 1000

const workspaceIndexes = new Map<string, IWorkspaceIndex>()
const workspaceWatchers = new Map<string, IWorkspaceWatcherState>()
const inFlightSyncs = new Map<string, Promise<IWorkspaceIndex>>()
const batchIndexStorage = new AsyncLocalStorage<Map<string, IWorkspaceIndex>>()

export const introspectionCacheHooks = {
	watch,
	walkProjectWorkspace
}

/**
 * Executes an async or sync callback inside an isolated batch snapshot scope so
 * repeated `getOrSyncWorkspaceIndex` calls inside a single `katlux_batch` skip walks.
 */
export function runWithWorkspaceIndexBatchScope<T>(fn: () => T): T {
	return batchIndexStorage.run(new Map<string, IWorkspaceIndex>(), fn)
}

/**
 * Invalidates the active batch snapshot (e.g. after a mutating tool runs inside a batch).
 */
export function invalidateWorkspaceIndexBatchScope(root?: string): void {
	const store = batchIndexStorage.getStore()
	if (!store) return
	if (!root) {
		store.clear()
		return
	}
	try {
		const canonical = assertInspectableRoot(root)
		for (const key of Array.from(store.keys())) {
			if (key.startsWith(`${canonical}::`)) {
				store.delete(key)
			}
		}
	} catch {
		store.clear()
	}
}

function refreshProcessMemoryUsage(index: IWorkspaceIndex): void {
	const mem = process.memoryUsage()
	index.stats.memory.heapUsed = mem.heapUsed
	index.stats.memory.heapTotal = mem.heapTotal
	index.stats.memory.rss = mem.rss
}

function countTextLines(content: string): number {
	if (!content) return 0
	let lines = 1
	for (let i = 0; i < content.length; i++) {
		if (content.charCodeAt(i) === 10) lines++
	}
	return lines
}

function updateMemoryStats(index: IWorkspaceIndex): void {
	let filesBytes = 0
	for (const [path, record] of index.files.entries()) {
		filesBytes += path.length * 2 + 128
		filesBytes += JSON.stringify(record.facts).length * 2
		filesBytes += JSON.stringify(record.imports).length * 2
		filesBytes += record.exports.reduce((acc, e) => acc + e.length * 2, 0)
	}
	if (index.textIndex) {
		for (const [path, text] of index.textIndex.entries()) {
			filesBytes += path.length * 2 + text.length * 2 + 64
		}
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
	watch?: boolean
	snapshotTtlMs?: number
	enrichers?: IWorkspaceEnricher[]
	activePlugins?: IActivePluginInfo[]
}

function getEnricherSignature(enrichers: IWorkspaceEnricher[]): string {
	return enrichers.map(e => e.id).sort().join(',')
}

function disposeSingleWatcher(canonicalRoot: string): void {
	const state = workspaceWatchers.get(canonicalRoot)
	if (!state) return
	if (state.idleTimer) {
		clearTimeout(state.idleTimer)
		state.idleTimer = null
	}
	if (state.watcher) {
		try {
			state.watcher.close()
		} catch {
			// ignore close failures
		}
		state.watcher = null
	}
	state.active = false
}

/**
 * Disposes active filesystem watchers for a workspace root (or all roots).
 */
export function disposeWorkspaceWatchers(root?: string): void {
	if (root) {
		try {
			const canonical = assertInspectableRoot(root)
			disposeSingleWatcher(canonical)
			workspaceWatchers.delete(canonical)
		} catch {
			// ignore
		}
		return
	}
	for (const canonicalRoot of Array.from(workspaceWatchers.keys())) {
		disposeSingleWatcher(canonicalRoot)
	}
	workspaceWatchers.clear()
}

function refreshWatcherIdleTimer(canonicalRoot: string, state: IWorkspaceWatcherState): void {
	if (state.idleTimer) {
		clearTimeout(state.idleTimer)
	}
	const timer = setTimeout(() => {
		disposeSingleWatcher(canonicalRoot)
		const cur = workspaceWatchers.get(canonicalRoot)
		if (cur === state) {
			workspaceWatchers.delete(canonicalRoot)
		}
	}, WATCHER_IDLE_TTL_MS)
	timer.unref?.()
	state.idleTimer = timer
}

function ensureWorkspaceWatcher(canonicalRoot: string): IWorkspaceWatcherState {
	let state = workspaceWatchers.get(canonicalRoot)
	if (state) {
		if (state.active) {
			refreshWatcherIdleTimer(canonicalRoot, state)
		}
		return state
	}

	state = {
		watcher: null,
		active: false,
		unavailable: false,
		dirty: false,
		fullRescanNeeded: false,
		packageManifestChanged: false,
		dirtyPaths: new Set<string>(),
		idleTimer: null,
		gitignoreMatcher: null
	}
	workspaceWatchers.set(canonicalRoot, state)

	try {
		const watcher = introspectionCacheHooks.watch(
			canonicalRoot,
			{ recursive: true },
			(_eventType, rawFilename) => {
				if (!workspaceIndexes.has(canonicalRoot)) {
					disposeSingleWatcher(canonicalRoot)
					workspaceWatchers.delete(canonicalRoot)
					return
				}

				if (!rawFilename) {
					state!.dirty = true
					state!.fullRescanNeeded = true
					return
				}

				const relPath = String(rawFilename).replace(/\\/g, '/').replace(/^\.\//, '')
				if (!relPath) {
					state!.dirty = true
					state!.fullRescanNeeded = true
					return
				}

				const segments = relPath.split('/')
				if (segments.some(seg => EXCLUDED_DIRS.has(seg))) {
					return
				}
				if (isDenylistedPath(relPath)) {
					return
				}

				state!.dirty = true
				if (relPath === '.gitignore' || relPath.endsWith('/.gitignore')) {
					state!.fullRescanNeeded = true
					state!.gitignoreMatcher = null
					return
				}
				if (MANIFEST_FILES.has(relPath)) {
					state!.packageManifestChanged = true
					state!.fullRescanNeeded = true
					return
				}

				if (!state!.fullRescanNeeded) {
					state!.dirtyPaths.add(relPath)
					if (state!.dirtyPaths.size > MAX_DIRTY_PATHS) {
						state!.dirtyPaths.clear()
						state!.fullRescanNeeded = true
					}
				}
			}
		)

		watcher.unref?.()
		watcher.on('error', () => {
			state!.unavailable = true
			state!.fullRescanNeeded = true
			disposeSingleWatcher(canonicalRoot)
		})

		state.watcher = watcher
		state.active = true
		refreshWatcherIdleTimer(canonicalRoot, state)
	} catch {
		state.unavailable = true
		state.active = false
		state.fullRescanNeeded = true
	}

	return state
}

function yieldForWatcherEvents(): Promise<void> {
	return new Promise<void>((resolveYield) => {
		setTimeout(() => setImmediate(resolveYield), 0)
	})
}

function getOrLoadGitIgnoreMatcher(canonicalRoot: string, state: IWorkspaceWatcherState): GitIgnoreMatcher {
	if (state.gitignoreMatcher) return state.gitignoreMatcher
	const matcher = new GitIgnoreMatcher()
	const wfs = new WorkspaceFS(canonicalRoot, { trustedRoot: true })
	try {
		if (wfs.exists('.gitignore')) {
			matcher.addGitIgnore(wfs.readFile('.gitignore', 'utf-8'), '')
		}
	} catch {
		// ignore
	}
	state.gitignoreMatcher = matcher
	return matcher
}

function checkAncestorGitIgnores(wfs: WorkspaceFS, matcher: GitIgnoreMatcher, relPath: string): void {
	let dir = dirname(relPath)
	const dirs: string[] = []
	while (dir && dir !== '.' && dir !== '/') {
		dirs.push(dir)
		const parent = dirname(dir)
		if (parent === dir) break
		dir = parent
	}
	for (let i = dirs.length - 1; i >= 0; i--) {
		const d = dirs[i]
		const giPath = `${d}/.gitignore`
		try {
			if (wfs.exists(giPath)) {
				matcher.addGitIgnore(wfs.readFile(giPath, 'utf-8'), d)
			}
		} catch {
			// ignore
		}
	}
}

function finalizeCleanReturn(
	index: IWorkspaceIndex,
	startTime: number,
	mode: 'watcher-clean' | 'batch-coalesced',
	batchStore: Map<string, IWorkspaceIndex> | undefined,
	syncKey: string
): IWorkspaceIndex {
	index.stats.warmMs = Date.now() - startTime
	index.stats.lastSyncedAt = Date.now()
	index.stats.syncCount++
	index.stats.lastSyncMode = mode
	index.stats.cached = index.files.size
	index.stats.reparsed = 0
	index.stats.deleted = 0
	refreshProcessMemoryUsage(index)
	batchStore?.set(syncKey, index)
	return index
}

/**
 * Gets or delta-syncs the in-memory workspace index for the given root directory.
 */
export async function getOrSyncWorkspaceIndex(
	root: string = process.cwd(),
	options: ISyncOptions = {}
): Promise<IWorkspaceIndex> {
	const startTime = Date.now()
	const canonicalRoot = assertInspectableRoot(root)
	const activeEnrichers = (options.enrichers || []).filter(
		e => !e.isActiveForWorkspace || e.isActiveForWorkspace(canonicalRoot)
	)
	const enricherSig = getEnricherSignature(activeEnrichers)
	const syncKey = `${canonicalRoot}::${enricherSig}`
	const batchStore = batchIndexStorage.getStore()

	if (!options.forceCold && batchStore?.has(syncKey)) {
		const batchSnap = batchStore.get(syncKey)!
		if (workspaceIndexes.get(canonicalRoot) === batchSnap) {
			if (options.activePlugins) {
				batchSnap.activePlugins = options.activePlugins
			}
			return finalizeCleanReturn(batchSnap, startTime, 'batch-coalesced', batchStore, syncKey)
		}
	}

	if (!options.forceCold && inFlightSyncs.has(syncKey)) {
		const shared = await inFlightSyncs.get(syncKey)!
		batchStore?.set(syncKey, shared)
		return shared
	}

	const syncPromise = executeWorkspaceIndexSync(
		canonicalRoot,
		activeEnrichers,
		enricherSig,
		options,
		startTime,
		batchStore,
		syncKey
	)

	if (!options.forceCold) {
		inFlightSyncs.set(syncKey, syncPromise)
	}
	try {
		return await syncPromise
	} finally {
		if (inFlightSyncs.get(syncKey) === syncPromise) {
			inFlightSyncs.delete(syncKey)
		}
	}
}

async function executeWorkspaceIndexSync(
	canonicalRoot: string,
	activeEnrichers: IWorkspaceEnricher[],
	enricherSig: string,
	options: ISyncOptions,
	startTime: number,
	batchStore: Map<string, IWorkspaceIndex> | undefined,
	syncKey: string
): Promise<IWorkspaceIndex> {
	const perFileTimeoutMs = options.perFileTimeoutMs ?? DEFAULT_PER_FILE_TIMEOUT_MS
	const existingIndex = workspaceIndexes.get(canonicalRoot)
	const watchEnabled = options.watch !== false

	if (!existingIndex || options.forceCold || (existingIndex.enricherSignature ?? '') !== enricherSig) {
		clearImportResolverCache(canonicalRoot)
		const importResolver = getWorkspaceImportResolver(canonicalRoot)
		const files = new Map<string, IFileRecord>()
		const textIndex = new Map<string, string>()
		const packageVersions = new Map<string, string>()

		const walkResult = await introspectionCacheHooks.walkProjectWorkspace(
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
						{ deadlineMs: fileDeadlineMs, importResolver }
					)
				} catch {
					return
				}
				const redactedText = redactSourceSecrets(content)
				textIndex.set(relPath, redactedText)
				files.set(relPath, {
					filePath: relPath,
					mtimeMs: stat.mtimeMs,
					size: stat.size,
					lineCount: countTextLines(redactedText),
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
		const databaseSummary = buildWorkspaceDatabaseSummary(files)
		const packageSummary = buildWorkspacePackageSummary(files, graph)
		const coldMs = Date.now() - startTime

		const stats: IWorkspaceIndexStats = {
			coldMs,
			warmMs: 0,
			lastSyncedAt: Date.now(),
			syncCount: 1,
			mutationVersion: 1,
			lastSyncMode: 'cold',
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
			textIndex,
			graph,
			externalTypes: new Map(),
			packageVersions,
			testSummary,
			i18nSummary,
			databaseSummary,
			packageSummary,
			activePlugins: options.activePlugins,
			enrichers: activeEnrichers,
			enricherSignature: enricherSig
		}

		updateMemoryStats(index)
		workspaceIndexes.set(canonicalRoot, index)
		if (watchEnabled) {
			disposeSingleWatcher(canonicalRoot)
			workspaceWatchers.delete(canonicalRoot)
			ensureWorkspaceWatcher(canonicalRoot)
		}
		batchStore?.set(syncKey, index)
		return index
	}

	if (!existingIndex.packageVersions) {
		existingIndex.packageVersions = new Map<string, string>()
	}
	const existingTextIndex = existingIndex.textIndex ?? (existingIndex.textIndex = new Map<string, string>())
	if (options.activePlugins) {
		existingIndex.activePlugins = options.activePlugins
	}

	const watcherState = watchEnabled ? ensureWorkspaceWatcher(canonicalRoot) : undefined

	if (
		options.snapshotTtlMs &&
		options.snapshotTtlMs > 0 &&
		!existingIndex.stats.truncated &&
		Date.now() - existingIndex.stats.lastSyncedAt < options.snapshotTtlMs &&
		(!watcherState?.active || !watcherState.dirty)
	) {
		return finalizeCleanReturn(existingIndex, startTime, 'watcher-clean', batchStore, syncKey)
	}

	if (watcherState?.active && !watcherState.unavailable && !existingIndex.stats.truncated) {
		if (!watcherState.dirty) {
			await yieldForWatcherEvents()
		}

		if (
			watcherState.active &&
			!watcherState.unavailable &&
			!watcherState.dirty &&
			!watcherState.fullRescanNeeded &&
			watcherState.dirtyPaths.size === 0
		) {
			refreshWatcherIdleTimer(canonicalRoot, watcherState)
			return finalizeCleanReturn(existingIndex, startTime, 'watcher-clean', batchStore, syncKey)
		}

		if (
			watcherState.active &&
			!watcherState.unavailable &&
			watcherState.dirty &&
			!watcherState.fullRescanNeeded &&
			!watcherState.packageManifestChanged &&
			watcherState.dirtyPaths.size > 0 &&
			watcherState.dirtyPaths.size <= MAX_DIRTY_PATHS
		) {
			const dirtyList = Array.from(watcherState.dirtyPaths)
			watcherState.dirtyPaths.clear()
			watcherState.dirty = false

			const wfs = new WorkspaceFS(canonicalRoot, { trustedRoot: true })
			const matcher = getOrLoadGitIgnoreMatcher(canonicalRoot, watcherState)
			const dirtyImportResolver = getWorkspaceImportResolver(canonicalRoot)
			const changedFiles: string[] = []
			const deletedFiles: string[] = []
			let reparsed = 0
			let deleted = 0
			let fallbackToWalk = false

			for (const relPath of dirtyList) {
				let exists = false
				try {
					exists = wfs.exists(relPath)
				} catch {
					exists = false
				}

				if (!exists) {
					const prefix = `${relPath}/`
					const hasChildFiles = Array.from(existingIndex.files.keys()).some(k => k.startsWith(prefix))
					if (hasChildFiles) {
						fallbackToWalk = true
						break
					}
					if (existingIndex.files.has(relPath)) {
						existingIndex.files.delete(relPath)
						existingTextIndex.delete(relPath)
						deletedFiles.push(relPath)
						deleted++
					}
					continue
				}

				let stat: ReturnType<WorkspaceFS['stat']>
				try {
					stat = wfs.stat(relPath)
				} catch {
					continue
				}

				if (stat.isDirectory()) {
					fallbackToWalk = true
					break
				}

				checkAncestorGitIgnores(wfs, matcher, relPath)
				if (isDenylistedPath(relPath) || matcher.isIgnored(relPath, false)) {
					if (existingIndex.files.has(relPath)) {
						existingIndex.files.delete(relPath)
						existingTextIndex.delete(relPath)
						deletedFiles.push(relPath)
						deleted++
					}
					continue
				}

				const check = isInspectableSourceFile(relPath)
				if (!check.inspectable) {
					if (existingIndex.files.has(relPath)) {
						existingIndex.files.delete(relPath)
						existingTextIndex.delete(relPath)
						deletedFiles.push(relPath)
						deleted++
					}
					continue
				}

				let content: string | null = null
				try {
					content = safeReadFile(canonicalRoot, relPath)
				} catch {
					continue
				}
				if (content === null) continue

				const fileDeadlineMs = Date.now() + perFileTimeoutMs
				let extracted: ReturnType<typeof extractBasicFileFacts>
				try {
					extracted = extractBasicFileFacts(
						relPath,
						content,
						check.kind || 'other',
						canonicalRoot,
						existingIndex.packageVersions,
						activeEnrichers,
						{ deadlineMs: fileDeadlineMs, importResolver: dirtyImportResolver }
					)
				} catch {
					continue
				}

				const redactedText = redactSourceSecrets(content)
				existingTextIndex.set(relPath, redactedText)
				existingIndex.files.set(relPath, {
					filePath: relPath,
					mtimeMs: stat.mtimeMs,
					size: stat.size,
					lineCount: countTextLines(redactedText),
					imports: extracted.imports,
					exports: extracted.exports,
					facts: extracted.facts
				})
				changedFiles.push(relPath)
				reparsed++
			}

			if (!fallbackToWalk) {
				if (reparsed > 0 || deleted > 0) {
					if (
						changedFiles.some(f => f === 'package.json' || f.endsWith('/package.json')) ||
						deletedFiles.some(f => f === 'package.json' || f.endsWith('/package.json'))
					) {
						clearImportResolverCache(canonicalRoot)
					}
					const patchRes = patchProjectGraph(
						existingIndex.graph,
						existingIndex.files,
						{ changedFiles, deletedFiles },
						activeEnrichers,
						canonicalRoot
					)
					existingIndex.graph = patchRes.graph
					existingIndex.testSummary = buildWorkspaceTestSummary(
						existingIndex.files,
						existingIndex.graph,
						canonicalRoot,
						existingIndex.packageVersions
					)
					existingIndex.i18nSummary = buildWorkspaceI18nSummary(existingIndex.files)
					existingIndex.databaseSummary = buildWorkspaceDatabaseSummary(existingIndex.files)
					existingIndex.packageSummary = buildWorkspacePackageSummary(existingIndex.files, existingIndex.graph)
					existingIndex.stats.mutationVersion = (existingIndex.stats.mutationVersion ?? 0) + 1
					if (existingIndex.gitCache) {
						existingIndex.gitCache.workingTree.clear()
					}
					updateMemoryStats(existingIndex)
				} else {
					refreshProcessMemoryUsage(existingIndex)
				}

				existingIndex.stats.warmMs = Date.now() - startTime
				existingIndex.stats.lastSyncedAt = Date.now()
				existingIndex.stats.syncCount++
				existingIndex.stats.lastSyncMode = 'watcher-dirty'
				existingIndex.stats.cached = Math.max(0, existingIndex.files.size - reparsed)
				existingIndex.stats.reparsed = reparsed
				existingIndex.stats.deleted = deleted
				existingIndex.stats.filesIndexed = existingIndex.files.size
				refreshWatcherIdleTimer(canonicalRoot, watcherState)
				batchStore?.set(syncKey, existingIndex)
				return existingIndex
			}

			// If targeted pass hit a directory or complex change, fall through to full delta walk
			watcherState.fullRescanNeeded = true
		}
	}

	if (watcherState) {
		watcherState.dirty = false
		watcherState.fullRescanNeeded = false
		watcherState.packageManifestChanged = false
		watcherState.dirtyPaths.clear()
	}

	const currentFiles = new Set<string>()
	const changedFiles: string[] = []
	const deletedFiles: string[] = []
	let cached = 0
	let reparsed = 0
	let deleted = 0

	let packageManifestChanged = false
	for (const mf of MANIFEST_FILES) {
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
		clearImportResolverCache(canonicalRoot)
	}
	const importResolver = getWorkspaceImportResolver(canonicalRoot)

	const walkResult = await introspectionCacheHooks.walkProjectWorkspace(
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
					{ deadlineMs: fileDeadlineMs, importResolver }
				)
			} catch {
				return
			}
			const redactedText = redactSourceSecrets(content)
			existingTextIndex.set(relPath, redactedText)
			existingIndex.files.set(relPath, {
				filePath: relPath,
				mtimeMs: stat.mtimeMs,
				size: stat.size,
				lineCount: countTextLines(redactedText),
				imports: extracted.imports,
				exports: extracted.exports,
				facts: extracted.facts
			})
			changedFiles.push(relPath)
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
				existingTextIndex.delete(key)
				deletedFiles.push(key)
				deleted++
			}
		}
	}

	if (reparsed > 0 || deleted > 0) {
		if (
			changedFiles.some(f => f === 'package.json' || f.endsWith('/package.json')) ||
			deletedFiles.some(f => f === 'package.json' || f.endsWith('/package.json'))
		) {
			clearImportResolverCache(canonicalRoot)
		}
		const patchRes = patchProjectGraph(
			existingIndex.graph,
			existingIndex.files,
			{ changedFiles, deletedFiles },
			activeEnrichers,
			canonicalRoot
		)
		existingIndex.graph = patchRes.graph
		existingIndex.testSummary = buildWorkspaceTestSummary(
			existingIndex.files,
			existingIndex.graph,
			canonicalRoot,
			existingIndex.packageVersions
		)
		existingIndex.i18nSummary = buildWorkspaceI18nSummary(existingIndex.files)
		existingIndex.databaseSummary = buildWorkspaceDatabaseSummary(existingIndex.files)
		existingIndex.packageSummary = buildWorkspacePackageSummary(existingIndex.files, existingIndex.graph)
		existingIndex.stats.mutationVersion = (existingIndex.stats.mutationVersion ?? 0) + 1
		if (existingIndex.gitCache) {
			existingIndex.gitCache.workingTree.clear()
		}
	}

	existingIndex.stats.warmMs = Date.now() - startTime
	existingIndex.stats.lastSyncedAt = Date.now()
	existingIndex.stats.syncCount++
	existingIndex.stats.lastSyncMode = 'mtime-delta'
	existingIndex.stats.cached = cached
	existingIndex.stats.reparsed = reparsed
	existingIndex.stats.deleted = deleted
	existingIndex.stats.filesIndexed = existingIndex.files.size
	existingIndex.stats.skipped = walkResult.skipped
	existingIndex.stats.truncated = walkResult.truncated
	existingIndex.stats.truncationReason = walkResult.truncationReason

	updateMemoryStats(existingIndex)
	batchStore?.set(syncKey, existingIndex)
	return existingIndex
}

/**
 * Returns true if the workspace index for `root` is already cached in memory
 * without triggering a filesystem walk or index sync.
 */
export function hasCachedWorkspaceIndex(root: string): boolean {
	try {
		const canonical = assertInspectableRoot(root)
		return workspaceIndexes.has(canonical)
	} catch {
		return false
	}
}

export function clearWorkspaceIndexCache(root?: string): void {
	invalidateWorkspaceIndexBatchScope(root)
	disposeWorkspaceWatchers(root)
	clearImportResolverCache(root)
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
