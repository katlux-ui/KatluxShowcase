import { describe, it, expect } from 'vitest'
import { createServer as createCoreServer, handleBatch as handleCoreBatch } from '@katlux/mcp-core'
import { createKatluxHelperPlugin, dispatchHelperTool } from '../src/index.js'
import { handleQuery } from '../src/tools/query.js'

const createServer = () => createCoreServer({ plugins: [createKatluxHelperPlugin()] })
const handleBatch: typeof handleCoreBatch = args =>
	handleCoreBatch(args, (tool, subArgs) => dispatchHelperTool(tool, subArgs) || { isError: true, content: [{ type: 'text', text: `Unknown tool: ${tool}` }] })

describe('Katlux MCP Tools — Query, Batch & Server Contract', () => {
	describe('katlux_batch', () => {
		it('executes heterogeneous multi-tool batch calls in a single roundtrip', async () => {
			const res = await handleBatch({
				calls: [
					{
						tool: 'katlux_get_type',
						args: { name: 'IDataFilter' }
					},
					{
						tool: 'katlux_lookup_prop',
						args: { component: 'KDatatable', prop: 'virtualScroll' }
					},
					{
						tool: 'katlux_scaffold_component',
						args: { component: 'KCombobox', variant: 'remote-search' }
					}
				]
			})

			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.total).toBe(3)
			expect(payload.successful).toBe(3)
			expect(payload.failed).toBe(0)

			expect(payload.results[0].tool).toBe('katlux_get_type')
			expect(payload.results[0].status).toBe('success')
			expect(payload.results[0].data.name).toBe('IDataFilter')

			expect(payload.results[1].tool).toBe('katlux_lookup_prop')
			expect(payload.results[1].status).toBe('success')
			expect(payload.results[1].data.component).toBe('KDatatable')
			expect(payload.results[1].data.definition.name).toBe('virtualScroll')

			expect(payload.results[2].tool).toBe('katlux_scaffold_component')
			expect(payload.results[2].status).toBe('success')
			expect(payload.results[2].data).toContain(':dataProvider="comboboxProvider"')
		})

		it('isolates individual sub-tool errors without aborting remaining calls', async () => {
			const res = await handleBatch({
				calls: [
					{
						tool: 'katlux_get_type',
						args: { name: 'NonExistentType12345' }
					},
					{
						tool: 'katlux_get_component',
						args: { name: 'KButton' }
					}
				]
			})

			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.total).toBe(2)
			expect(payload.successful).toBe(1)
			expect(payload.failed).toBe(1)

			expect(payload.results[0].status).toBe('error')
			expect(payload.results[0].error).toContain('not found')

			expect(payload.results[1].status).toBe('success')
			expect(payload.results[1].data.name).toBe('KButton')
		})

		it('supports density parameter in batch calls for both minimal and full scaffolding', async () => {
			const res = await handleBatch({
				calls: [
					{
						tool: 'katlux_scaffold_component',
						args: { component: 'KDatatable', density: 'minimal' }
					},
					{
						tool: 'katlux_scaffold_component',
						args: { component: 'KDatatable', density: 'full' }
					}
				]
			})

			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.successful).toBe(2)
			expect(payload.results[0].data).not.toContain('columnHeaders')
			expect(payload.results[1].data).toContain('columnHeaders')
		})
	})

	describe('katlux_query', () => {
		it('returns lossless compact text by default for type query (type:IDataFilter)', () => {
			const res = handleQuery({ query: 'type:IDataFilter' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[type] IDataFilter (interface, @katlux/providers)')
			expect(res.content[0].text).toContain("import type { IDataFilter } from '@katlux/providers'")
			expect(res.content[0].text).toContain('export interface IDataFilter')
			expect(res.content[0].text).toContain('Related: EDataFilterOperator, TDataRow')
		})

		it('returns lossless compact text by default for component query (component:KDatatable)', () => {
			const res = handleQuery({ query: 'component:KDatatable' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[component] KDatatable (data)')
			expect(res.content[0].text).toContain('Props:')
			expect(res.content[0].text).toContain('dataProvider: ADataProvider = Required — Reactive data engine')
			expect(res.content[0].text).toContain('virtualScroll: boolean = false')
			expect(res.content[0].text).toContain('Slots:')
			expect(res.content[0].text).toContain('#cell-[field]')
			expect(res.content[0].text).toContain('Events:')
		})

		it('returns lossless compact text by default for prop query (prop:KDatatable.virtualScroll)', () => {
			const res = handleQuery({ query: 'prop:KDatatable.virtualScroll' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toBe(
				'[prop] KDatatable.virtualScroll: boolean = false — Enables virtual DOM windowing and sticky headers for large datasets'
			)
		})

		it('returns lossless compact text by default for provider query (provider:CFlatClientDataProvider)', () => {
			const res = handleQuery({ query: 'provider:CFlatClientDataProvider' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[provider] CFlatClientDataProvider (client)')
			expect(res.content[0].text).toContain('Constructor Options:')
			expect(res.content[0].text).toContain('Methods:')
		})

		it('returns lossless compact text by default for token query (token:color)', () => {
			const res = handleQuery({ query: 'token:color' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[tokens] color')
			expect(res.content[0].text).toContain('--primary-500: #8b5cf6')
		})

		it('returns lossless compact text by default for icon query (icon:arrow)', () => {
			const res = handleQuery({ query: 'icon:arrow' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[icons] query: "arrow"')
			expect(res.content[0].text).toContain('arrow-down, arrow-left, arrow-right, arrow-up')
		})

		it('returns lossless compact text by default for crypto query (crypto:overview)', () => {
			const res = handleQuery({ query: 'crypto:overview' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[crypto]')
			expect(res.content[0].text).toContain('Providers:')
		})

		it('auto-detects unprefixed type (IDataFilter) in compact text format', () => {
			const res = handleQuery({ query: 'IDataFilter' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[type] IDataFilter')
		})

		it('auto-detects unprefixed component (KButton) in compact text format', () => {
			const res = handleQuery({ query: 'KButton' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[component] KButton')
		})

		it('auto-detects unprefixed prop (KDatatable.virtualScroll) in compact text format', () => {
			const res = handleQuery({ query: 'KDatatable.virtualScroll' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[prop] KDatatable.virtualScroll')
		})

		it('auto-detects unprefixed data provider (CAPIFlatServerDataProvider) in compact text format', () => {
			const res = handleQuery({ query: 'CAPIFlatServerDataProvider' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[provider] CAPIFlatServerDataProvider')
		})

		it('auto-detects unprefixed encryption provider (CWebCryptoEncryptionProvider) in compact text format', () => {
			const res = handleQuery({ query: 'CWebCryptoEncryptionProvider' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[provider] CWebCryptoEncryptionProvider')
		})

		it('supports optional filter to narrow component props in compact text format', () => {
			const res = handleQuery({ query: 'component:KDatatable', filter: 'virtual' })
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('[component] KDatatable (filter: "virtual")')
			expect(res.content[0].text).toContain('virtualScroll')
		})

		it('achieves >= 30% character/token savings in default compact text format vs pretty JSON', () => {
			const textRes = handleQuery({ query: 'component:KDatatable' })
			const jsonRes = handleQuery({ query: 'component:KDatatable', format: 'json' })

			const textLength = textRes.content[0].text.length
			const jsonLength = jsonRes.content[0].text.length
			const savingsPct = ((jsonLength - textLength) / jsonLength) * 100

			expect(savingsPct).toBeGreaterThanOrEqual(30)
		})

		it('supports format="json" for programmatic consumers', () => {
			const res = handleQuery({ query: 'type:IDataFilter', format: 'json' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('type')
			expect(payload.result.name).toBe('IDataFilter')
			expect(payload.result.package).toBe('@katlux/providers')
		})

		it('supports format="json" for component lookups', () => {
			const res = handleQuery({ query: 'component:KDatatable', format: 'json' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('component')
			expect(payload.result.name).toBe('KDatatable')
		})

		it('returns helpful error when query matches no domain', () => {
			const res = handleQuery({ query: 'CompletelyBogusUnknownThingXYZ99' })
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Could not resolve query')
		})

		it('supports katlux_query inside katlux_batch with format="json"', async () => {
			const res = await handleBatch({
				calls: [
					{
						tool: 'katlux_query',
						args: { query: 'type:IDataFilter', format: 'json' }
					},
					{
						tool: 'katlux_query',
						args: { query: 'prop:KDatatable.virtualScroll', format: 'json' }
					}
				]
			})
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.successful).toBe(2)
			expect(payload.results[0].data.domain).toBe('type')
			expect(payload.results[1].data.domain).toBe('prop')
		})

		it('supports katlux_query inside katlux_batch with default compact text format', async () => {
			const res = await handleBatch({
				calls: [
					{
						tool: 'katlux_query',
						args: { query: 'type:IDataFilter' }
					}
				]
			})
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.successful).toBe(1)
			expect(payload.results[0].data).toContain('[type] IDataFilter')
		})
	})

	describe('MCP Server Tool Consolidation & Schema Deduplication', () => {
		it('registers all 17 callable tools in ListToolsRequestSchema with permission annotations (DEBT-038)', async () => {
			const server = createServer()
			const handler = (server as any)._requestHandlers.get('tools/list')
			expect(handler).toBeDefined()
			const result = await handler({ method: 'tools/list' })

			const toolNames = result.tools.map((t: any) => t.name)
			const expectedTools = [
				'katlux_query',
				'katlux_scaffold',
				'katlux_validate_code',
				'katlux_batch',
				'katlux_inspect_project',
				'katlux_get_component',
				'katlux_list_components',
				'katlux_get_provider',
				'katlux_list_icons',
				'katlux_get_tokens',
				'katlux_lookup_prop',
				'katlux_get_encryption',
				'katlux_get_type',
				'katlux_scaffold_component',
				'katlux_scaffold_provider',
				'katlux_create_preset',
				'katlux_scaffold_preset_component'
			]
			expect(result.tools.length).toBe(expectedTools.length)
			for (const name of expectedTools) {
				expect(toolNames).toContain(name)
			}

			const inspectTool = result.tools.find((t: any) => t.name === 'katlux_inspect_project')
			expect(inspectTool.annotations?.readOnlyHint).toBe(true)
			expect(inspectTool.annotations?.destructiveHint).toBe(false)

			const queryTool = result.tools.find((t: any) => t.name === 'katlux_query')
			expect(queryTool.annotations?.readOnlyHint).toBe(true)

			for (const writeToolName of ['katlux_create_preset', 'katlux_scaffold_preset_component', 'katlux_scaffold']) {
				const tool = result.tools.find((t: any) => t.name === writeToolName)
				expect(tool.annotations?.readOnlyHint).toBe(false)
			}
		})

		it('removes duplicate pattern enum from katlux_scaffold public schema while keeping template', async () => {
			const server = createServer()
			const handler = (server as any)._requestHandlers.get('tools/list')
			const result = await handler({ method: 'tools/list' })
			const scaffoldTool = result.tools.find((t: any) => t.name === 'katlux_scaffold')

			expect(scaffoldTool).toBeDefined()
			const props = scaffoldTool.inputSchema.properties

			expect(props.template).toBeDefined()
			expect(props.template.enum.length).toBe(9)
			expect(props.pattern).toBeUndefined()
			expect(props.kind).toBeDefined()
			expect(props.kind.enum).toEqual(['component', 'provider', 'page', 'preset', 'preset-component'])
		})

		it('exposes format="text" | "json" on katlux_query public schema', async () => {
			const server = createServer()
			const handler = (server as any)._requestHandlers.get('tools/list')
			const result = await handler({ method: 'tools/list' })
			const queryTool = result.tools.find((t: any) => t.name === 'katlux_query')

			expect(queryTool).toBeDefined()
			const props = queryTool.inputSchema.properties
			expect(props.format).toBeDefined()
			expect(props.format.enum).toEqual(['text', 'json'])
			expect(props.format.default).toBe('text')
		})

		it('dispatches legacy tool calls in CallToolRequestSchema with backward compatibility', async () => {
			const server = createServer()
			const handler = (server as any)._requestHandlers.get('tools/call')
			expect(handler).toBeDefined()

			const resComp = await handler({
				method: 'tools/call',
				params: { name: 'katlux_scaffold_component', arguments: { component: 'KButton' } }
			})
			expect(resComp.isError).toBeUndefined()
			expect(resComp.content[0].text).toContain('KButton(')

			const resProv = await handler({
				method: 'tools/call',
				params: { name: 'katlux_scaffold_provider', arguments: { provider: 'CFlatClientDataProvider' } }
			})
			expect(resProv.isError).toBeUndefined()
			expect(resProv.content[0].text).toContain('CFlatClientDataProvider')

			const resScaffold = await handler({
				method: 'tools/call',
				params: { name: 'katlux_scaffold', arguments: { kind: 'component', component: 'KButton' } }
			})
			expect(resScaffold.isError).toBeUndefined()
			expect(resScaffold.content[0].text).toContain('KButton(')
		})
	})
})

