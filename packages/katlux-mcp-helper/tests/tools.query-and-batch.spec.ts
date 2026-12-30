import { describe, it, expect } from 'vitest'
import { createServer as createCoreServer, handleBatch as handleCoreBatch } from '@katlux/mcp-core'
import { createKatluxHelperPlugin, dispatchHelperTool } from '../src/index.js'
import { handleQuery, querySchema } from '../src/tools/query.js'

const createServer = () => createCoreServer({ plugins: [createKatluxHelperPlugin()] })
const handleBatch: typeof handleCoreBatch = args =>
	handleCoreBatch(args, (tool, subArgs) => dispatchHelperTool(tool, subArgs) || { isError: true, content: [{ type: 'text', text: `Unknown tool: ${tool}` }] })

describe('Katlux MCP Tools — Query, Batch & Server Contract', () => {
	describe('katlux_batch', () => {
		it('executes heterogeneous multi-tool batch calls in a single roundtrip', async () => {
			const res = await handleBatch({
				calls: [
					{
						tool: 'katlux_query',
						args: { query: 'type:IDataFilter', format: 'json' }
					},
					{
						tool: 'katlux_query',
						args: { query: 'prop:KDatatable.virtualScroll', format: 'json' }
					},
					{
						tool: 'katlux_scaffold',
						args: { kind: 'component', component: 'KCombobox', variant: 'remote-search' }
					}
				]
			})

			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.total).toBe(3)
			expect(payload.successful).toBe(3)
			expect(payload.failed).toBe(0)

			expect(payload.results[0].tool).toBe('katlux_query')
			expect(payload.results[0].status).toBe('success')
			expect(payload.results[0].data.result.name).toBe('IDataFilter')

			expect(payload.results[1].tool).toBe('katlux_query')
			expect(payload.results[1].status).toBe('success')
			expect(payload.results[1].data.result.component).toBe('KDatatable')
			expect(payload.results[1].data.result.definition.name).toBe('virtualScroll')

			expect(payload.results[2].tool).toBe('katlux_scaffold')
			expect(payload.results[2].status).toBe('success')
			expect(payload.results[2].data).toContain(':dataProvider="comboboxProvider"')
		})

		it('isolates individual sub-tool errors without aborting remaining calls', async () => {
			const res = await handleBatch({
				calls: [
					{
						tool: 'katlux_query',
						args: { query: 'type:NonExistentType12345' }
					},
					{
						tool: 'katlux_query',
						args: { query: 'component:KButton', format: 'json' }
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
			expect(payload.results[1].data.result.name).toBe('KButton')
		})

		it('supports density parameter in batch calls for both minimal and full scaffolding', async () => {
			const res = await handleBatch({
				calls: [
					{
						tool: 'katlux_scaffold',
						args: { kind: 'component', component: 'KDatatable', density: 'minimal' }
					},
					{
						tool: 'katlux_scaffold',
						args: { kind: 'component', component: 'KDatatable', density: 'full' }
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

		it('lists all components and category-filtered components via component:all and component:form', () => {
			const allRes = handleQuery({ query: 'component:all' })
			expect(allRes.isError).toBeUndefined()
			expect(allRes.content[0].text).toContain('[components]')
			expect(allRes.content[0].text).toContain('KButton')
			expect(allRes.content[0].text).toContain('KDatatable')

			const formRes = handleQuery({ query: 'component:form' })
			expect(formRes.isError).toBeUndefined()
			expect(formRes.content[0].text).toContain('[components]')
			expect(formRes.content[0].text).toContain('KTextbox')
			expect(formRes.content[0].text).not.toContain('KDatatable')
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

		it('resolves composable:<Name> and prefixless use* composables across toolkit, providers, and charts', () => {
			const requiredComposables = [
				'useDataProvider',
				'useVirtualDataset',
				'useKatluxForm',
				'useKatluxI18n',
				'useFilterLogic',
				'useSortLogic',
				'useDebounce',
				'useRequestProvider',
				'useRequestQueue',
				'useChartData'
			]

			for (const name of requiredComposables) {
				const prefixed = handleQuery({ query: `composable:${name}` })
				expect(prefixed.isError).toBeUndefined()
				expect(prefixed.content[0].text).toContain(`[composable] ${name}`)
				expect(prefixed.content[0].text).toContain('Signature:')

				const unprefixed = handleQuery({ query: name, format: 'json' })
				expect(unprefixed.isError).toBeUndefined()
				const parsed = JSON.parse(unprefixed.content[0].text)
				expect(parsed.domain).toBe('composable')
				expect(parsed.result.name).toBe(name)
			}

			const allComposables = handleQuery({ query: 'composable:all' })
			expect(allComposables.isError).toBeUndefined()
			expect(allComposables.content[0].text).toContain('[composables]')
			expect(allComposables.content[0].text).toContain('useDataProvider')
		})

		it('resolves helper:<Name>, prefixless helpers, and returns error for unknown composable/helper', () => {
			for (const name of ['sanitizeHtml', 'PresetResolver', 'evaluateFilter', 'sortData', 'rewriteEncryptedFilters']) {
				const res = handleQuery({ query: `helper:${name}` })
				expect(res.isError).toBeUndefined()
				expect(res.content[0].text).toContain(`[helper] ${name}`)
				expect(res.content[0].text).toContain('Signature:')

				const plainRes = handleQuery({ query: name, format: 'json' })
				expect(plainRes.isError).toBeUndefined()
				const parsed = JSON.parse(plainRes.content[0].text)
				expect(parsed.domain).toBe('helper')
				expect(parsed.result.name).toBe(name)
			}

			const allHelpers = handleQuery({ query: 'helper:all' })
			expect(allHelpers.isError).toBeUndefined()
			expect(allHelpers.content[0].text).toContain('[helpers]')
			expect(allHelpers.content[0].text).toContain('sanitizeHtml')

			const missingComposable = handleQuery({ query: 'composable:useNonExistentComposable999' })
			expect(missingComposable.isError).toBe(true)
			expect(missingComposable.content[0].text).toContain('not found')

			const missingHelper = handleQuery({ query: 'helper:nonExistentHelper999' })
			expect(missingHelper.isError).toBe(true)
			expect(missingHelper.content[0].text).toContain('not found')
		})

		it('resolves all core provider, cache, queue, IndexedDB, search-index, and cipher classes and provider:all', () => {
			const missingPreviously = [
				'CFlatServerDataProvider',
				'AEncryptedClientProvider',
				'AAPIDataProvider',
				'RequestQueue',
				'RequestProviderRegistry',
				'QueueStorageFactory',
				'KatluxIndexedDB',
				'ACacheProvider',
				'CacheProviderFactory',
				'CApplicationCache',
				'CServerSessionCache',
				'CBrowserSessionCache',
				'CMemoryCache',
				'CLocalStorageCache',
				'CIndexedDBCache',
				'CCookieCache',
				'CSearchIndex',
				'CRSAEncryptionProvider',
				'CWebCryptoAESCBCProvider',
				'AEncryptionProvider',
				'CWebCryptoStreamCipher'
			]

			for (const cls of missingPreviously) {
				const res = handleQuery({ query: `provider:${cls}`, format: 'json' })
				expect(res.isError).toBeUndefined()
				const parsed = JSON.parse(res.content[0].text)
				expect(parsed.domain).toBe('provider')
				expect(parsed.result.name).toBe(cls)
				expect(parsed.result.methods.length).toBeGreaterThan(0)
			}

			const allProviders = handleQuery({ query: 'provider:all' })
			expect(allProviders.isError).toBeUndefined()
			expect(allProviders.content[0].text).toContain('[providers]')
			expect(allProviders.content[0].text).toContain('CFlatServerDataProvider')
			expect(allProviders.content[0].text).toContain('RequestQueue')
			expect(allProviders.content[0].text).toContain('KatluxIndexedDB')

			const listProviders = handleQuery({ query: 'provider:list', filter: 'server', format: 'json' })
			expect(listProviders.isError).toBeUndefined()
			const listPayload = JSON.parse(listProviders.content[0].text)
			expect(listPayload.result.providers.length).toBeGreaterThan(0)
			expect(listPayload.result.providers.every((p: { type: string }) => p.type === 'server')).toBe(true)
		})

		it('returns complete working Pug + DataProvider examples for chart and ecommerce block components', () => {
			const blockComponents = [
				'KLineChart',
				'KAreaChart',
				'KBarChart',
				'KPieChart',
				'KScatterChart',
				'KHeatMap',
				'KProductList',
				'KBulkActions'
			]

			for (const comp of blockComponents) {
				const res = handleQuery({ query: `component:${comp}`, format: 'json' })
				expect(res.isError).toBeUndefined()
				const parsed = JSON.parse(res.content[0].text)
				const example: string = parsed.result.example
				expect(example).not.toBe(comp)
				expect(example).toContain(`${comp}(`)
				expect(example).toContain('DataProvider')
				expect(example).toContain('<template lang="pug">')
			}
		})

		it('resolves preset:<target> queries for overview, built-ins, cascade, zero-copy create, and component contracts in compact and JSON formats', () => {
			const overviewCompact = handleQuery({ query: 'preset:overview' })
			expect(overviewCompact.isError).toBeUndefined()
			expect(overviewCompact.content[0].text).toContain('[preset] Katlux Unified Preset Architecture')
			expect(overviewCompact.content[0].text).toContain('@katlux/preset-modern')
			expect(overviewCompact.content[0].text).toContain('@katlux/preset-dark')

			const plainPreset = handleQuery({ query: 'presets', format: 'json' })
			expect(plainPreset.isError).toBeUndefined()
			const plainPayload = JSON.parse(plainPreset.content[0].text)
			expect(plainPayload.domain).toBe('preset')
			expect(plainPayload.result.topic).toBe('overview')
			expect(plainPayload.result.contractsCount).toBeGreaterThan(10)

			for (const builtin of ['default', 'modern', 'dark']) {
				const res = handleQuery({ query: `preset:${builtin}` })
				expect(res.isError).toBeUndefined()
				expect(res.content[0].text).toContain(`[preset] ${builtin}`)
			}

			const cascadeRes = handleQuery({ query: 'preset:cascade' })
			expect(cascadeRes.isError).toBeUndefined()
			expect(cascadeRes.content[0].text).toContain('Leftmost Wins')
			expect(cascadeRes.content[0].text).toContain('[data-preset~="<name>"]')
			expect(cascadeRes.content[0].text).toContain('registerPresetComponents')

			const createRes = handleQuery({ query: 'preset:create' })
			expect(createRes.isError).toBeUndefined()
			expect(createRes.content[0].text).toContain('Zero-Copy Rule')
			expect(createRes.content[0].text).toContain('--base=modern')

			const contractsRes = handleQuery({ query: 'preset:contracts', filter: 'modal', format: 'json' })
			expect(contractsRes.isError).toBeUndefined()
			const contractsPayload = JSON.parse(contractsRes.content[0].text)
			expect(contractsPayload.domain).toBe('preset')
			expect(contractsPayload.result.contracts.some((c: { name: string }) => c.name === 'KModal')).toBe(true)

			const kButtonCompact = handleQuery({ query: 'preset:KButton' })
			expect(kButtonCompact.isError).toBeUndefined()
			expect(kButtonCompact.content[0].text).toContain('[preset contract] KButton')
			expect(kButtonCompact.content[0].text).toContain('Props:')

			const kModalJson = handleQuery({ query: 'preset:KModal', format: 'json' })
			expect(kModalJson.isError).toBeUndefined()
			const kModalPayload = JSON.parse(kModalJson.content[0].text)
			expect(kModalPayload.domain).toBe('preset')
			expect(kModalPayload.result.component).toBe('KModal')
			expect(kModalPayload.result.integrationNotes[0]).toContain('modalId')

			const kDatatableFiltered = handleQuery({ query: 'preset:KDatatable', filter: 'slots' })
			expect(kDatatableFiltered.isError).toBeUndefined()
			expect(kDatatableFiltered.content[0].text).toContain('[preset contract] KDatatable (filter: "slots")')
			expect(kDatatableFiltered.content[0].text).toContain('useVirtualDataset')

			const missingPreset = handleQuery({ query: 'preset:NonExistentComponent999' })
			expect(missingPreset.isError).toBe(true)
			expect(missingPreset.content[0].text).toContain('not found')
		})

		it('resolves init:<topic> and config:<topic> queries (prefixed and auto-resolved) in compact and JSON formats', () => {
			const initOverview = handleQuery({ query: 'init:overview' })
			expect(initOverview.isError).toBeUndefined()
			expect(initOverview.content[0].text).toContain('[init] Katlux Project Initialization Checklist')
			expect(initOverview.content[0].text).toContain('katlux-ai-init')

			const plainInit = handleQuery({ query: 'init', format: 'json' })
			expect(plainInit.isError).toBeUndefined()
			expect(JSON.parse(plainInit.content[0].text).domain).toBe('init')

			const packagesRes = handleQuery({ query: 'init:packages' })
			expect(packagesRes.isError).toBeUndefined()
			expect(packagesRes.content[0].text).toContain('@katlux/toolkit')
			expect(packagesRes.content[0].text).toContain('@katlux/providers')

			const i18nRes = handleQuery({ query: 'init:i18n' })
			expect(i18nRes.isError).toBeUndefined()
			expect(i18nRes.content[0].text).toContain("'@nuxtjs/i18n'")
			expect(i18nRes.content[0].text).toContain("BEFORE '@katlux/toolkit'")

			const zeroImportRes = handleQuery({ query: 'zero-import' })
			expect(zeroImportRes.isError).toBeUndefined()
			expect(zeroImportRes.content[0].text).toContain('[init] Zero-Import Standard')

			const conventionsRes = handleQuery({ query: 'init:conventions' })
			expect(conventionsRes.isError).toBeUndefined()
			expect(conventionsRes.content[0].text).toContain('<template lang="pug">')
			expect(conventionsRes.content[0].text).toContain('<style lang="scss" scoped>')

			const aiInitRes = handleQuery({ query: 'katlux-ai-init', format: 'json' })
			expect(aiInitRes.isError).toBeUndefined()
			const aiPayload = JSON.parse(aiInitRes.content[0].text)
			expect(aiPayload.domain).toBe('init')
			expect(aiPayload.result.topic).toBe('ai')

			const configOverview = handleQuery({ query: 'config:overview' })
			expect(configOverview.isError).toBeUndefined()
			expect(configOverview.content[0].text).toContain('[config] Katlux Project Configuration')
			expect(configOverview.content[0].text).toContain('nuxt.config.ts')
			expect(configOverview.content[0].text).toContain('app.config.ts')

			const configPresets = handleQuery({ query: 'config:presets', format: 'json' })
			expect(configPresets.isError).toBeUndefined()
			const configPresetsPayload = JSON.parse(configPresets.content[0].text)
			expect(configPresetsPayload.domain).toBe('config')
			expect(configPresetsPayload.result.appConfigKey).toBe('katluxToolkit')

			const nuxtPlain = handleQuery({ query: 'nuxt.config.ts', format: 'json' })
			expect(nuxtPlain.isError).toBeUndefined()
			expect(JSON.parse(nuxtPlain.content[0].text).domain).toBe('config')

			const appPlain = handleQuery({ query: 'app.config.ts' })
			expect(appPlain.isError).toBeUndefined()
			expect(appPlain.content[0].text).toContain('[config] app.config.ts Configuration')

			const missingInit = handleQuery({ query: 'init:bogusUnknownTopic999' })
			expect(missingInit.isError).toBe(true)
			expect(missingInit.content[0].text).toContain('Available topics')

			const missingConfig = handleQuery({ query: 'config:bogusUnknownSection999' })
			expect(missingConfig.isError).toBe(true)
			expect(missingConfig.content[0].text).toContain('Available topics')

			const vueConfig = handleQuery({ query: 'config:vue' })
			expect(vueConfig.isError).toBeUndefined()
			expect(vueConfig.content[0].text).toContain('katlux()')
			expect(vueConfig.content[0].text).toContain('createKatlux()')
			expect(vueConfig.content[0].text).toContain('vite.config.ts')

			const vitePlain = handleQuery({ query: 'vite.config.ts', format: 'json' })
			expect(vitePlain.isError).toBeUndefined()
			expect(JSON.parse(vitePlain.content[0].text).domain).toBe('config')
			expect(JSON.parse(vitePlain.content[0].text).result.topic).toBe('vue')

			const diffConfig = handleQuery({ query: 'config:differences' })
			expect(diffConfig.isError).toBeUndefined()
			expect(diffConfig.content[0].text).toContain('useKatluxPreset()')
			expect(diffConfig.content[0].text).toContain('CNodeCryptoEncryptionProvider')
			expect(diffConfig.content[0].text).toContain('CServerSessionCache')

			const initOverviewVue = handleQuery({ query: 'init:overview' })
			expect(initOverviewVue.isError).toBeUndefined()
			expect(initOverviewVue.content[0].text).toContain('vite.config.ts:')
			expect(initOverviewVue.content[0].text).toContain('src/main.ts:')

			const createKatluxRes = handleQuery({ query: 'helper:createKatlux' })
			expect(createKatluxRes.isError).toBeUndefined()
			expect(createKatluxRes.content[0].text).toContain('@katlux/toolkit/vue')

			const useKatluxPresetRes = handleQuery({ query: 'composable:useKatluxPreset' })
			expect(useKatluxPresetRes.isError).toBeUndefined()
			expect(useKatluxPresetRes.content[0].text).toContain('activePreset')

			const kButtonContract = handleQuery({ query: 'preset:KButton' })
			expect(kButtonContract.isError).toBeUndefined()
			expect(kButtonContract.content[0].text).toContain('<KBaseLink')
		})

		it('exposes preset:, init:, and config: prefixes in querySchema descriptions and domain error hints', () => {
			const queryDesc = querySchema.query.description || ''
			expect(queryDesc).toContain('preset:')
			expect(queryDesc).toContain('init:')
			expect(queryDesc).toContain('config:')

			const emptyErr = handleQuery({ query: '   ' })
			expect(emptyErr.isError).toBe(true)
			expect(emptyErr.content[0].text).toContain('preset:')
			expect(emptyErr.content[0].text).toContain('init:')
			expect(emptyErr.content[0].text).toContain('config:')

			const unknownErr = handleQuery({ query: 'TotallyUnknownQuery999' })
			expect(unknownErr.isError).toBe(true)
			expect(unknownErr.content[0].text).toContain('preset:')
			expect(unknownErr.content[0].text).toContain('init:')
			expect(unknownErr.content[0].text).toContain('config:')
		})
	})

	describe('MCP Server Tool Consolidation & Schema Deduplication', () => {
		it('registers only the 5 canonical Core + Helper tools in ListToolsRequestSchema with permission annotations', async () => {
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
				'katlux_inspect_project'
			]
			const removedLegacyTools = [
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
			for (const legacyName of removedLegacyTools) {
				expect(toolNames).not.toContain(legacyName)
				expect(dispatchHelperTool(legacyName, {})).toBeNull()
			}

			const inspectTool = result.tools.find((t: any) => t.name === 'katlux_inspect_project')
			expect(inspectTool.annotations?.readOnlyHint).toBe(true)
			expect(inspectTool.annotations?.destructiveHint).toBe(false)

			const queryTool = result.tools.find((t: any) => t.name === 'katlux_query')
			expect(queryTool.annotations?.readOnlyHint).toBe(true)

			const scaffoldTool = result.tools.find((t: any) => t.name === 'katlux_scaffold')
			expect(scaffoldTool.annotations?.readOnlyHint).toBe(false)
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
			expect(props.query.description).toContain('preset:')
			expect(props.query.description).toContain('init:')
			expect(props.query.description).toContain('config:')
			expect(props.query.description).toContain('migration:')
		})

		it('rejects removed legacy tools with Unknown tool while dispatching canonical tools in CallToolRequestSchema', async () => {
			const server = createServer()
			const handler = (server as any)._requestHandlers.get('tools/call')
			expect(handler).toBeDefined()

			await expect(
				handler({
					method: 'tools/call',
					params: { name: 'katlux_scaffold_component', arguments: { component: 'KButton' } }
				})
			).rejects.toThrow('Unknown tool: katlux_scaffold_component')

			await expect(
				handler({
					method: 'tools/call',
					params: { name: 'katlux_get_component', arguments: { name: 'KButton' } }
				})
			).rejects.toThrow('Unknown tool: katlux_get_component')

			const resQuery = await handler({
				method: 'tools/call',
				params: { name: 'katlux_query', arguments: { query: 'component:KButton' } }
			})
			expect(resQuery.isError).toBeUndefined()
			expect(resQuery.content[0].text).toContain('[component] KButton')

			const resScaffold = await handler({
				method: 'tools/call',
				params: { name: 'katlux_scaffold', arguments: { kind: 'component', component: 'KButton' } }
			})
			expect(resScaffold.isError).toBeUndefined()
			expect(resScaffold.content[0].text).toContain('KButton(')
		})

		it('strips comments in analyzeProviders and skips internal mcp/scaffold files in katluxEnricher', async () => {
			const { analyzeProviders, katluxEnricher } = await import('../src/index.js')

			const sampleCode = [
				'// const commentedProvider = new CAPIFlatServerDataProvider({ apiUrl: "/api/fake" })',
				'/* const blockProvider = new CFlatClientDataProvider([{ id: 1 }]) */',
				'const realProvider = new CAPIFlatServerDataProvider({ apiUrl: "/api/real" })',
				'const urlWithComment = "https://example.com//not-a-comment"'
			].join('\n')

			const analyzed = analyzeProviders('apps/showcase/composables/useOrders.ts', sampleCode)
			expect(analyzed.providers).toHaveLength(1)
			expect(analyzed.providers[0].name).toBe('realProvider')
			expect(analyzed.providers[0].lineStart).toBe(3)

			const scaffoldFacts: any = { kind: 'composable' }
			katluxEnricher.enrichFileFacts?.(
				'packages/katlux-mcp-helper/src/tools/scaffold/providers.ts',
				sampleCode,
				scaffoldFacts,
				{ root: process.cwd() }
			)
			expect(scaffoldFacts.providers).toBeUndefined()

			const appFacts: any = { kind: 'composable' }
			katluxEnricher.enrichFileFacts?.(
				'apps/showcase/composables/useOrders.ts',
				sampleCode,
				appFacts,
				{ root: process.cwd() }
			)
			expect(appFacts.providers).toHaveLength(1)
			expect(appFacts.providers[0].name).toBe('realProvider')
		})
	})
})

