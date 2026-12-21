import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
	clearWorkspaceIndexCache,
	getOrSyncWorkspaceIndex,
	hasCachedWorkspaceIndex,
	parsePrewarmCliFlag,
	resolvePrewarmEnv,
	setTestServerRoot,
	startServer,
	type ICreateServerOptions
} from '../src/index.js'

function createMockTransport(): NonNullable<ICreateServerOptions['transport']> {
	return {
		start: async () => {},
		send: async () => {},
		close: async () => {}
	}
}

async function waitForCondition(predicate: () => boolean, timeoutMs = 1500): Promise<boolean> {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		if (predicate()) return true
		await new Promise(resolve => setTimeout(resolve, 15))
	}
	return predicate()
}

describe('MCP server startup workspace prewarm gating', () => {
	const tempDirs: string[] = []
	const prevPrewarmEnv = process.env.KATLUX_MCP_PREWARM

	function makeSampleWorkspace(): string {
		const dir = mkdtempSync(join(tmpdir(), 'katlux-startup-prewarm-'))
		tempDirs.push(dir)
		setTestServerRoot(dir)
		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({
				name: 'lazy-startup-app',
				dependencies: { typescript: '^5.0.0' }
			}),
			'utf-8'
		)
		mkdirSync(join(dir, 'src'), { recursive: true })
		writeFileSync(
			join(dir, 'src', 'index.ts'),
			'export function greet(name: string): string { return `hi ${name}` }\n',
			'utf-8'
		)
		return dir
	}

	afterEach(() => {
		if (prevPrewarmEnv === undefined) delete process.env.KATLUX_MCP_PREWARM
		else process.env.KATLUX_MCP_PREWARM = prevPrewarmEnv

		clearWorkspaceIndexCache()
		setTestServerRoot(process.cwd())
		while (tempDirs.length > 0) {
			const dir = tempDirs.pop()!
			try {
				rmSync(dir, { recursive: true, force: true })
			} catch {
				// ignore cleanup failure
			}
		}
	})

	it('parses --prewarm CLI flag and KATLUX_MCP_PREWARM env var with default off', () => {
		delete process.env.KATLUX_MCP_PREWARM
		expect(resolvePrewarmEnv()).toBe(false)
		expect(resolvePrewarmEnv('0')).toBe(false)
		expect(resolvePrewarmEnv('false')).toBe(false)
		expect(resolvePrewarmEnv('1')).toBe(true)
		expect(resolvePrewarmEnv(' true ')).toBe(true)
		expect(resolvePrewarmEnv('YES')).toBe(true)

		expect(parsePrewarmCliFlag([])).toBeUndefined()
		expect(parsePrewarmCliFlag(['--stats'])).toBeUndefined()
		expect(parsePrewarmCliFlag(['--prewarm'])).toBe(true)
		expect(parsePrewarmCliFlag(['--prewarm=true'])).toBe(true)
		expect(parsePrewarmCliFlag(['--prewarm=false'])).toBe(false)
		expect(parsePrewarmCliFlag(['--', '--prewarm'])).toBeUndefined()
	})

	it('defers workspace indexing until the first inspection tool call by default', async () => {
		delete process.env.KATLUX_MCP_PREWARM
		const dir = makeSampleWorkspace()
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
		const server = await startServer({
			cwd: dir,
			disableAutoDiscovery: true,
			argv: [],
			transport: createMockTransport()
		})

		try {
			await new Promise(resolve => setTimeout(resolve, 80))
			expect(hasCachedWorkspaceIndex(dir)).toBe(false)

			const callHandler = (server as unknown as {
				_requestHandlers: Map<string, (req: unknown) => Promise<{ content: Array<{ text: string }>; isError?: boolean }>>
			})._requestHandlers.get('tools/call')
			expect(callHandler).toBeDefined()

			const res = await callHandler!({
				method: 'tools/call',
				params: {
					name: 'katlux_inspect_project',
					arguments: { scope: 'stats', cwd: dir }
				}
			})
			expect(res.isError).toBeUndefined()
			expect(hasCachedWorkspaceIndex(dir)).toBe(true)

			const index = await getOrSyncWorkspaceIndex(dir)
			expect(index.files.has('src/index.ts')).toBe(true)
			expect(index.stats.prewarmedAt).toBeUndefined()
		} finally {
			errSpy.mockRestore()
			await server?.close()
		}
	})

	it('runs background prewarm at startup when opted in via --prewarm or KATLUX_MCP_PREWARM=1', async () => {
		delete process.env.KATLUX_MCP_PREWARM
		const dirCli = makeSampleWorkspace()
		const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

		const cliServer = await startServer({
			cwd: dirCli,
			disableAutoDiscovery: true,
			argv: ['--prewarm'],
			transport: createMockTransport()
		})
		try {
			const warmed = await waitForCondition(() => hasCachedWorkspaceIndex(dirCli))
			expect(warmed).toBe(true)
			const index = await getOrSyncWorkspaceIndex(dirCli)
			expect(index.stats.prewarmedAt).toBeDefined()
		} finally {
			await cliServer?.close()
		}

		clearWorkspaceIndexCache()
		process.env.KATLUX_MCP_PREWARM = '1'
		const dirEnv = makeSampleWorkspace()
		const envServer = await startServer({
			cwd: dirEnv,
			disableAutoDiscovery: true,
			argv: [],
			transport: createMockTransport()
		})
		try {
			const warmed = await waitForCondition(() => hasCachedWorkspaceIndex(dirEnv))
			expect(warmed).toBe(true)
			const index = await getOrSyncWorkspaceIndex(dirEnv)
			expect(index.stats.prewarmedAt).toBeDefined()
		} finally {
			await envServer?.close()
		}

		clearWorkspaceIndexCache()
		const dirDisabled = makeSampleWorkspace()
		const disabledServer = await startServer({
			cwd: dirDisabled,
			disableAutoDiscovery: true,
			argv: ['--prewarm=false'],
			transport: createMockTransport()
		})
		try {
			await new Promise(resolve => setTimeout(resolve, 80))
			expect(hasCachedWorkspaceIndex(dirDisabled)).toBe(false)
		} finally {
			errSpy.mockRestore()
			await disabledServer?.close()
		}
	})
})
