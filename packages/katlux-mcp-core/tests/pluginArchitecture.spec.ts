import { describe, it, expect, afterEach } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
	createServer,
	discoverWorkspacePlugins,
	hasKatluxPackages,
	clearWorkspaceIndexCache,
	handleInspectProject,
	setTestServerRoot
} from '../src/index.js'
import { createKatluxHelperPlugin } from '../../katlux-mcp-helper/src/index.js'
import { createKatluxWorkflowPlugin } from '../../katlux-mcp-workflow/src/index.js'

function git(dir: string, args: string[]): string {
	return execFileSync('git', args, { cwd: dir, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

describe('3-Package Single-Process MCP Plugin Architecture & Isolation', () => {
	const tempDirs: string[] = []

	function createTempWorkspace(prefix: string): string {
		const dir = mkdtempSync(join(tmpdir(), prefix))
		setTestServerRoot(dir)
		tempDirs.push(dir)
		return dir
	}

	afterEach(() => {
		setTestServerRoot(process.cwd())
		clearWorkspaceIndexCache()
		for (const dir of tempDirs) {
			if (existsSync(dir)) rmSync(dir, { recursive: true, force: true })
		}
		tempDirs.length = 0
	})

	it('isolates Core-only server in non-Katlux Node/TS project (zero UI tools, zero Katlux scopes)', async () => {
		const dir = createTempWorkspace('katlux-core-nonkatlux-')
		git(dir, ['init', '-b', 'main'])
		git(dir, ['config', 'user.email', 'dev@example.com'])
		git(dir, ['config', 'user.name', 'Dev'])

		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({
				name: 'plain-express-api',
				dependencies: { express: '^4.19.0' }
			})
		)
		writeFileSync(join(dir, 'tsconfig.json'), '{}')
		mkdirSync(join(dir, 'src'), { recursive: true })
		writeFileSync(
			join(dir, 'src/service.ts'),
			`export interface IInvoice {\n\tid: string\n}\nexport function createInvoice(id: string): IInvoice {\n\treturn { id }\n}\n`
		)
		git(dir, ['add', '.'])
		git(dir, ['commit', '-m', 'init'])

		// Modify source to test Core-only semantic diff
		writeFileSync(
			join(dir, 'src/service.ts'),
			`export interface IInvoice {\n\tid: string\n}\nexport function createInvoice(id: string, currency: string): IInvoice {\n\treturn { id }\n}\n`
		)

		expect(hasKatluxPackages(dir)).toBe(false)

		const server = createServer({ cwd: dir, disableAutoDiscovery: true })
		const listHandler = (server as any)._requestHandlers.get('tools/list')
		const listed = await listHandler({ method: 'tools/list' })
		const toolNames = listed.tools.map((t: any) => t.name)

		expect(toolNames).toEqual(['katlux_batch', 'katlux_inspect_project'])
		const inspectTool = listed.tools.find((t: any) => t.name === 'katlux_inspect_project')
		expect(inspectTool.inputSchema.properties.scope.enum).toEqual([
			'overview',
			'stats',
			'components',
			'types',
			'sql',
			'slice',
			'diff',
			'tests'
		])

		const diffRes = await handleInspectProject({ cwd: dir, scope: 'diff' })
		expect(diffRes.isError).toBeFalsy()
		expect(diffRes.content[0].text).toContain('signature changed')
		expect(diffRes.content[0].text).not.toContain('CFlatClientDataProvider')
	})

	it('auto-disables Helper when workspace has no @katlux/* packages, while keeping Workflow active', async () => {
		const dir = createTempWorkspace('katlux-core-workflow-only-')
		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({ name: 'plain-api', dependencies: { fastify: '^5.0.0' } })
		)

		const server = createServer({
			cwd: dir,
			plugins: [createKatluxHelperPlugin(), createKatluxWorkflowPlugin()]
		})

		const listHandler = (server as any)._requestHandlers.get('tools/list')
		const listed = await listHandler({ method: 'tools/list' })
		const toolNames = listed.tools.map((t: any) => t.name)

		expect(toolNames).toContain('katlux_inspect_project')
		expect(toolNames).toContain('katlux_batch')
		expect(toolNames).toContain('katlux_workflow_init')
		expect(toolNames).toContain('katlux_workflow_task')
		expect(toolNames).toContain('katlux_workflow_inspect')
		expect(toolNames).not.toContain('katlux_query')
		expect(toolNames).not.toContain('katlux_scaffold')

		const overviewRes = await (server as any)._requestHandlers.get('tools/call')({
			method: 'tools/call',
			params: { name: 'katlux_inspect_project', arguments: { scope: 'overview', cwd: dir } }
		})
		expect(overviewRes.content[0].text).toContain('workflow')
		expect(overviewRes.content[0].text).toContain('inactive: helper:')
	})

	it('auto-discovers installed plugins from workspace node_modules/@katlux/mcp-* and executes cross-plugin katlux_batch', async () => {
		const dir = createTempWorkspace('katlux-monorepo-discovery-')
		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({
				name: 'katlux-consumer',
				dependencies: { vue: '^3.5.0', '@katlux/toolkit': '^0.1.0-alpha.25' }
			})
		)
		writeFileSync(join(dir, 'nuxt.config.ts'), 'export default {}')

		const nmHelper = join(dir, 'node_modules/@katlux/mcp-helper')
		const nmWorkflow = join(dir, 'node_modules/@katlux/mcp-workflow')
		mkdirSync(nmHelper, { recursive: true })
		mkdirSync(nmWorkflow, { recursive: true })

		writeFileSync(
			join(nmHelper, 'package.json'),
			JSON.stringify({ name: '@katlux/mcp-helper', main: './entry.mjs' })
		)
		writeFileSync(
			join(nmHelper, 'entry.mjs'),
			`export default () => ({
	id: 'helper',
	name: '@katlux/mcp-helper',
	version: '0.1.0-test',
	getTools: () => [{ name: 'katlux_mock_query', description: 'mock', inputSchema: { type: 'object' } }],
	handleTool: (name) => name === 'katlux_mock_query' ? { content: [{ type: 'text', text: 'mock-helper-ok' }] } : null
})`
		)

		writeFileSync(
			join(nmWorkflow, 'package.json'),
			JSON.stringify({ name: '@katlux/mcp-workflow', main: './entry.mjs' })
		)
		writeFileSync(
			join(nmWorkflow, 'entry.mjs'),
			`export default () => ({
	id: 'workflow',
	name: '@katlux/mcp-workflow',
	version: '0.1.0-test',
	getTools: () => [{ name: 'katlux_workflow_ping', description: 'ping', inputSchema: { type: 'object' } }],
	handleTool: (name) => name === 'katlux_workflow_ping' ? { content: [{ type: 'text', text: 'mock-workflow-ok' }] } : null
})`
		)

		const discovered = await discoverWorkspacePlugins(dir)
		expect(discovered.map(p => p.id).sort()).toEqual(['helper', 'workflow'])

		// Also verify real Helper + Workflow plugins sharing one server & cross-plugin katlux_batch
		const unifiedServer = createServer({
			cwd: dir,
			plugins: [createKatluxHelperPlugin(), createKatluxWorkflowPlugin()]
		})
		const callHandler = (unifiedServer as any)._requestHandlers.get('tools/call')
		const batchRes = await callHandler({
			method: 'tools/call',
			params: {
				name: 'katlux_batch',
				arguments: {
					calls: [
						{ tool: 'katlux_workflow_init', args: { cwd: dir } },
						{ tool: 'katlux_query', args: { query: 'component:KButton' } },
						{ tool: 'katlux_inspect_project', args: { scope: 'overview', cwd: dir } }
					]
				}
			}
		})

		expect(batchRes.isError).toBeFalsy()
		const payload = JSON.parse(batchRes.content[0].text)
		expect(payload.total).toBe(3)
		expect(payload.successful).toBe(3)
		expect(payload.results[0].data).toContain('Workflow Workspace Initialized')
		expect(payload.results[1].data).toContain('[component] KButton')
		expect(payload.results[2].data).toContain('[overview]')
	})
})
