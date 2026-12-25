/**
 * Hardened read-only git command runner and ref/path security guards.
 */

import { execFileSync, type ExecFileSyncOptionsWithStringEncoding } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { getPinnedServerRoot, isDenylistedPath, isDescendantOf } from '../../utils/pathConfinement.js'
import type { IGitRunResult, IRunGitOptions, TGitUnavailableReason } from '@katlux/mcp-core/types'

export const EMPTY_TREE_SHA = '4b825dc642cb6eb9a060e54bf8d69288fbee4904'

export const DEFAULT_GIT_TIMEOUT_MS = 10000
export const DEFAULT_GIT_MAX_BUFFER = 4 * 1024 * 1024
export const MAX_GIT_BLOB_BYTES = 512 * 1024

export const GIT_SAFE_PREFIX_ARGS = [
	'-c',
	'core.fsmonitor=false',
	'-c',
	'core.hooksPath=/dev/null',
	'-c',
	'diff.external=',
	'--no-pager'
] as const

const DIFF_LIKE_SUBCOMMANDS = new Set(['diff', 'log', 'show', 'diff-tree'])

export const gitExecHooks = {
	execFileSync: (file: string, args: string[], options: ExecFileSyncOptionsWithStringEncoding): string =>
		execFileSync(file, args, options)
}

export function validateGitRef(ref: string): boolean {
	if (!ref || typeof ref !== 'string' || ref.length > 256) return false
	if (ref.startsWith('-') || ref.startsWith('.') || ref.startsWith('/')) return false
	if (ref.endsWith('.') || ref.endsWith('/') || ref.endsWith('.lock')) return false
	if (ref.includes('..') || ref.includes('//') || ref.includes('@{') || ref.includes('\\')) return false
	// eslint-disable-next-line no-control-regex -- Reject ASCII control characters in git ref validation
	if (/[\s\x00-\x1f\x7f;|&$`<>()[\]{}*?!'":]/.test(ref)) return false
	return /^[A-Za-z0-9][A-Za-z0-9_./~^-]*$/.test(ref)
}

export function validateGitRefOrRange(input: string): {
	valid: boolean
	isRange: boolean
	parts: string[]
	separator?: '..' | '...'
} {
	if (!input || typeof input !== 'string' || input.length > 512) {
		return { valid: false, isRange: false, parts: [] }
	}
	if (input.startsWith('-') || input.includes('../') || input.includes('..\\')) {
		return { valid: false, isRange: false, parts: [] }
	}

	let separator: '..' | '...' | undefined
	if (input.includes('...')) {
		separator = '...'
	} else if (input.includes('..')) {
		separator = '..'
	}

	if (!separator) {
		const valid = validateGitRef(input)
		return { valid, isRange: false, parts: valid ? [input] : [] }
	}

	const segments = input.split(separator)
	if (segments.length !== 2) {
		return { valid: false, isRange: true, parts: [] }
	}
	const [left, right] = segments
	if (!validateGitRef(left) || !validateGitRef(right)) {
		return { valid: false, isRange: true, parts: [] }
	}

	return { valid: true, isRange: true, parts: [left, right], separator }
}

export function isDangerousTargetInput(target: string): boolean {
	if (!target) return false
	const trimmed = target.trim()
	if (trimmed.startsWith('-')) return true
	if (trimmed.includes('../') || trimmed.includes('..\\') || trimmed === '..') return true
	// eslint-disable-next-line no-control-regex -- Reject ASCII control characters in git target validation
	if (/[;|&$`\x00-\x1f\x7f<>()\\]/.test(trimmed)) return true
	return false
}

function buildHardenedArgs(args: string[]): string[] {
	if (args.length === 0) return [...GIT_SAFE_PREFIX_ARGS]
	const [subcommand, ...rest] = args
	const finalArgs: string[] = [...GIT_SAFE_PREFIX_ARGS, subcommand]

	if (DIFF_LIKE_SUBCOMMANDS.has(subcommand)) {
		if (!rest.includes('--no-ext-diff')) {
			finalArgs.push('--no-ext-diff')
		}
		if (!rest.includes('--no-textconv')) {
			finalArgs.push('--no-textconv')
		}
	}

	finalArgs.push(...rest)
	return finalArgs
}

function classifyGitError(err: unknown): { reason: TGitUnavailableReason; message: string } {
	const anyErr = err as {
		code?: string
		killed?: boolean
		signal?: string
		stderr?: string | Buffer
		message?: string
	}

	const stderrText =
		typeof anyErr?.stderr === 'string'
			? anyErr.stderr
			: Buffer.isBuffer(anyErr?.stderr)
				? anyErr.stderr.toString('utf-8')
				: ''
	const msg = `${anyErr?.message || ''} ${stderrText}`.trim()
	const lower = msg.toLowerCase()

	if (anyErr?.code === 'ENOENT') {
		return { reason: 'git-missing', message: 'git binary not found in PATH' }
	}
	if (anyErr?.killed || anyErr?.code === 'ETIMEDOUT' || anyErr?.signal === 'SIGTERM' || lower.includes('timed out')) {
		return { reason: 'timeout', message: 'git command timed out' }
	}
	if (lower.includes('not a git repository')) {
		return { reason: 'not-a-repo', message: 'directory is not inside a git repository' }
	}
	if (lower.includes('unknown revision') || lower.includes('bad revision') || lower.includes('needed a single revision')) {
		return { reason: 'ref-not-found', message: stderrText.trim() || 'unknown git revision' }
	}
	return { reason: 'error', message: stderrText.trim() || anyErr?.message || 'git command failed' }
}

function resolvePinnedGitContext(root: string):
	| { ok: true; canonicalRoot: string; pinnedRoot: string; pinnedGitDir: string; hasPinnedGit: boolean }
	| { ok: false; result: IGitRunResult } {
	const pinnedRoot = getPinnedServerRoot()
	let canonicalRoot: string
	try {
		canonicalRoot = realpathSync(resolve(root))
	} catch {
		return {
			ok: false,
			result: {
				ok: false,
				stdout: '',
				reason: 'not-a-repo',
				errorMessage: 'directory is not inside a git repository'
			}
		}
	}

	if (!isDescendantOf(pinnedRoot, canonicalRoot)) {
		return {
			ok: false,
			result: {
				ok: false,
				stdout: '',
				reason: 'error',
				errorMessage: `Security Error: Git execution root "${root}" is outside the pinned workspace root (${pinnedRoot}).`
			}
		}
	}

	if (canonicalRoot !== pinnedRoot) {
		let cursor = canonicalRoot
		while (cursor !== pinnedRoot && cursor.length > pinnedRoot.length) {
			const nestedGit = join(cursor, '.git')
			if (existsSync(nestedGit)) {
				return {
					ok: false,
					result: {
						ok: false,
						stdout: '',
						reason: 'error',
						errorMessage: `Security Error: Nested .git directory at "${nestedGit}" is not allowed; git execution is bound to the pinned workspace root.`
					}
				}
			}
			const parent = dirname(cursor)
			if (parent === cursor) break
			cursor = parent
		}
	}

	const pinnedGitPath = join(pinnedRoot, '.git')
	if (!existsSync(pinnedGitPath)) {
		return {
			ok: true,
			canonicalRoot,
			pinnedRoot,
			pinnedGitDir: pinnedGitPath,
			hasPinnedGit: false
		}
	}

	let realPinnedGitPath: string
	try {
		realPinnedGitPath = realpathSync(pinnedGitPath)
	} catch {
		return {
			ok: false,
			result: {
				ok: false,
				stdout: '',
				reason: 'not-a-repo',
				errorMessage: 'directory is not inside a git repository'
			}
		}
	}

	if (!isDescendantOf(pinnedRoot, realPinnedGitPath)) {
		return {
			ok: false,
			result: {
				ok: false,
				stdout: '',
				reason: 'error',
				errorMessage: `Security Error: Pinned .git path "${pinnedGitPath}" resolves outside the pinned workspace root.`
			}
		}
	}

	let pinnedGitStat
	try {
		pinnedGitStat = statSync(realPinnedGitPath)
	} catch {
		return {
			ok: false,
			result: {
				ok: false,
				stdout: '',
				reason: 'not-a-repo',
				errorMessage: 'directory is not inside a git repository'
			}
		}
	}

	if (pinnedGitStat.isFile()) {
		let pointerContent: string
		try {
			pointerContent = readFileSync(realPinnedGitPath, 'utf-8').trim()
		} catch {
			return {
				ok: false,
				result: {
					ok: false,
					stdout: '',
					reason: 'error',
					errorMessage: `Security Error: Could not read pinned .git pointer file "${pinnedGitPath}".`
				}
			}
		}

		const gitdirMatch = pointerContent.match(/^gitdir:\s*(.+)$/i)
		if (!gitdirMatch || !gitdirMatch[1].trim()) {
			return {
				ok: false,
				result: {
					ok: false,
					stdout: '',
					reason: 'error',
					errorMessage: `Security Error: Malformed pinned .git pointer file "${pinnedGitPath}".`
				}
			}
		}

		const rawTarget = gitdirMatch[1].trim()
		const resolvedTarget = resolve(pinnedRoot, rawTarget)
		let realGitDirTarget: string
		try {
			realGitDirTarget = realpathSync(resolvedTarget)
		} catch {
			return {
				ok: false,
				result: {
					ok: false,
					stdout: '',
					reason: 'not-a-repo',
					errorMessage: 'directory is not inside a git repository'
				}
			}
		}

		if (!isDescendantOf(pinnedRoot, realGitDirTarget)) {
			const isWorktreeDir = basename(dirname(realGitDirTarget)) === 'worktrees'
			const backPointerPath = join(realGitDirTarget, 'gitdir')
			let validLinkedWorktree = false
			if (isWorktreeDir && existsSync(backPointerPath)) {
				try {
					const backPointerTarget = readFileSync(backPointerPath, 'utf-8').trim()
					if (backPointerTarget) {
						validLinkedWorktree = realpathSync(resolve(realGitDirTarget, backPointerTarget)) === realPinnedGitPath
					}
				} catch {
					validLinkedWorktree = false
				}
			}

			if (!validLinkedWorktree) {
				return {
					ok: false,
					result: {
						ok: false,
						stdout: '',
						reason: 'error',
						errorMessage: `Security Error: Pinned .git pointer "${pinnedGitPath}" targets "${rawTarget}" outside the pinned workspace root.`
					}
				}
			}
		}
	}

	return {
		ok: true,
		canonicalRoot,
		pinnedRoot,
		pinnedGitDir: realPinnedGitPath,
		hasPinnedGit: true
	}
}

export function runGit(root: string, args: string[], opts: IRunGitOptions = {}): IGitRunResult {
	if (!root || args.length === 0) {
		return {
			ok: false,
			stdout: '',
			reason: 'error',
			errorMessage: 'runGit requires a non-empty root and git arguments'
		}
	}

	const context = resolvePinnedGitContext(root)
	if ('result' in context) {
		return context.result
	}

	const hardenedArgs = buildHardenedArgs(args)
	const timeout = opts.timeoutMs ?? DEFAULT_GIT_TIMEOUT_MS
	const maxBuffer = opts.maxBuffer ?? DEFAULT_GIT_MAX_BUFFER
	const nullDevice = process.platform === 'win32' ? 'NUL' : '/dev/null'
	const gitEnv: NodeJS.ProcessEnv = {
		...process.env,
		...opts.env,
		GIT_TERMINAL_PROMPT: '0',
		GIT_OPTIONAL_LOCKS: '0',
		GIT_CONFIG_NOSYSTEM: '1',
		GIT_CONFIG_GLOBAL: nullDevice,
		GIT_DIR: context.pinnedGitDir,
		GIT_WORK_TREE: context.pinnedRoot,
		LC_ALL: 'C'
	}
	delete gitEnv.GIT_CONFIG
	delete gitEnv.GIT_CONFIG_PARAMETERS
	delete gitEnv.GIT_CONFIG_COUNT

	try {
		if (context.hasPinnedGit) {
			// Intentionally bypasses gitExecHooks.execFileSync so test spies on target commands
			// confirm zero git commands run when pre-flight config validation fails.
			const configOutput = execFileSync(
				'git',
				[...GIT_SAFE_PREFIX_ARGS, 'config', '--local', '--list', '--name-only', '--includes'],
				{
					cwd: context.pinnedRoot,
					timeout,
					maxBuffer,
					encoding: 'utf-8',
					stdio: ['ignore', 'pipe', 'pipe'],
					env: gitEnv
				}
			)

			const forbiddenKey = configOutput
				.split(/\r?\n/)
				.map(line => line.trim())
				.find(key => {
					const lower = key.toLowerCase()
					return (
						lower.startsWith('filter.') ||
						lower.startsWith('gpg.') ||
						lower.startsWith('include.') ||
						lower.startsWith('includeif.')
					)
				})

			if (forbiddenKey) {
				return {
					ok: false,
					stdout: '',
					reason: 'error',
					errorMessage: `Security Error: Repository git config contains forbidden "${forbiddenKey}" setting (filter.*, gpg.*, include.*, and includeIf.* are rejected).`
				}
			}
		}

		const stdout = gitExecHooks.execFileSync('git', hardenedArgs, {
			cwd: context.canonicalRoot,
			timeout,
			maxBuffer,
			encoding: 'utf-8',
			stdio: ['ignore', 'pipe', 'pipe'],
			env: gitEnv
		})
		return { ok: true, stdout }
	} catch (err: unknown) {
		const classified = classifyGitError(err)
		return {
			ok: false,
			stdout: '',
			reason: classified.reason,
			errorMessage: classified.message
		}
	}
}

export function unquoteGitPath(rawPath: string): string {
	let p = rawPath.trim()
	if (p.startsWith('"') && p.endsWith('"') && p.length >= 2) {
		p = p
			.slice(1, -1)
			.replace(/\\n/g, '\n')
			.replace(/\\t/g, '\t')
			.replace(/\\"/g, '"')
			.replace(/\\\\/g, '\\')
	}
	return p.replace(/\\/g, '/').replace(/^\.\//, '')
}

export function classifyGitReturnedPath(
	root: string,
	rawPath: string
): { safe: boolean; denylisted: boolean; relPath: string } {
	const relPath = unquoteGitPath(rawPath)
	if (!relPath || relPath === '/dev/null') {
		return { safe: false, denylisted: false, relPath }
	}

	if (isDenylistedPath(relPath)) {
		return { safe: false, denylisted: true, relPath }
	}

	if (isAbsolute(relPath) || relPath.startsWith('../') || relPath === '..' || relPath.includes('/../')) {
		return { safe: false, denylisted: false, relPath }
	}
	if (relPath === '.git' || relPath.startsWith('.git/')) {
		return { safe: false, denylisted: false, relPath }
	}

	try {
		const realRoot = realpathSync(resolve(root))
		const candidate = resolve(realRoot, relPath)
		if (!isDescendantOf(realRoot, candidate)) {
			return { safe: false, denylisted: false, relPath }
		}
		if (isDenylistedPath(candidate)) {
			return { safe: false, denylisted: true, relPath }
		}
		if (existsSync(candidate)) {
			const realCandidate = realpathSync(candidate)
			if (!isDescendantOf(realRoot, realCandidate)) {
				return { safe: false, denylisted: false, relPath }
			}
			if (isDenylistedPath(realCandidate)) {
				return { safe: false, denylisted: true, relPath }
			}
		}
	} catch {
		return { safe: false, denylisted: false, relPath }
	}

	return { safe: true, denylisted: false, relPath }
}

export interface IGitRepoMetadata {
	isRepo: boolean
	reason?: TGitUnavailableReason
	errorMessage?: string
	headSha: string | null
	gitDir: string | null
	gitIndexPath: string | null
	prefix: string
}

export function getGitRepoMetadata(root: string): IGitRepoMetadata {
	const topRes = runGit(root, ['rev-parse', '--show-toplevel', '--git-dir', '--show-prefix'])
	if (!topRes.ok) {
		return {
			isRepo: false,
			reason: topRes.reason || 'not-a-repo',
			errorMessage: topRes.errorMessage,
			headSha: null,
			gitDir: null,
			gitIndexPath: null,
			prefix: ''
		}
	}

	const lines = topRes.stdout.split('\n')
	const rawGitDir = (lines[1] || '').trim()
	const rawPrefix = (lines[2] || '').trim().replace(/\\/g, '/')
	const gitDir = rawGitDir ? resolve(root, rawGitDir) : null

	const indexPathRes = runGit(root, ['rev-parse', '--git-path', 'index'])
	const gitIndexPath = indexPathRes.ok && indexPathRes.stdout.trim()
		? resolve(root, indexPathRes.stdout.trim())
		: gitDir
			? resolve(gitDir, 'index')
			: null

	const headRes = runGit(root, ['rev-parse', '--verify', '--quiet', '--end-of-options', 'HEAD'])
	const headSha = headRes.ok && /^[0-9a-f]{40}$/i.test(headRes.stdout.trim())
		? headRes.stdout.trim()
		: null

	return {
		isRepo: true,
		headSha,
		gitDir,
		gitIndexPath,
		prefix: rawPrefix
	}
}

export function resolveCommitSha(root: string, ref: string): { ok: boolean; sha?: string; reason?: TGitUnavailableReason; errorMessage?: string } {
	if (!validateGitRef(ref)) {
		return { ok: false, reason: 'invalid-ref', errorMessage: `Invalid git ref "${ref}"` }
	}
	const res = runGit(root, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`])
	if (!res.ok) {
		return { ok: false, reason: res.reason || 'ref-not-found', errorMessage: res.errorMessage }
	}
	const sha = res.stdout.trim()
	if (!/^[0-9a-f]{40}$/i.test(sha)) {
		return { ok: false, reason: 'ref-not-found', errorMessage: `Could not resolve "${ref}" to a commit` }
	}
	return { ok: true, sha }
}

export function readGitBlob(
	root: string,
	ref: string,
	relPath: string,
	prefix: string = '',
	staged: boolean = false
): { content: string | null; oversized?: boolean; binary?: boolean } {
	const checked = classifyGitReturnedPath(root, relPath)
	if (!checked.safe) {
		return { content: null }
	}

	if (!staged && !validateGitRef(ref)) {
		return { content: null }
	}

	const repoPath = prefix ? `${prefix}${checked.relPath}` : checked.relPath
	if (repoPath.startsWith('-')) {
		return { content: null }
	}

	const objectSpec = staged ? `:${repoPath}` : `${ref}:${repoPath}`
	const res = runGit(root, ['show', '--end-of-options', objectSpec], {
		maxBuffer: MAX_GIT_BLOB_BYTES + 1024
	})

	if (!res.ok) {
		if (res.errorMessage?.toLowerCase().includes('maxbuffer')) {
			return { content: null, oversized: true }
		}
		return { content: null }
	}

	const byteLen = Buffer.byteLength(res.stdout, 'utf-8')
	if (byteLen > MAX_GIT_BLOB_BYTES) {
		return { content: null, oversized: true }
	}

	const headSlice = res.stdout.slice(0, 8192)
	if (headSlice.includes('\0')) {
		return { content: null, binary: true }
	}

	return { content: res.stdout }
}

