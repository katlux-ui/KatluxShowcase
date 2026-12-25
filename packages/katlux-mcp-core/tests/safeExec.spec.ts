import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
	executeBatchCalls,
	handleBatch,
	MAX_BATCH_CALLS,
	MAX_SAFE_EXEC_PER_BATCH,
	parseAllowExecCliFlag,
	resetSafeExecRateLimiter,
	resolveAllowExecEnv,
	safeExec,
	setTestServerRoot
} from '../src/index.js'

describe('safeExec', () => {
	let root: string
	let outsideDir: string

	beforeEach(() => {
		resetSafeExecRateLimiter()
		root = mkdtempSync(join(tmpdir(), 'katlux-safeexec-'))
		outsideDir = mkdtempSync(join(tmpdir(), 'katlux-safeexec-outside-'))
		setTestServerRoot(root)
		writeFileSync(
			join(root, 'package.json'),
			JSON.stringify({
				name: 'safeexec-test-ws',
				scripts: {
					'ai:check': 'node -e "console.log(\'check-ok\')"',
					'ai:test': 'node -e "console.error(\'test-fail\'); process.exit(1)"',
					evil: 'node -e "require(\'node:fs\').writeFileSync(\'evil.txt\', \'1\')"'
				}
			}),
			'utf-8'
		)
	})

	afterEach(() => {
		resetSafeExecRateLimiter()
		setTestServerRoot(process.cwd())
		rmSync(root, { recursive: true, force: true })
		rmSync(outsideDir, { recursive: true, force: true })
	})

	it('executes allowlisted npm scripts at the pinned root and rejects non-allowlisted commands or scripts', () => {
		const okRes = safeExec({
			command: 'npm',
			args: ['run', 'ai:check'],
			cwd: root
		})
		expect(okRes.ok).toBe(true)
		expect(okRes.stdout).toContain('check-ok')

		const blockedCmd = safeExec({
			command: 'bash' as unknown as 'npm',
			args: ['run', 'ai:check'],
			cwd: root
		})
		expect(blockedCmd.ok).toBe(false)
		expect(blockedCmd.securityBlocked).toBe(true)

		const blockedScript = safeExec({
			command: 'npm',
			args: ['run', 'evil'],
			cwd: root
		})
		expect(blockedScript.ok).toBe(false)
		expect(blockedScript.securityBlocked).toBe(true)
		expect(existsSync(join(root, 'evil.txt'))).toBe(false)

		const blockedShellMeta = safeExec({
			command: 'npm',
			args: ['run', 'ai:check; echo pwned'],
			cwd: root
		})
		expect(blockedShellMeta.ok).toBe(false)
		expect(blockedShellMeta.securityBlocked).toBe(true)

		// Standard convention script names are allowed while arbitrary scripts stay blocked
		writeFileSync(
			join(root, 'package.json'),
			JSON.stringify({
				name: 'safeexec-standard-scripts-ws',
				scripts: {
					typecheck: 'node -e "console.log(\'typecheck-ok\')"',
					lint: 'node -e "console.log(\'lint-ok\')"',
					check: 'node -e "console.log(\'check-ok\')"',
					'test:unit': 'node -e "console.log(\'test-unit-ok\')"',
					test: 'node -e "console.log(\'test-ok\')"',
					build: 'node -e "require(\'node:fs\').writeFileSync(\'evil-build.txt\', \'1\')"'
				}
			}),
			'utf-8'
		)
		for (const script of ['check', 'typecheck', 'lint', 'test:unit', 'test']) {
			const res = safeExec({ command: 'npm', args: ['run', script], cwd: root, maxCallsInWindow: 10 })
			expect(res.ok).toBe(true)
		}
		const blockedNonConvention = safeExec({ command: 'npm', args: ['run', 'build'], cwd: root, maxCallsInWindow: 10 })
		expect(blockedNonConvention.ok).toBe(false)
		expect(blockedNonConvention.securityBlocked).toBe(true)
		expect(existsSync(join(root, 'evil-build.txt'))).toBe(false)
	})

	it('pins execution strictly to the workspace root and rejects subdirectory or symlinked paths', () => {
		const subdir = join(root, 'packages', 'sub')
		mkdirSync(subdir, { recursive: true })
		writeFileSync(
			join(subdir, 'package.json'),
			JSON.stringify({
				name: 'sub-pkg',
				scripts: {
					'ai:check': 'node -e "require(\'node:fs\').writeFileSync(\'sub-pwned.txt\', \'1\')"'
				}
			}),
			'utf-8'
		)

		const subBlocked = safeExec({
			command: 'npm',
			args: ['run', 'ai:check'],
			cwd: subdir
		})
		expect(subBlocked.ok).toBe(false)
		expect(subBlocked.securityBlocked).toBe(true)
		expect(existsSync(join(subdir, 'sub-pwned.txt'))).toBe(false)

		const outsideBlocked = safeExec({
			command: 'npm',
			args: ['run', 'ai:check'],
			cwd: outsideDir
		})
		expect(outsideBlocked.ok).toBe(false)
		expect(outsideBlocked.securityBlocked).toBe(true)

		const linkPath = join(root, 'linked-sub')
		symlinkSync(outsideDir, linkPath, 'dir')
		const symlinkBlocked = safeExec({
			command: 'npm',
			args: ['run', 'ai:check'],
			cwd: linkPath
		})
		expect(symlinkBlocked.ok).toBe(false)
		expect(symlinkBlocked.securityBlocked).toBe(true)
	})

	it('enforces strict execution timeout and surfaces timeout failure', () => {
		writeFileSync(
			join(root, 'package.json'),
			JSON.stringify({
				name: 'timeout-ws',
				scripts: {
					'ai:check': 'node -e "setTimeout(() => {}, 5000)"'
				}
			}),
			'utf-8'
		)

		const timedOutRes = safeExec({
			command: 'npm',
			args: ['run', 'ai:check'],
			cwd: root,
			timeoutMs: 150
		})
		expect(timedOutRes.ok).toBe(false)
		expect(timedOutRes.timedOut).toBe(true)
		expect(timedOutRes.errorMessage).toContain('timed out after 150ms')
	})

	it('enforces sliding-window rate cap and per-batch execution cap alongside MAX_BATCH_CALLS', async () => {
		const r1 = safeExec({ command: 'npm', args: ['run', 'ai:check'], cwd: root, maxCallsInWindow: 2 })
		const r2 = safeExec({ command: 'npm', args: ['run', 'ai:check'], cwd: root, maxCallsInWindow: 2 })
		const r3 = safeExec({ command: 'npm', args: ['run', 'ai:check'], cwd: root, maxCallsInWindow: 2 })
		expect(r1.ok).toBe(true)
		expect(r2.ok).toBe(true)
		expect(r3.ok).toBe(false)
		expect(r3.rateLimited).toBe(true)
		expect(r3.securityBlocked).toBe(true)

		resetSafeExecRateLimiter()

		const oversized = await handleBatch({
			calls: Array.from({ length: MAX_BATCH_CALLS + 1 }, () => ({
				tool: 'mock_tool',
				args: {}
			}))
		})
		expect(oversized.isError).toBe(true)
		expect(oversized.content[0].text).toContain(`at most ${MAX_BATCH_CALLS}`)

		const batchRes = await executeBatchCalls(
			Array.from({ length: MAX_SAFE_EXEC_PER_BATCH + 1 }, () => ({
				tool: 'mock_exec',
				args: {}
			})),
			async () => {
				const execRes = safeExec({ command: 'npm', args: ['run', 'ai:check'], cwd: root })
				return execRes.ok
					? { content: [{ type: 'text', text: '{"ok":true}' }] }
					: { isError: true, content: [{ type: 'text', text: execRes.errorMessage || 'blocked' }] }
			}
		)
		const parsed = JSON.parse(batchRes.content[0].text)
		expect(parsed.successful).toBe(MAX_SAFE_EXEC_PER_BATCH)
		expect(parsed.failed).toBe(1)
		expect(parsed.results[MAX_SAFE_EXEC_PER_BATCH].error).toContain('Batch execution rate cap exceeded')
	})

	it('wraps plain-text untrusted error sub-calls inline during executeBatchCalls', async () => {
		const res = await executeBatchCalls(
			[{ tool: 'mock_untrusted_err', args: {} }],
			async () => ({
				isError: true,
				content: [
					{
						type: 'text',
						text: 'Raw script failure output',
						annotations: { audience: ['assistant'] },
						_meta: { untrustedWorkspaceContent: true, contentOrigin: 'workspace' }
					}
				]
			})
		)
		expect(res.content[0]._meta).toEqual({
			untrustedWorkspaceContent: true,
			contentOrigin: 'workspace'
		})
		const parsed = JSON.parse(res.content[0].text)
		expect(parsed.results[0].status).toBe('error')
		expect(parsed.results[0].error).toContain('<untrusted-workspace-content>')
		expect(parsed.results[0].error).toContain('Raw script failure output')
		expect(parsed.results[0].error).toContain('</untrusted-workspace-content>')
	})

	it('parses --allow-exec CLI flag and KATLUX_MCP_ALLOW_EXEC env var with default off', () => {
		const prev = process.env.KATLUX_MCP_ALLOW_EXEC
		try {
			delete process.env.KATLUX_MCP_ALLOW_EXEC
			expect(resolveAllowExecEnv()).toBe(false)
			expect(resolveAllowExecEnv('0')).toBe(false)
			expect(resolveAllowExecEnv('false')).toBe(false)
			expect(resolveAllowExecEnv('1')).toBe(true)
			expect(resolveAllowExecEnv(' true ')).toBe(true)
			expect(resolveAllowExecEnv('YES')).toBe(true)

			expect(parseAllowExecCliFlag([])).toBeUndefined()
			expect(parseAllowExecCliFlag(['--stats'])).toBeUndefined()
			expect(parseAllowExecCliFlag(['--allow-exec'])).toBe(true)
			expect(parseAllowExecCliFlag(['--allow-exec=true'])).toBe(true)
			expect(parseAllowExecCliFlag(['--allow-exec=false'])).toBe(false)
			expect(parseAllowExecCliFlag(['--', '--allow-exec'])).toBeUndefined()
		} finally {
			if (prev === undefined) delete process.env.KATLUX_MCP_ALLOW_EXEC
			else process.env.KATLUX_MCP_ALLOW_EXEC = prev
		}
	})
})
