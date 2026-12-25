import { describe, it, expect, afterEach } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const REPO_ROOT = resolve(__dirname, '../../..')

const BIN_ENTRYPOINTS = [
	{
		name: '@katlux/mcp-core',
		path: resolve(REPO_ROOT, 'packages/katlux-mcp-core/bin/katlux-mcp-core.mjs')
	},
	{
		name: '@katlux/mcp-helper',
		path: resolve(REPO_ROOT, 'packages/katlux-mcp-helper/bin/katlux-mcp-helper.mjs')
	},
	{
		name: '@katlux/mcp-workflow',
		path: resolve(REPO_ROOT, 'packages/katlux-mcp-workflow/bin/katlux-mcp-workflow.mjs')
	}
]

const CLI_BIN_ENTRYPOINTS = [
	{
		name: '@katlux/mcp-workflow (katlux-tasks)',
		path: resolve(REPO_ROOT, 'packages/katlux-mcp-workflow/bin/katlux-tasks.mjs')
	}
]

const ALL_BIN_ENTRYPOINTS = [...BIN_ENTRYPOINTS, ...CLI_BIN_ENTRYPOINTS]

describe('MCP server bin entrypoints ESM URL handling', () => {
	const tempDirs: string[] = []

	function createTempWorkspace(prefix: string): string {
		const dir = mkdtempSync(join(tmpdir(), prefix))
		tempDirs.push(dir)
		return dir
	}

	afterEach(() => {
		for (const dir of tempDirs) {
			if (existsSync(dir)) rmSync(dir, { recursive: true, force: true })
		}
		tempDirs.length = 0
	})

	it.each(ALL_BIN_ENTRYPOINTS)('$name bin entrypoint converts resolved target path with pathToFileURL before import()', ({ path }) => {
		const source = readFileSync(path, 'utf-8')
		expect(source).toContain('pathToFileURL')
		expect(source).toMatch(/import\s*\(\s*pathToFileURL\([^)]+\)\.href\s*\)/)
		expect(source).not.toMatch(/import\s*\(\s*(?:distPath|targetPath|resolve\()/)
	})

	it('rejects raw Windows drive-letter paths in Node ESM import() with ERR_UNSUPPORTED_ESM_URL_SCHEME and succeeds via pathToFileURL', () => {
		const dir = createTempWorkspace('katlux-esm-url-')
		const modPath = join(dir, 'sample.mjs')
		writeFileSync(modPath, 'export const ok = true\n', 'utf-8')

		// Negative case: raw Windows drive-letter scheme fails native Node ESM import()
		let rawError = ''
		try {
			execFileSync(
				process.execPath,
				['--input-type=module', '-e', "await import('C:\\\\katlux\\\\dist\\\\index.mjs')"],
				{ encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }
			)
		} catch (err: any) {
			rawError = `${err.stderr || ''}${err.message || ''}`
		}
		expect(rawError).toContain('ERR_UNSUPPORTED_ESM_URL_SCHEME')

		// Positive case: pathToFileURL produces a file:// URL that Node native ESM imports cleanly
		const fileUrl = pathToFileURL(modPath).href
		expect(fileUrl.startsWith('file:///')).toBe(true)
		const out = execFileSync(
			process.execPath,
			['--input-type=module', '-e', `const m = await import(${JSON.stringify(fileUrl)}); console.log(m.ok)`],
			{ encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }
		)
		expect(out.trim()).toBe('true')
	})

	it.each(BIN_ENTRYPOINTS)('starts $name bin entrypoint cleanly with --stats', ({ path }) => {
		const dir = createTempWorkspace('katlux-bin-stats-')
		mkdirSync(join(dir, 'src'), { recursive: true })
		writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'tmp-mcp-check', private: true }), 'utf-8')
		writeFileSync(join(dir, 'src/index.ts'), 'export const ping = 1\n', 'utf-8')

		const output = execFileSync(process.execPath, [path, '--stats'], {
			cwd: dir,
			encoding: 'utf-8',
			stdio: ['ignore', 'pipe', 'pipe']
		})
		expect(output).toContain('[stats] Workspace Index Diagnostics')
	})
})
