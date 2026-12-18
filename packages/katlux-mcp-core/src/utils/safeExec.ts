import { AsyncLocalStorage } from 'node:async_hooks'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import type { ISafeExecBatchState, ISafeExecOptions, ISafeExecResult } from '../types/tools.js'
import {
	assertNotNtfsAdsPath,
	assertNotUncPath,
	getPinnedServerRoot,
	toCanonical
} from './pathConfinement.js'
import { createWorkspaceFS } from './workspaceFs.js'

export const DEFAULT_SAFE_EXEC_TIMEOUT_MS = 60_000
export const MAX_SAFE_EXEC_TIMEOUT_MS = 120_000
export const DEFAULT_SAFE_EXEC_MAX_BUFFER = 1024 * 1024
export const MAX_SAFE_EXEC_BUFFER = 4 * 1024 * 1024
export const MAX_SAFE_EXEC_ERROR_CHARS = 8_000
export const MAX_SAFE_EXEC_PER_BATCH = 2
export const DEFAULT_SAFE_EXEC_RATE_LIMIT = 6
export const DEFAULT_SAFE_EXEC_RATE_WINDOW_MS = 60_000
export const DEFAULT_ALLOWED_NPM_SCRIPTS = ['ai:check', 'ai:test'] as const

const ALLOWED_SAFE_EXEC_COMMANDS = new Set<string>(['npm'])
const SAFE_SCRIPT_NAME_RE = /^[a-zA-Z0-9:._-]+$/

/**
 * Resolves the opt-in execution flag from `KATLUX_MCP_ALLOW_EXEC` (default: `false`).
 */
export function resolveAllowExecEnv(rawValue: string | undefined = process.env.KATLUX_MCP_ALLOW_EXEC): boolean {
	if (!rawValue) return false
	const normalized = rawValue.trim().toLowerCase()
	return normalized === '1' || normalized === 'true' || normalized === 'yes'
}

/**
 * Parses `--allow-exec` / `--allow-exec=<bool>` from CLI arguments (stopping at `--`).
 * Returns `undefined` when the flag is not explicitly provided.
 */
export function parseAllowExecCliFlag(argv: readonly string[]): boolean | undefined {
	let result: boolean | undefined
	for (const arg of argv) {
		if (arg === '--') break
		if (arg === '--allow-exec') {
			result = true
		} else if (arg.startsWith('--allow-exec=')) {
			result = resolveAllowExecEnv(arg.slice('--allow-exec='.length))
		}
	}
	return result
}

const batchStorage = new AsyncLocalStorage<ISafeExecBatchState>()
const execTimestamps: number[] = []

/**
 * Executes an async or sync callback inside an isolated batch budget scope so
 * `safeExec` can enforce a strict per-`katlux_batch` execution cap.
 */
export function runWithSafeExecBatchScope<T>(fn: () => T): T {
	return batchStorage.run({ count: 0 }, fn)
}

/**
 * Resets the sliding-window rate limiter state (intended for unit-test isolation).
 */
export function resetSafeExecRateLimiter(): void {
	execTimestamps.length = 0
}

function resolveEnvTimeoutMs(): number | undefined {
	const raw = process.env.KATLUX_MCP_EXEC_TIMEOUT_MS
	if (!raw) return undefined
	const parsed = Number(raw)
	if (!Number.isFinite(parsed) || parsed <= 0) return undefined
	return Math.floor(parsed)
}

function resolveNpmBinary(args: string[]): { file: string; argv: string[] } {
	if (process.platform === 'win32') {
		const npmExecPath = process.env.npm_execpath
		if (npmExecPath && /\.(?:c|m)?js$/i.test(npmExecPath)) {
			return { file: process.execPath, argv: [npmExecPath, ...args] }
		}
		return { file: 'npm.cmd', argv: args }
	}
	return { file: 'npm', argv: args }
}

function blockedResult(
	errorMessage: string,
	flags: { rateLimited?: boolean; securityBlocked?: boolean } = {}
): ISafeExecResult {
	return {
		ok: false,
		stdout: '',
		stderr: '',
		...flags,
		errorMessage
	}
}

/**
 * Confined subprocess runner replacing raw shell `execSync`:
 * - Enforces `execFileSync` with `shell: false`
 * - Validates an allowlisted command (`npm`) and allowlisted script (`ai:check`, `ai:test`)
 * - Pins `cwd` strictly to `getPinnedServerRoot()` (blocks subdirectory `package.json` targeting)
 * - Enforces a strict execution timeout, bounded stdio buffer, per-batch cap, and sliding-window rate cap.
 */
export function safeExec(options: ISafeExecOptions): ISafeExecResult {
	if (!ALLOWED_SAFE_EXEC_COMMANDS.has(options.command)) {
		return blockedResult(
			`Security Error: Command "${String(options.command)}" is not on the SafeExec allowlist.`,
			{ securityBlocked: true }
		)
	}

	const allowedScripts = options.allowedScripts ?? DEFAULT_ALLOWED_NPM_SCRIPTS
	const args = options.args
	if (
		!Array.isArray(args) ||
		args.length !== 2 ||
		args[0] !== 'run' ||
		typeof args[1] !== 'string' ||
		!SAFE_SCRIPT_NAME_RE.test(args[1]) ||
		!allowedScripts.includes(args[1])
	) {
		return blockedResult(
			`Security Error: SafeExec only permits "npm run <allowed-script>" (${allowedScripts.join(', ')}).`,
			{ securityBlocked: true }
		)
	}

	const pinnedRoot = getPinnedServerRoot()
	const candidateCwd = options.cwd ?? pinnedRoot
	try {
		assertNotUncPath(candidateCwd)
		assertNotNtfsAdsPath(candidateCwd)
	} catch (error: unknown) {
		return blockedResult(error instanceof Error ? error.message : String(error), {
			securityBlocked: true
		})
	}

	let canonicalCwd: string
	try {
		canonicalCwd = toCanonical(resolve(candidateCwd))
	} catch {
		return blockedResult(
			`Security Error: Execution directory "${candidateCwd}" could not be resolved inside pinned workspace root (${pinnedRoot}).`,
			{ securityBlocked: true }
		)
	}

	if (canonicalCwd !== pinnedRoot) {
		return blockedResult(
			`Security Error: Completion script execution is pinned strictly to the workspace root (${pinnedRoot}); subdirectory or external path "${candidateCwd}" is not allowed.`,
			{ securityBlocked: true }
		)
	}

	// Verify root package.json is confined inside the pinned workspace root (blocks symlink escapes).
	try {
		createWorkspaceFS(pinnedRoot).exists('package.json')
	} catch (error: unknown) {
		return blockedResult(error instanceof Error ? error.message : String(error), {
			securityBlocked: true
		})
	}

	const requestedTimeout = options.timeoutMs ?? resolveEnvTimeoutMs()
	if (requestedTimeout !== undefined && (!Number.isFinite(requestedTimeout) || requestedTimeout <= 0)) {
		return blockedResult('Security Error: SafeExec timeoutMs must be a positive finite number.', {
			securityBlocked: true
		})
	}
	const timeoutMs = Math.min(requestedTimeout ?? DEFAULT_SAFE_EXEC_TIMEOUT_MS, MAX_SAFE_EXEC_TIMEOUT_MS)

	const requestedBuffer = options.maxBuffer
	if (requestedBuffer !== undefined && (!Number.isFinite(requestedBuffer) || requestedBuffer <= 0)) {
		return blockedResult('Security Error: SafeExec maxBuffer must be a positive finite number.', {
			securityBlocked: true
		})
	}
	const maxBuffer = Math.min(requestedBuffer ?? DEFAULT_SAFE_EXEC_MAX_BUFFER, MAX_SAFE_EXEC_BUFFER)

	// Per-batch cap when invoked inside katlux_batch
	const batchState = batchStorage.getStore()
	if (batchState) {
		if (batchState.count >= MAX_SAFE_EXEC_PER_BATCH) {
			return blockedResult(
				`Security Error: Batch execution rate cap exceeded (max ${MAX_SAFE_EXEC_PER_BATCH} completion script executions per katlux_batch call).`,
				{ rateLimited: true, securityBlocked: true }
			)
		}
		batchState.count += 1
	}

	// Sliding-window rate cap across rapid invocations
	const now = Date.now()
	const windowMs = Math.max(
		1,
		Math.min(options.rateWindowMs ?? DEFAULT_SAFE_EXEC_RATE_WINDOW_MS, DEFAULT_SAFE_EXEC_RATE_WINDOW_MS)
	)
	const maxCalls = Math.max(
		1,
		Math.min(options.maxCallsInWindow ?? DEFAULT_SAFE_EXEC_RATE_LIMIT, DEFAULT_SAFE_EXEC_RATE_LIMIT)
	)
	while (execTimestamps.length > 0 && now - execTimestamps[0] >= windowMs) {
		execTimestamps.shift()
	}
	if (execTimestamps.length >= maxCalls) {
		return blockedResult(
			`Security Error: SafeExec rate cap exceeded (max ${maxCalls} executions per ${Math.round(windowMs / 1000)}s).`,
			{ rateLimited: true, securityBlocked: true }
		)
	}
	execTimestamps.push(now)

	const { file, argv } = resolveNpmBinary(args)
	try {
		const stdout = execFileSync(file, argv, {
			cwd: pinnedRoot,
			stdio: ['ignore', 'pipe', 'pipe'],
			encoding: 'utf-8',
			timeout: timeoutMs,
			maxBuffer,
			killSignal: 'SIGKILL',
			shell: false
		})
		return {
			ok: true,
			stdout: stdout ?? '',
			stderr: ''
		}
	} catch (error: unknown) {
		const err = error as {
			stdout?: string | Buffer
			stderr?: string | Buffer
			message?: string
			code?: string
			killed?: boolean
			signal?: string | null
		}
		const stdout = typeof err.stdout === 'string' ? err.stdout : err.stdout ? err.stdout.toString('utf-8') : ''
		const stderr = typeof err.stderr === 'string' ? err.stderr : err.stderr ? err.stderr.toString('utf-8') : ''
		const timedOut = err.code === 'ETIMEDOUT' || (err.killed === true && err.signal === 'SIGKILL')
		const rawDetails = (stderr || stdout || err.message || 'Unknown error').trim()
		const boundedDetails =
			rawDetails.length > MAX_SAFE_EXEC_ERROR_CHARS
				? `${rawDetails.slice(0, MAX_SAFE_EXEC_ERROR_CHARS)}\n… (output truncated)`
				: rawDetails
		const errorMessage = timedOut
			? `Execution timed out after ${timeoutMs}ms${boundedDetails ? `:\n${boundedDetails}` : ''}`
			: boundedDetails

		return {
			ok: false,
			stdout,
			stderr,
			timedOut,
			errorMessage
		}
	}
}
