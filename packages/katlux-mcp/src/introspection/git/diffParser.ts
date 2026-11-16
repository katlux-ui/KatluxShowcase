/**
 * Pure parsers for `git diff --numstat -z`, `--name-status -z`, `--unified=0`, and `ls-files -z`.
 */

import { unquoteGitPath } from './runGit.js'
import type { IDiffFileEntry, IDiffHunk, TDiffFileStatus } from './types.js'

export interface INumstatEntry {
	path: string
	oldPath?: string
	added: number
	removed: number
	isBinary: boolean
}

export interface INameStatusEntry {
	status: TDiffFileStatus
	path: string
	oldPath?: string
}

/**
 * Parses `git diff --numstat -z -M --relative` output.
 * Handles both normal entries (`added\tremoved\tpath\0`) and rename/copy entries (`added\tremoved\t\0old\0new\0`).
 */
export function parseNumstatZ(stdout: string): INumstatEntry[] {
	if (!stdout) return []
	const tokens = stdout.split('\0')
	const entries: INumstatEntry[] = []

	let i = 0
	while (i < tokens.length) {
		const token = tokens[i]
		if (!token) {
			i++
			continue
		}

		const firstTab = token.indexOf('\t')
		const secondTab = firstTab !== -1 ? token.indexOf('\t', firstTab + 1) : -1
		if (firstTab === -1 || secondTab === -1) {
			i++
			continue
		}

		const addedRaw = token.slice(0, firstTab)
		const removedRaw = token.slice(firstTab + 1, secondTab)
		const pathPart = token.slice(secondTab + 1)
		const isBinary = addedRaw === '-' || removedRaw === '-'
		const added = isBinary ? 0 : Number.parseInt(addedRaw, 10) || 0
		const removed = isBinary ? 0 : Number.parseInt(removedRaw, 10) || 0

		if (pathPart === '') {
			// Rename or copy: next two tokens are oldPath and newPath
			const oldPath = unquoteGitPath(tokens[i + 1] || '')
			const newPath = unquoteGitPath(tokens[i + 2] || '')
			if (newPath) {
				entries.push({ path: newPath, oldPath: oldPath || undefined, added, removed, isBinary })
			}
			i += 3
		} else {
			entries.push({ path: unquoteGitPath(pathPart), added, removed, isBinary })
			i++
		}
	}

	return entries
}

/**
 * Parses `git diff --name-status -z -M --relative` output.
 */
export function parseNameStatusZ(stdout: string): Map<string, INameStatusEntry> {
	const map = new Map<string, INameStatusEntry>()
	if (!stdout) return map

	const tokens = stdout.split('\0')
	let i = 0
	while (i < tokens.length) {
		const code = tokens[i]
		if (!code) {
			i++
			continue
		}

		if (code.startsWith('R') || code.startsWith('C')) {
			const oldPath = unquoteGitPath(tokens[i + 1] || '')
			const newPath = unquoteGitPath(tokens[i + 2] || '')
			if (newPath) {
				map.set(newPath, {
					status: code.startsWith('R') ? 'renamed' : 'added',
					path: newPath,
					oldPath: oldPath || undefined
				})
			}
			i += 3
			continue
		}

		const path = unquoteGitPath(tokens[i + 1] || '')
		if (path) {
			let status: TDiffFileStatus = 'modified'
			if (code.startsWith('A')) status = 'added'
			else if (code.startsWith('D')) status = 'deleted'
			map.set(path, { status, path })
		}
		i += 2
	}

	return map
}

/**
 * Merges numstat and name-status results into unified file entries.
 */
export function mergeDiffFileEntries(
	numstats: INumstatEntry[],
	nameStatuses: Map<string, INameStatusEntry>
): IDiffFileEntry[] {
	const results: IDiffFileEntry[] = []
	const seen = new Set<string>()

	for (const ns of numstats) {
		const st = nameStatuses.get(ns.path)
		seen.add(ns.path)
		results.push({
			path: ns.path,
			oldPath: ns.oldPath || st?.oldPath,
			status: st?.status || (ns.oldPath ? 'renamed' : 'modified'),
			added: ns.added,
			removed: ns.removed,
			isBinary: ns.isBinary
		})
	}

	// Include any status-only entries (e.g. mode changes or empty files)
	for (const [path, st] of nameStatuses.entries()) {
		if (!seen.has(path)) {
			results.push({
				path,
				oldPath: st.oldPath,
				status: st.status,
				added: 0,
				removed: 0
			})
		}
	}

	return results
}

const HUNK_HEADER_REGEX = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/
const MAX_STORED_HUNK_LINES = 60

/**
 * Parses `git diff --unified=0 -M --relative --no-color` into per-file hunks.
 */
export function parseUnifiedDiffHunks(stdout: string): Map<string, IDiffHunk[]> {
	const hunksByFile = new Map<string, IDiffHunk[]>()
	if (!stdout) return hunksByFile

	const lines = stdout.split('\n')
	let currentOldPath: string | null = null
	let currentNewPath: string | null = null
	let currentHunk: IDiffHunk | null = null

	const getCurrentFileKey = (): string | null => {
		if (currentNewPath && currentNewPath !== '/dev/null') return currentNewPath
		if (currentOldPath && currentOldPath !== '/dev/null') return currentOldPath
		return null
	}

	const flushHunk = () => {
		if (!currentHunk) return
		const key = getCurrentFileKey()
		if (key) {
			let list = hunksByFile.get(key)
			if (!list) {
				list = []
				hunksByFile.set(key, list)
			}
			list.push(currentHunk)
		}
		currentHunk = null
	}

	for (const line of lines) {
		if (line.startsWith('diff --git ')) {
			flushHunk()
			currentOldPath = null
			currentNewPath = null
			// Fallback extraction from `diff --git a/... b/...`
			const m = line.match(/^diff --git ("?(?:a\/)?[^"]+"?) ("?(?:b\/)?[^"]+"?)$/)
			if (m) {
				const a = unquoteGitPath(m[1]).replace(/^a\//, '')
				const b = unquoteGitPath(m[2]).replace(/^b\//, '')
				currentOldPath = a
				currentNewPath = b
			}
			continue
		}

		if (line.startsWith('rename from ')) {
			currentOldPath = unquoteGitPath(line.slice('rename from '.length))
			continue
		}
		if (line.startsWith('rename to ')) {
			currentNewPath = unquoteGitPath(line.slice('rename to '.length))
			continue
		}
		if (line.startsWith('--- ')) {
			const raw = line.slice(4)
			const unquoted = unquoteGitPath(raw)
			currentOldPath = unquoted === '/dev/null' ? '/dev/null' : unquoted.replace(/^a\//, '')
			continue
		}
		if (line.startsWith('+++ ')) {
			const raw = line.slice(4)
			const unquoted = unquoteGitPath(raw)
			currentNewPath = unquoted === '/dev/null' ? '/dev/null' : unquoted.replace(/^b\//, '')
			continue
		}

		const hm = line.match(HUNK_HEADER_REGEX)
		if (hm) {
			flushHunk()
			currentHunk = {
				oldStart: Number.parseInt(hm[1], 10),
				oldCount: hm[2] !== undefined ? Number.parseInt(hm[2], 10) : 1,
				newStart: Number.parseInt(hm[3], 10),
				newCount: hm[4] !== undefined ? Number.parseInt(hm[4], 10) : 1,
				lines: [line]
			}
			continue
		}

		if (currentHunk && (line.startsWith('+') || line.startsWith('-') || line.startsWith('\\'))) {
			if (currentHunk.lines.length < MAX_STORED_HUNK_LINES) {
				currentHunk.lines.push(line)
			}
		}
	}

	flushHunk()
	return hunksByFile
}

/**
 * Parses NUL-separated file paths from `git ls-files --others --exclude-standard -z`.
 */
export function parseNullSeparatedPaths(stdout: string): string[] {
	if (!stdout) return []
	return stdout
		.split('\0')
		.map(p => unquoteGitPath(p))
		.filter(Boolean)
}

