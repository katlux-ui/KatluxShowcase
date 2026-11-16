/**
 * Lazy, memoized semantic git diff & change-impact indexing (Phases 1 & 2).
 *
 * Never invoked during `schedulePrewarm` or `getOrSyncWorkspaceIndex`.
 * All git caches live inside `index.gitCache` (RAM-only) and follow explicit invalidation rules.
 */

import { statSync } from 'node:fs'
import { resolve } from 'node:path'
import { safeReadFile } from '../../utils/pathConfinement.js'
import { extractBasicFileFacts, isInspectableSourceFile } from '../scanner.js'
import type { IFileRecord, IWorkspaceIndex } from '../types.js'
import {
	mergeDiffFileEntries,
	parseNameStatusZ,
	parseNullSeparatedPaths,
	parseNumstatZ,
	parseUnifiedDiffHunks
} from './diffParser.js'
import {
	EMPTY_TREE_SHA,
	MAX_GIT_BLOB_BYTES,
	classifyGitReturnedPath,
	getGitRepoMetadata,
	readGitBlob,
	resolveCommitSha,
	runGit,
	validateGitRefOrRange
} from './runGit.js'
import {
	diffFileFacts,
	isExternalCallerId,
	type IExtractedFileFacts
} from './symbolDiff.js'
import type {
	IDiffCommitSummary,
	IDiffFileEntry,
	IDiffFileResult,
	IDiffHunk,
	IDiffImpactEntry,
	IDiffSymbolChange,
	ISemanticDiffResult,
	IWorkspaceGitCache
} from './types.js'

export const MAX_DIFF_FILES = 200
export const MAX_COMMIT_DIFF_CACHE = 50
export const MAX_LOG_COMMITS = 50

const TASK_REF_REGEX = /\b((?:TASK|BUG|DEBT)-\d+(?:-\d+)?)\b/gi

export function extractTaskLinksFromSubject(subject: string): string[] {
	const found = new Set<string>()
	let m: RegExpExecArray | null
	const re = new RegExp(TASK_REF_REGEX.source, 'gi')
	while ((m = re.exec(subject)) !== null) {
		found.add(`todo#${m[1].toUpperCase()}`)
	}
	return Array.from(found)
}

export function getOrCreateGitCache(index: IWorkspaceIndex): IWorkspaceGitCache {
	if (!index.gitCache) {
		index.gitCache = {
			workingTree: new Map(),
			commitDiffs: new Map()
		}
	}
	return index.gitCache
}

function lruGet(cache: Map<string, ISemanticDiffResult>, key: string): ISemanticDiffResult | undefined {
	const hit = cache.get(key)
	if (!hit) return undefined
	cache.delete(key)
	cache.set(key, hit)
	return hit
}

function lruSet(cache: Map<string, ISemanticDiffResult>, key: string, value: ISemanticDiffResult): void {
	if (cache.has(key)) {
		cache.delete(key)
	} else if (cache.size >= MAX_COMMIT_DIFF_CACHE) {
		const oldestKey = cache.keys().next().value
		if (oldestKey !== undefined) {
			cache.delete(oldestKey)
		}
	}
	cache.set(key, value)
}

function safeStat(filePath: string | null): { mtimeMs: number; size: number } {
	if (!filePath) return { mtimeMs: 0, size: 0 }
	try {
		const st = statSync(filePath)
		return { mtimeMs: st.mtimeMs, size: st.size }
	} catch {
		return { mtimeMs: 0, size: 0 }
	}
}

function unavailableResult(
	ref: string,
	reason: ISemanticDiffResult['reason'],
	message?: string
): ISemanticDiffResult {
	return {
		ref,
		available: false,
		reason,
		unavailableMessage: message || 'git unavailable',
		files: [],
		impact: [],
		linkedTasks: [],
		skipped: { denylisted: 0, binary: 0, oversized: 0 },
		truncated: false
	}
}

function formatCallerReference(index: IWorkspaceIndex, callerId: string, targetSymbolName: string): string {
	const [callerFile] = callerId.split('#')
	const rec = index.files.get(callerFile)
	if (rec?.facts.componentUsages) {
		const usage = rec.facts.componentUsages.find(
			u => u.dataProviderBinding === targetSymbolName
		)
		if (usage) {
			return `${callerFile} L${usage.lineStart} <${usage.name} :data-provider>`
		}
	}
	return callerFile
}

function formatDependencyReference(index: IWorkspaceIndex, depId: string): string {
	const routeMarkerIdx = depId.indexOf('#route:')
	if (routeMarkerIdx !== -1) {
		const file = depId.slice(0, routeMarkerIdx)
		const rest = depId.slice(routeMarkerIdx + '#route:'.length)
		const colonIdx = rest.indexOf(':')
		const method = colonIdx !== -1 ? rest.slice(0, colonIdx) : 'ALL'
		const routePath = colonIdx !== -1 ? rest.slice(colonIdx + 1) : rest
		return `${file} (${method} ${routePath})`
	}

	if (depId.startsWith('type#')) {
		const typeName = depId.slice('type#'.length)
		for (const [file, rec] of index.files.entries()) {
			if (rec.facts.types?.some(t => t.name === typeName)) {
				return `${file}#${typeName}`
			}
		}
	}

	return depId
}

function isSymbolPresentInCurrentIndex(
	index: IWorkspaceIndex,
	filePath: string,
	sym: IDiffSymbolChange
): boolean {
	if (sym.change === 'removed' || sym.change === 'removed-export') {
		return false
	}
	const rec = index.files.get(filePath)
	if (!rec) return false

	if (sym.kind === 'provider') {
		const baseName = sym.name.split(' = ')[0]
		return Boolean(rec.facts.providers?.some(p => p.name === baseName))
	}
	if (sym.kind === 'route') {
		return Boolean(rec.facts.routes?.some(r => `${r.method || 'ALL'} ${r.path}` === sym.name))
	}
	if (sym.kind === 'schema') {
		return Boolean(rec.facts.database?.schemas?.some(s => s.name === sym.name))
	}
	if (sym.kind === 'component') {
		const compName = sym.name.replace(/^<|>$/g, '')
		return Boolean(rec.facts.componentUsages?.some(u => u.name === compName))
	}
	if (sym.kind === 'export') {
		return rec.exports.includes(sym.name)
	}
	return Boolean(rec.facts.types?.some(t => t.name === sym.name) || rec.exports.includes(sym.name))
}

function buildImpactEntries(
	index: IWorkspaceIndex,
	files: IDiffFileResult[],
	isHistorical: boolean
): IDiffImpactEntry[] {
	const impacts: IDiffImpactEntry[] = []
	const seenIds = new Set<string>()

	for (const file of files) {
		if (file.symbols.length > 0) {
			for (const sym of file.symbols) {
				if (seenIds.has(sym.id)) continue
				seenIds.add(sym.id)

				const node = index.graph.getNode(sym.id)
				const fileNode = sym.kind === 'component' ? index.graph.getNode(file.path) : undefined
				const usedBySet = new Set<string>()
				const usesSet = new Set<string>()

				const baseSymbolName = sym.kind === 'provider' ? sym.name.split(' = ')[0] : sym.name

				if (node) {
					for (const rawCaller of node.usedBy) {
						if (!isExternalCallerId(rawCaller, file.path)) continue
						usedBySet.add(formatCallerReference(index, rawCaller, baseSymbolName))
					}
					for (const rawDep of node.uses) {
						if (rawDep.startsWith('todo#')) continue
						usesSet.add(formatDependencyReference(index, rawDep))
					}
				}

				if (fileNode) {
					for (const rawCaller of fileNode.usedBy) {
						if (!isExternalCallerId(rawCaller, file.path)) continue
						const [callerFile] = rawCaller.split('#')
						if (callerFile) usedBySet.add(callerFile)
					}
				}

				const sinceRemoved = isHistorical ? !isSymbolPresentInCurrentIndex(index, file.path, sym) : false

				if (usedBySet.size > 0 || usesSet.size > 0 || sinceRemoved) {
					impacts.push({
						id: sym.id,
						usedBy: Array.from(usedBySet).sort(),
						uses: Array.from(usesSet).sort(),
						...(sinceRemoved ? { sinceRemoved: true } : {})
					})
				}
			}
		} else {
			// File-level fallback when no symbol-level changes were extracted
			const fileNode = index.graph.getNode(file.path)
			if (fileNode && !seenIds.has(file.path)) {
				const usedBy = new Set<string>()
				for (const rawCaller of fileNode.usedBy) {
					if (!isExternalCallerId(rawCaller, file.path)) continue
					const [callerFile] = rawCaller.split('#')
					if (callerFile) usedBy.add(callerFile)
				}
				if (usedBy.size > 0) {
					seenIds.add(file.path)
					impacts.push({
						id: file.path,
						usedBy: Array.from(usedBy).sort(),
						uses: []
					})
				}
			}
		}
	}

	return impacts
}

function recordToExtracted(rec: IFileRecord | undefined): IExtractedFileFacts | null {
	if (!rec) return null
	return {
		imports: rec.imports,
		exports: rec.exports,
		facts: rec.facts
	}
}

function extractFactsFromContent(
	root: string,
	relPath: string,
	content: string | null,
	packageCache?: Map<string, string>
): IExtractedFileFacts | null {
	if (content === null) return null
	const check = isInspectableSourceFile(relPath)
	if (!check.inspectable) return null
	return extractBasicFileFacts(relPath, content, check.kind || 'other', root, packageCache)
}

interface IProcessEntriesOptions {
	index: IWorkspaceIndex
	entries: IDiffFileEntry[]
	hunksByFile: Map<string, IDiffHunk[]>
	baseRef: string | null
	headRef: string | 'WORKING' | 'STAGED'
	prefix: string
}

function processDiffEntries(opts: IProcessEntriesOptions): {
	files: IDiffFileResult[]
	skipped: { denylisted: number; binary: number; oversized: number }
	truncated: boolean
} {
	const { index, entries, hunksByFile, baseRef, headRef, prefix } = opts
	const files: IDiffFileResult[] = []
	const skipped = { denylisted: 0, binary: 0, oversized: 0 }
	let truncated = false

	for (const entry of entries) {
		const pathCheck = classifyGitReturnedPath(index.root, entry.path)
		const oldPathCheck = entry.oldPath ? classifyGitReturnedPath(index.root, entry.oldPath) : null

		if (pathCheck.denylisted || oldPathCheck?.denylisted) {
			skipped.denylisted++
			continue
		}
		if (!pathCheck.safe) {
			continue
		}
		if (oldPathCheck && !oldPathCheck.safe) {
			continue
		}

		if (entry.isBinary) {
			skipped.binary++
			continue
		}

		if (files.length >= MAX_DIFF_FILES) {
			truncated = true
			break
		}

		const relPath = pathCheck.relPath
		const oldRelPath = oldPathCheck?.relPath
		const hunks = hunksByFile.get(relPath) || (oldRelPath ? hunksByFile.get(oldRelPath) : undefined) || []

		// Old-side facts
		let oldExtracted: IExtractedFileFacts | null = null
		if (entry.status !== 'added' && entry.status !== 'untracked' && baseRef && baseRef !== EMPTY_TREE_SHA) {
			const oldRead = readGitBlob(index.root, baseRef, oldRelPath || relPath, prefix, false)
			if (oldRead.oversized) {
				skipped.oversized++
				continue
			}
			if (oldRead.binary) {
				skipped.binary++
				continue
			}
			oldExtracted = extractFactsFromContent(
				index.root,
				oldRelPath || relPath,
				oldRead.content,
				index.packageVersions
			)
		}

		// New-side facts
		let newExtracted: IExtractedFileFacts | null = null
		if (entry.status !== 'deleted') {
			if (headRef === 'WORKING') {
				const cachedRec = index.files.get(relPath)
				if (cachedRec) {
					newExtracted = recordToExtracted(cachedRec)
				} else {
					const check = isInspectableSourceFile(relPath)
					if (check.inspectable) {
						try {
							const raw = safeReadFile(index.root, relPath)
							if (raw === null) {
								// Oversized or binary on disk
								const st = safeStat(resolve(index.root, relPath))
								if (st.size > MAX_GIT_BLOB_BYTES) skipped.oversized++
								else skipped.binary++
								continue
							}
							newExtracted = extractFactsFromContent(index.root, relPath, raw, index.packageVersions)
						} catch {
							// Ignore unsafe/denylisted
							continue
						}
					}
				}
			} else if (headRef === 'STAGED') {
				const stagedRead = readGitBlob(index.root, '', relPath, prefix, true)
				if (stagedRead.oversized) {
					skipped.oversized++
					continue
				}
				if (stagedRead.binary) {
					skipped.binary++
					continue
				}
				newExtracted = extractFactsFromContent(index.root, relPath, stagedRead.content, index.packageVersions)
			} else {
				const newRead = readGitBlob(index.root, headRef, relPath, prefix, false)
				if (newRead.oversized) {
					skipped.oversized++
					continue
				}
				if (newRead.binary) {
					skipped.binary++
					continue
				}
				newExtracted = extractFactsFromContent(index.root, relPath, newRead.content, index.packageVersions)
			}
		}

		// For untracked files, estimate added lines count from content if numstat was 0
		let added = entry.added
		if (entry.status === 'untracked' && added === 0) {
			try {
				const raw = safeReadFile(index.root, relPath)
				if (raw === null) {
					const st = safeStat(resolve(index.root, relPath))
					if (st.size > MAX_GIT_BLOB_BYTES) skipped.oversized++
					else skipped.binary++
					continue
				}
				added = raw ? raw.split('\n').length : 0
			} catch {
				continue
			}
		}

		const symbols = diffFileFacts({
			relPath,
			oldPath: oldRelPath,
			status: entry.status,
			hunks,
			oldExtracted,
			newExtracted,
			graph: index.graph
		})

		files.push({
			path: relPath,
			...(oldRelPath ? { oldPath: oldRelPath } : {}),
			status: entry.status,
			added,
			removed: entry.removed,
			symbols
		})
	}

	return { files, skipped, truncated }
}

/**
 * Computes (or returns cached) working-tree or staged semantic diff.
 */
export function computeWorkingTreeDiff(
	index: IWorkspaceIndex,
	mode: 'working' | 'staged'
): ISemanticDiffResult {
	const refLabel = mode === 'staged' ? 'staged' : 'working tree'
	const meta = getGitRepoMetadata(index.root)
	if (!meta.isRepo) {
		return unavailableResult(refLabel, meta.reason, meta.errorMessage)
	}

	const gitCache = getOrCreateGitCache(index)
	const idxStat = safeStat(meta.gitIndexPath)
	const mutationVersion = index.stats.mutationVersion ?? 0
	const cached = gitCache.workingTree.get(mode)

	if (
		cached &&
		cached.headSha === meta.headSha &&
		cached.indexMtimeMs === idxStat.mtimeMs &&
		cached.indexSize === idxStat.size &&
		cached.mutationVersion === mutationVersion
	) {
		return cached.result
	}

	const baseRef = meta.headSha || EMPTY_TREE_SHA
	const diffCmdPrefix = mode === 'staged' ? ['diff', '--cached'] : ['diff']

	const numstatRes = runGit(index.root, [
		...diffCmdPrefix,
		'--numstat',
		'-z',
		'-M',
		'--relative',
		'--end-of-options',
		baseRef,
		'--'
	])
	if (!numstatRes.ok) {
		return unavailableResult(refLabel, numstatRes.reason, numstatRes.errorMessage)
	}

	const statusRes = runGit(index.root, [
		...diffCmdPrefix,
		'--name-status',
		'-z',
		'-M',
		'--relative',
		'--end-of-options',
		baseRef,
		'--'
	])
	const patchRes = runGit(index.root, [
		...diffCmdPrefix,
		'--unified=0',
		'-M',
		'--relative',
		'--no-color',
		'--end-of-options',
		baseRef,
		'--'
	])

	const entries = mergeDiffFileEntries(
		parseNumstatZ(numstatRes.stdout),
		statusRes.ok ? parseNameStatusZ(statusRes.stdout) : new Map()
	)

	if (mode === 'working') {
		const untrackedRes = runGit(index.root, ['ls-files', '--others', '--exclude-standard', '-z'])
		if (untrackedRes.ok) {
			const seen = new Set(entries.map(e => e.path))
			for (const rel of parseNullSeparatedPaths(untrackedRes.stdout)) {
				if (!seen.has(rel)) {
					entries.push({ path: rel, status: 'untracked', added: 0, removed: 0 })
				}
			}
		}
	}

	const hunksByFile = patchRes.ok ? parseUnifiedDiffHunks(patchRes.stdout) : new Map()
	const processed = processDiffEntries({
		index,
		entries,
		hunksByFile,
		baseRef: meta.headSha,
		headRef: mode === 'staged' ? 'STAGED' : 'WORKING',
		prefix: meta.prefix
	})

	const impact = buildImpactEntries(index, processed.files, false)
	const result: ISemanticDiffResult = {
		ref: refLabel,
		available: true,
		files: processed.files,
		impact,
		linkedTasks: [],
		skipped: processed.skipped,
		truncated: processed.truncated
	}

	gitCache.workingTree.set(mode, {
		headSha: meta.headSha,
		indexMtimeMs: idxStat.mtimeMs,
		indexSize: idxStat.size,
		lastSyncedAt: index.stats.lastSyncedAt,
		mutationVersion,
		result
	})

	return result
}

function computeSingleCommitDiff(
	index: IWorkspaceIndex,
	sha: string,
	prefix: string
): ISemanticDiffResult {
	const gitCache = getOrCreateGitCache(index)
	const cached = lruGet(gitCache.commitDiffs, sha)
	if (cached) {
		return cached
	}

	const showMetaRes = runGit(index.root, ['show', '-s', '--format=%P%x09%s', '--end-of-options', sha])
	if (!showMetaRes.ok) {
		return unavailableResult(sha.slice(0, 7), showMetaRes.reason, showMetaRes.errorMessage)
	}

	const metaLine = showMetaRes.stdout.trim()
	const tabIdx = metaLine.indexOf('\t')
	const parentsRaw = tabIdx !== -1 ? metaLine.slice(0, tabIdx).trim() : ''
	const subject = tabIdx !== -1 ? metaLine.slice(tabIdx + 1).trim() : ''
	const firstParent = parentsRaw.split(/\s+/).filter(Boolean)[0] || EMPTY_TREE_SHA

	const numstatRes = runGit(index.root, [
		'diff-tree',
		'--no-commit-id',
		'-r',
		'--numstat',
		'-z',
		'-M',
		'--relative',
		'--end-of-options',
		firstParent,
		sha,
		'--'
	])
	if (!numstatRes.ok) {
		return unavailableResult(sha.slice(0, 7), numstatRes.reason, numstatRes.errorMessage)
	}

	const statusRes = runGit(index.root, [
		'diff-tree',
		'--no-commit-id',
		'-r',
		'--name-status',
		'-z',
		'-M',
		'--relative',
		'--end-of-options',
		firstParent,
		sha,
		'--'
	])
	const patchRes = runGit(index.root, [
		'diff-tree',
		'--no-commit-id',
		'-r',
		'--unified=0',
		'-M',
		'--relative',
		'--no-color',
		'--end-of-options',
		firstParent,
		sha,
		'--'
	])

	const entries = mergeDiffFileEntries(
		parseNumstatZ(numstatRes.stdout),
		statusRes.ok ? parseNameStatusZ(statusRes.stdout) : new Map()
	)
	const hunksByFile = patchRes.ok ? parseUnifiedDiffHunks(patchRes.stdout) : new Map()

	const processed = processDiffEntries({
		index,
		entries,
		hunksByFile,
		baseRef: firstParent,
		headRef: sha,
		prefix
	})

	const linkedTasks = extractTaskLinksFromSubject(subject)
	const impact = buildImpactEntries(index, processed.files, true)

	const result: ISemanticDiffResult = {
		ref: `${sha.slice(0, 7)}${subject ? ` (${subject})` : ''}`,
		available: true,
		files: processed.files,
		impact,
		linkedTasks,
		commits: [
			{
				sha,
				shortSha: sha.slice(0, 7),
				subject,
				linkedTasks,
				filesCount: processed.files.length
			}
		],
		skipped: processed.skipped,
		truncated: processed.truncated
	}

	lruSet(gitCache.commitDiffs, sha, result)
	return result
}

function computeRangeDiff(
	index: IWorkspaceIndex,
	baseRef: string,
	headRef: string,
	separator: '..' | '...',
	prefix: string
): ISemanticDiffResult {
	const baseRes = resolveCommitSha(index.root, baseRef)
	if (!baseRes.ok || !baseRes.sha) {
		return unavailableResult(`${baseRef}${separator}${headRef}`, baseRes.reason, baseRes.errorMessage)
	}
	const headRes = resolveCommitSha(index.root, headRef)
	if (!headRes.ok || !headRes.sha) {
		return unavailableResult(`${baseRef}${separator}${headRef}`, headRes.reason, headRes.errorMessage)
	}

	const cacheKey = `${baseRes.sha}${separator}${headRes.sha}`
	const gitCache = getOrCreateGitCache(index)
	const cached = lruGet(gitCache.commitDiffs, cacheKey)
	if (cached) {
		return cached
	}

	const logRes = runGit(index.root, [
		'log',
		'-n',
		String(MAX_LOG_COMMITS),
		'--format=%H%x09%s',
		'--end-of-options',
		`${baseRes.sha}${separator}${headRes.sha}`,
		'--'
	])
	const linkedTaskSet = new Set<string>()
	const commits: IDiffCommitSummary[] = []
	if (logRes.ok && logRes.stdout.trim()) {
		for (const line of logRes.stdout.trim().split('\n')) {
			const tab = line.indexOf('\t')
			const cSha = (tab !== -1 ? line.slice(0, tab) : line).trim()
			const cSubj = tab !== -1 ? line.slice(tab + 1).trim() : ''
			const cTasks = extractTaskLinksFromSubject(cSubj)
			for (const t of cTasks) linkedTaskSet.add(t)
			if (cSha) {
				commits.push({
					sha: cSha,
					shortSha: cSha.slice(0, 7),
					subject: cSubj,
					linkedTasks: cTasks,
					filesCount: 0
				})
			}
		}
	}

	const diffSpec = `${baseRes.sha}${separator}${headRes.sha}`
	const numstatRes = runGit(index.root, [
		'diff',
		'--numstat',
		'-z',
		'-M',
		'--relative',
		'--end-of-options',
		diffSpec,
		'--'
	])
	if (!numstatRes.ok) {
		return unavailableResult(`${baseRef}${separator}${headRef}`, numstatRes.reason, numstatRes.errorMessage)
	}

	const statusRes = runGit(index.root, [
		'diff',
		'--name-status',
		'-z',
		'-M',
		'--relative',
		'--end-of-options',
		diffSpec,
		'--'
	])
	const patchRes = runGit(index.root, [
		'diff',
		'--unified=0',
		'-M',
		'--relative',
		'--no-color',
		'--end-of-options',
		diffSpec,
		'--'
	])

	const entries = mergeDiffFileEntries(
		parseNumstatZ(numstatRes.stdout),
		statusRes.ok ? parseNameStatusZ(statusRes.stdout) : new Map()
	)
	const hunksByFile = patchRes.ok ? parseUnifiedDiffHunks(patchRes.stdout) : new Map()

	const processed = processDiffEntries({
		index,
		entries,
		hunksByFile,
		baseRef: baseRes.sha,
		headRef: headRes.sha,
		prefix
	})

	const impact = buildImpactEntries(index, processed.files, true)
	const result: ISemanticDiffResult = {
		ref: `${baseRef}${separator}${headRef}`,
		available: true,
		files: processed.files,
		impact,
		linkedTasks: Array.from(linkedTaskSet).sort(),
		commits: commits.length > 0 ? commits : undefined,
		skipped: processed.skipped,
		truncated: processed.truncated
	}

	lruSet(gitCache.commitDiffs, cacheKey, result)
	return result
}

function computeLogDiff(index: IWorkspaceIndex, count: number, prefix: string): ISemanticDiffResult {
	const clamped = Math.min(Math.max(count, 1), MAX_LOG_COMMITS)
	const wasClamped = count > MAX_LOG_COMMITS

	const logRes = runGit(index.root, [
		'log',
		'-n',
		String(clamped),
		'--format=%H%x09%s',
		'--end-of-options',
		'HEAD',
		'--'
	])
	if (!logRes.ok) {
		return unavailableResult(`log:${clamped}`, logRes.reason, logRes.errorMessage)
	}

	const commitLines = logRes.stdout.trim().split('\n').filter(Boolean)
	if (commitLines.length === 0) {
		return unavailableResult(`log:${clamped}`, 'ref-not-found', 'no commits found in repository')
	}

	const fileMap = new Map<string, IDiffFileResult>()
	const linkedTasks = new Set<string>()
	const commits: IDiffCommitSummary[] = []
	const skipped = { denylisted: 0, binary: 0, oversized: 0 }
	let truncated = wasClamped

	for (const line of commitLines) {
		const tab = line.indexOf('\t')
		const sha = (tab !== -1 ? line.slice(0, tab) : line).trim()
		const subject = tab !== -1 ? line.slice(tab + 1).trim() : ''
		if (!/^[0-9a-f]{40}$/i.test(sha)) continue

		const commitDiff = computeSingleCommitDiff(index, sha, prefix)
		if (!commitDiff.available) continue

		for (const t of commitDiff.linkedTasks) linkedTasks.add(t)
		commits.push({
			sha,
			shortSha: sha.slice(0, 7),
			subject,
			linkedTasks: commitDiff.linkedTasks,
			filesCount: commitDiff.files.length
		})

		skipped.denylisted += commitDiff.skipped.denylisted
		skipped.binary += commitDiff.skipped.binary
		skipped.oversized += commitDiff.skipped.oversized
		if (commitDiff.truncated) truncated = true

		for (const f of commitDiff.files) {
			const existing = fileMap.get(f.path)
			if (!existing) {
				if (fileMap.size >= MAX_DIFF_FILES) {
					truncated = true
					continue
				}
				fileMap.set(f.path, {
					...f,
					symbols: [...f.symbols]
				})
			} else {
				existing.added += f.added
				existing.removed += f.removed
				const existingSymKeys = new Set(existing.symbols.map(s => `${s.id}:${s.change}`))
				for (const s of f.symbols) {
					const k = `${s.id}:${s.change}`
					if (!existingSymKeys.has(k)) {
						existingSymKeys.add(k)
						existing.symbols.push(s)
					}
				}
			}
		}
	}

	const files = Array.from(fileMap.values())
	const impact = buildImpactEntries(index, files, true)

	return {
		ref: `log:${clamped}`,
		available: true,
		files,
		impact,
		linkedTasks: Array.from(linkedTasks).sort(),
		commits,
		skipped,
		truncated
	}
}

/**
 * Computes semantic diff for a validated git ref, range, or `log:<n>`.
 */
export function computeRefOrRangeDiff(index: IWorkspaceIndex, target: string): ISemanticDiffResult {
	const logMatch = target.match(/^log:(\d+)$/i)
	if (logMatch) {
		const count = Number.parseInt(logMatch[1], 10)
		const meta = getGitRepoMetadata(index.root)
		if (!meta.isRepo) {
			return unavailableResult(target, meta.reason, meta.errorMessage)
		}
		return computeLogDiff(index, count, meta.prefix)
	}

	// Fast-path: 40-char immutable commit SHA already in LRU cache (0 git spawns)
	if (/^[0-9a-f]{40}$/i.test(target) && index.gitCache?.commitDiffs) {
		const hit = lruGet(index.gitCache.commitDiffs, target)
		if (hit) {
			return hit
		}
	}

	const parsed = validateGitRefOrRange(target)
	if (!parsed.valid) {
		return unavailableResult(target, 'invalid-ref', `Invalid git ref or range "${target}"`)
	}

	const meta = getGitRepoMetadata(index.root)
	if (!meta.isRepo) {
		return unavailableResult(target, meta.reason, meta.errorMessage)
	}

	if (parsed.isRange && parsed.separator) {
		return computeRangeDiff(index, parsed.parts[0], parsed.parts[1], parsed.separator, meta.prefix)
	}

	const resolved = resolveCommitSha(index.root, parsed.parts[0])
	if (!resolved.ok || !resolved.sha) {
		return unavailableResult(target, resolved.reason, resolved.errorMessage)
	}

	return computeSingleCommitDiff(index, resolved.sha, meta.prefix)
}

/**
 * Filters a working-tree diff result to a symbol/file target and its 1-hop graph neighbours.
 */
export function filterDiffBySymbolOrFile(
	result: ISemanticDiffResult,
	index: IWorkspaceIndex,
	target: string
): ISemanticDiffResult {
	if (!result.available) return result
	const targetLower = target.trim().toLowerCase()
	const allowedFiles = new Set<string>()
	const directMatches = new Set<string>()

	// 1. Direct matches in index files & graph nodes
	for (const [relPath, rec] of index.files.entries()) {
		if (relPath.toLowerCase().includes(targetLower)) {
			allowedFiles.add(relPath)
			directMatches.add(relPath)
		}
		const hasMatchingSymbol =
			rec.exports.some(e => e.toLowerCase().includes(targetLower)) ||
			rec.facts.types?.some(t => t.name.toLowerCase().includes(targetLower)) ||
			rec.facts.providers?.some(p => p.name.toLowerCase().includes(targetLower)) ||
			rec.facts.componentUsages?.some(u => u.name.toLowerCase().includes(targetLower)) ||
			rec.facts.routes?.some(r => r.path.toLowerCase().includes(targetLower))
		if (hasMatchingSymbol) {
			allowedFiles.add(relPath)
			directMatches.add(relPath)
		}
	}

	// 2. Also match changed symbols/files directly in the diff (e.g. deleted or untracked symbols)
	for (const f of result.files) {
		if (f.path.toLowerCase().includes(targetLower) || f.oldPath?.toLowerCase().includes(targetLower)) {
			allowedFiles.add(f.path)
			directMatches.add(f.path)
		}
		if (f.symbols.some(s => s.name.toLowerCase().includes(targetLower) || s.id.toLowerCase().includes(targetLower))) {
			allowedFiles.add(f.path)
			directMatches.add(f.path)
		}
	}

	// 3. Expand 1-hop graph neighbours for matched files & symbols
	for (const file of Array.from(directMatches)) {
		const nodes = index.graph.findNodesByFile(file)
		for (const node of nodes) {
			for (const dep of node.uses) {
				const [depFile] = dep.split('#')
				if (depFile && index.files.has(depFile)) allowedFiles.add(depFile)
			}
			for (const caller of node.usedBy) {
				const [callerFile] = caller.split('#')
				if (callerFile && index.files.has(callerFile)) allowedFiles.add(callerFile)
			}
		}
	}

	const filteredFiles = result.files.filter(f => allowedFiles.has(f.path) || (f.oldPath ? allowedFiles.has(f.oldPath) : false))
	const filteredSymbolIds = new Set<string>()
	const filteredFilePaths = new Set<string>()
	for (const f of filteredFiles) {
		filteredFilePaths.add(f.path)
		for (const s of f.symbols) filteredSymbolIds.add(s.id)
	}

	const filteredImpact = result.impact.filter(
		imp => filteredSymbolIds.has(imp.id) || filteredFilePaths.has(imp.id)
	)

	return {
		...result,
		ref: `${result.ref} (filter: "${target}")`,
		files: filteredFiles,
		impact: filteredImpact
	}
}
