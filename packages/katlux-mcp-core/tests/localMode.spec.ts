import { describe, it, expect, afterEach } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
	createServer,
	resolveMcpMode,
	resolveInspectBudgetProfile,
	INSPECT_BUDGET_PROFILES,
	clearWorkspaceIndexCache,
	setTestServerRoot,
	type IMcpPlugin
} from '../src/index.js'
import { createKatluxHelperPlugin } from '../../katlux-mcp-helper/src/index.js'
import { createKatluxWorkflowPlugin } from '../../katlux-mcp-workflow/src/index.js'

function collectSchemaViolations(node: unknown, path: string = '$'): string[] {
	if (!node || typeof node !== 'object') return []
	if (Array.isArray(node)) {
		return node.flatMap((item, idx) => collectSchemaViolations(item, `${path}[${idx}]`))
	}
	const record = node as Record<string, unknown>
	const violations: string[] = []
	for (const forbidden of ['oneOf', 'anyOf', 'allOf']) {
		if (forbidden in record) {
			violations.push(`${path}.${forbidden}`)
		}
	}
	if (path !== '$' && path.includes('.properties.')) {
		if (record.type === 'object' || record.type === 'array') {
			violations.push(`${path}.type=${String(record.type)}`)
		}
		if ('properties' in record) {
			violations.push(`${path}.properties`)
		}
		if ('items' in record) {
			violations.push(`${path}.items`)
		}
	}
	for (const [k, v] of Object.entries(record)) {
		violations.push(...collectSchemaViolations(v, `${path}.${k}`))
	}
	return violations
}

function estimateTokens(value: unknown): number {
	return Math.ceil(JSON.stringify(value).length / 4)
}

describe('KATLUX_MCP_MODE=local (flat schemas, compact budget & dispatch)', () => {
	const tempDirs: string[] = []
	const origMode = process.env.KATLUX_MCP_MODE
	const origBudget = process.env.KATLUX_MCP_BUDGET

	function createTempKatluxWorkspace(): string {
		const dir = mkdtempSync(join(tmpdir(), 'katlux-local-mode-'))
		setTestServerRoot(dir)
		tempDirs.push(dir)
		writeFileSync(
			join(dir, 'package.json'),
			JSON.stringify({
				name: 'local-mode-app',
				dependencies: { vue: '^3.5.0', nuxt: '^3.15.0', '@katlux/toolkit': '^0.1.0-alpha.28' }
			})
		)
		mkdirSync(join(dir, 'pages'), { recursive: true })
		writeFileSync(
			join(dir, 'pages/index.vue'),
			'<template lang="pug">\nKButton(label="Save")\n</template>\n'
		)
		for (let i = 0; i < 80; i++) {
			writeFileSync(
				join(dir, `pages/item-${String(i).padStart(2, '0')}.vue`),
				`<template lang="pug">\nKButton(label="LOCAL_BUDGET_PROBE_${i}")\n</template>\n`
			)
		}
		return dir
	}

	afterEach(() => {
		if (origMode === undefined) delete process.env.KATLUX_MCP_MODE
		else process.env.KATLUX_MCP_MODE = origMode

		if (origBudget === undefined) delete process.env.KATLUX_MCP_BUDGET
		else process.env.KATLUX_MCP_BUDGET = origBudget

		setTestServerRoot(process.cwd())
		clearWorkspaceIndexCache()
		for (const dir of tempDirs) {
			if (existsSync(dir)) rmSync(dir, { recursive: true, force: true })
		}
		tempDirs.length = 0
	})

	it('resolves KATLUX_MCP_MODE and activates compact output budget by default', () => {
		delete process.env.KATLUX_MCP_MODE
		delete process.env.KATLUX_MCP_BUDGET
		expect(resolveMcpMode()).toBe('standard')
		expect(resolveInspectBudgetProfile()).toEqual(INSPECT_BUDGET_PROFILES.balanced)

		process.env.KATLUX_MCP_MODE = '  LOCAL '
		expect(resolveMcpMode()).toBe('local')
		expect(resolveInspectBudgetProfile()).toEqual(INSPECT_BUDGET_PROFILES.compact)

		process.env.KATLUX_MCP_BUDGET = 'max'
		expect(resolveInspectBudgetProfile()).toEqual(INSPECT_BUDGET_PROFILES.max)
	})

	it('emits ultra-short imperative server instructions tailored for small local models', () => {
		process.env.KATLUX_MCP_MODE = 'local'
		const dir = createTempKatluxWorkspace()

		const coreOnlyServer = createServer({ cwd: dir, disableAutoDiscovery: true })
		const coreInstructions = String((coreOnlyServer as any)._instructions || '')
		expect(coreInstructions.length).toBeLessThan(140)
		expect(coreInstructions).toContain('katlux_inspect_project')
		expect(coreInstructions).toContain('node_modules')
		expect(coreInstructions).not.toContain('katlux_batch')

		const fullServer = createServer({
			cwd: dir,
			plugins: [createKatluxHelperPlugin(), createKatluxWorkflowPlugin()]
		})
		const fullInstructions = String((fullServer as any)._instructions || '')
		expect(fullInstructions.length).toBeLessThan(260)
		expect(fullInstructions).toContain('katlux_query')
		expect(fullInstructions).toContain('katlux_workflow_inspect')
		expect(fullInstructions).not.toContain('katlux_batch')
	})

	it('flattens all tool schemas (zero oneOf/anyOf/allOf, zero nested objects/arrays) and slashes ListTools token size', async () => {
		const dir = createTempKatluxWorkspace()
		const customComplexPlugin: IMcpPlugin = {
			id: 'custom-complex',
			name: 'custom-complex',
			version: '1.0.0',
			getTools: () => [
				{
					name: 'custom_complex_tool',
					description: 'Tool with unions and nested payloads',
					inputSchema: {
						type: 'object',
						properties: {
							target: {
								oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
								description: 'Target union'
							},
							filters: {
								anyOf: [{ type: 'object', properties: { a: { type: 'string' } } }, { type: 'string' }],
								description: 'AnyOf filter'
							},
							nested: {
								type: 'object',
								properties: { deep: { type: 'boolean' } },
								description: 'Nested object'
							},
							items: {
								type: 'array',
								items: { type: 'number' },
								description: 'Numeric array'
							}
						},
						required: ['target']
					}
				}
			]
		}

		// Standard mode baseline
		delete process.env.KATLUX_MCP_MODE
		const stdServer = createServer({
			cwd: dir,
			plugins: [createKatluxHelperPlugin(), createKatluxWorkflowPlugin()]
		})
		const stdListed = await (stdServer as any)._requestHandlers.get('tools/list')({ method: 'tools/list' })
		const stdTokens = estimateTokens(stdListed.tools)

		// Local mode
		process.env.KATLUX_MCP_MODE = 'local'
		const localCoreHelperServer = createServer({
			cwd: dir,
			plugins: [createKatluxHelperPlugin()]
		})
		const localCoreHelperListed = await (localCoreHelperServer as any)._requestHandlers.get('tools/list')({
			method: 'tools/list'
		})
		const coreHelperNames = localCoreHelperListed.tools.map((t: any) => t.name)
		expect(coreHelperNames).not.toContain('katlux_batch')
		expect(coreHelperNames).toEqual([
			'katlux_query',
			'katlux_scaffold',
			'katlux_validate_code',
			'katlux_inspect_project'
		])
		expect(estimateTokens(localCoreHelperListed.tools)).toBeLessThanOrEqual(900)

		const localAllServer = createServer({
			cwd: dir,
			plugins: [createKatluxHelperPlugin(), createKatluxWorkflowPlugin(), customComplexPlugin]
		})
		const localAllListed = await (localAllServer as any)._requestHandlers.get('tools/list')({
			method: 'tools/list'
		})
		const localTokens = estimateTokens(localAllListed.tools)

		// Local tool list across all 3 plugins + custom plugin fits comfortably inside 8k-16k windows
		expect(localTokens).toBeLessThanOrEqual(1600)
		expect(localTokens).toBeLessThan(stdTokens * 0.65)

		for (const tool of localAllListed.tools) {
			const violations = collectSchemaViolations(tool.inputSchema)
			expect(violations, `Schema violations in ${tool.name}: ${violations.join(', ')}`).toEqual([])

			const propEntries = Object.entries((tool.inputSchema?.properties || {}) as Record<string, any>)
			expect(propEntries.length).toBeLessThanOrEqual(12)
			for (const [, propDef] of propEntries) {
				expect(['string', 'number', 'integer', 'boolean']).toContain(propDef.type)
			}
		}

		// Verify custom complex plugin fallback flattening specifically
		const flattenedCustom = localAllListed.tools.find((t: any) => t.name === 'custom_complex_tool')
		expect(flattenedCustom.inputSchema.properties.target.type).toBe('string')
		expect(flattenedCustom.inputSchema.properties.filters.type).toBe('string')
		expect(flattenedCustom.inputSchema.properties.nested.type).toBe('string')
		expect(flattenedCustom.inputSchema.properties.items.type).toBe('string')
		expect(flattenedCustom.inputSchema.required).toEqual(['target'])
	})

	it('maintains full CallTool dispatch compatibility and compact budget enforcement in local mode', async () => {
		process.env.KATLUX_MCP_MODE = 'local'
		delete process.env.KATLUX_MCP_BUDGET

		const dir = createTempKatluxWorkspace()
		const server = createServer({
			cwd: dir,
			plugins: [createKatluxHelperPlugin(), createKatluxWorkflowPlugin()]
		})
		const callTool = (server as any)._requestHandlers.get('tools/call')

		// 1. katlux_inspect_project respects compact budget cap (<= 3500 chars for structural scope)
		const filesRes = await callTool({
			method: 'tools/call',
			params: {
				name: 'katlux_inspect_project',
				arguments: { scope: 'files', target: 'LOCAL_BUDGET_PROBE', limit: 80 }
			}
		})
		expect(filesRes.isError).toBeFalsy()
		expect(filesRes.content[0].text.length).toBeLessThanOrEqual(3500)
		expect(filesRes.content[0].text).toContain('truncated')

		// 2. katlux_query
		const queryRes = await callTool({
			method: 'tools/call',
			params: { name: 'katlux_query', arguments: { query: 'component:KButton' } }
		})
		expect(queryRes.isError).toBeFalsy()
		expect(queryRes.content[0].text).toContain('[component] KButton')

		// 3. katlux_scaffold accepts flat comma-separated features string
		const scaffoldRes = await callTool({
			method: 'tools/call',
			params: {
				name: 'katlux_scaffold',
				arguments: {
					kind: 'provider',
					provider: 'CAPIFlatServerDataProvider',
					entityName: 'Order',
					features: 'caching,pagination'
				}
			}
		})
		expect(scaffoldRes.isError).toBeFalsy()
		expect(scaffoldRes.content[0].text).toContain('ECacheStrategy')
		expect(scaffoldRes.content[0].text).toContain('pageSize: 25')

		// 4. katlux_validate_code
		const validateRes = await callTool({
			method: 'tools/call',
			params: { name: 'katlux_validate_code', arguments: { code: 'KButton(label="Ok")' } }
		})
		expect(validateRes.isError).toBeFalsy()

		// 5. katlux_workflow_init + flat-string katlux_workflow_task + katlux_workflow_inspect
		const initRes = await callTool({
			method: 'tools/call',
			params: { name: 'katlux_workflow_init', arguments: { projectName: 'LocalTest' } }
		})
		expect(initRes.isError).toBeFalsy()

		const createRes = await callTool({
			method: 'tools/call',
			params: {
				name: 'katlux_workflow_task',
				arguments: {
					action: 'create',
					title: 'Verify flat local workflow input',
					priority: 'Medium',
					problem: 'Local models emit flat strings.',
					scope: 'packages/katlux-mcp-workflow/src/tools/workflowTask.ts',
					acceptanceCriteria: 'First criterion; Second criterion'
				}
			}
		})
		expect(createRes.isError).toBeFalsy()
		expect(createRes.content[0].text).toContain('0/2 checked')

		const updateRes = await callTool({
			method: 'tools/call',
			params: {
				name: 'katlux_workflow_task',
				arguments: {
					action: 'update',
					id: 'TASK-001',
					criteriaUpdates: '0, Second criterion'
				}
			}
		})
		expect(updateRes.isError).toBeFalsy()
		expect(updateRes.content[0].text).toContain('2/2 checked')

		const inspectRes = await callTool({
			method: 'tools/call',
			params: { name: 'katlux_workflow_inspect', arguments: { action: 'get', id: 'TASK-001' } }
		})
		expect(inspectRes.isError).toBeFalsy()
		expect(inspectRes.content[0].text).toContain('Verify flat local workflow input')

		// 6. katlux_batch remains dispatch-compatible even when omitted from ListTools
		const batchRes = await callTool({
			method: 'tools/call',
			params: {
				name: 'katlux_batch',
				arguments: {
					calls: [{ tool: 'katlux_query', args: { query: 'component:KButton' } }]
				}
			}
		})
		expect(batchRes.isError).toBeFalsy()
		const batchPayload = JSON.parse(batchRes.content[0].text)
		expect(batchPayload.successful).toBe(1)
	})
})
