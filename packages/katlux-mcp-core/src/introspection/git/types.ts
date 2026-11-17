/**
 * Types for hardened git execution, semantic diffing, and RAM-only git caches.
 */

export type TGitUnavailableReason =
	| 'not-a-repo'
	| 'git-missing'
	| 'timeout'
	| 'invalid-ref'
	| 'ref-not-found'
	| 'error'

export interface IRunGitOptions {
	timeoutMs?: number
	maxBuffer?: number
	env?: Record<string, string | undefined>
}

export interface IGitRunResult {
	ok: boolean
	stdout: string
	stderr?: string
	reason?: TGitUnavailableReason
	errorMessage?: string
}

export interface IDiffHunk {
	oldStart: number
	oldCount: number
	newStart: number
	newCount: number
	lines: string[]
}

export type TDiffFileStatus = 'added' | 'modified' | 'deleted' | 'renamed' | 'untracked'

export interface IDiffFileEntry {
	path: string
	oldPath?: string
	status: TDiffFileStatus
	added: number
	removed: number
	isBinary?: boolean
}

export type TDiffChangeKind =
	| 'added'
	| 'added-export'
	| 'removed'
	| 'removed-export'
	| 'renamed'
	| 'body'
	| 'signature'
	| 'members'
	| 'options'
	| 'apiUrl'
	| 'props'
	| 'slots'
	| 'events'
	| 'binding'
	| 'columns'
	| 'route'

export interface IDiffSymbolChange {
	id: string
	name: string
	kind: string
	change: TDiffChangeKind
	lineStart?: number
	lineEnd?: number
	added?: number
	removed?: number
	signatureBefore?: string
	signatureAfter?: string
	detail?: string
	stillImportedBy?: string[]
	hunkSnippet?: string
	codeLang?: 'vue' | 'ts'
}

export interface IDiffFileResult {
	path: string
	oldPath?: string
	status: TDiffFileStatus
	added: number
	removed: number
	symbols: IDiffSymbolChange[]
}

export interface IDiffImpactEntry {
	id: string
	usedBy: string[]
	uses: string[]
	sinceRemoved?: boolean
}

export interface IDiffCommitSummary {
	sha: string
	shortSha: string
	subject: string
	linkedTasks: string[]
	filesCount: number
}

export interface ISemanticDiffResult {
	ref: string
	available: boolean
	reason?: TGitUnavailableReason
	unavailableMessage?: string
	files: IDiffFileResult[]
	impact: IDiffImpactEntry[]
	linkedTasks: string[]
	commits?: IDiffCommitSummary[]
	skipped: {
		denylisted: number
		binary: number
		oversized: number
	}
	truncated: boolean
}

export interface IWorkingTreeDiffCacheEntry {
	headSha: string | null
	indexMtimeMs: number
	indexSize: number
	lastSyncedAt: number
	mutationVersion: number
	result: ISemanticDiffResult
}

export interface IWorkspaceGitCache {
	workingTree: Map<'working' | 'staged', IWorkingTreeDiffCacheEntry>
	commitDiffs: Map<string, ISemanticDiffResult>
}

