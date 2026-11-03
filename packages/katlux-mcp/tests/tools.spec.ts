import { describe, it, expect } from 'vitest'
import { handleGetComponent } from '../src/tools/getComponent.js'
import { handleListComponents } from '../src/tools/listComponents.js'
import { handleGetProvider } from '../src/tools/getProvider.js'
import { handleListIcons } from '../src/tools/listIcons.js'
import { handleGetTokens } from '../src/tools/getTokens.js'
import { handleScaffold, handleScaffoldComponent, handleScaffoldProvider } from '../src/tools/scaffold.js'
import { handleCreatePreset } from '../src/tools/createPreset.js'
import { handleScaffoldPresetComponent } from '../src/tools/scaffoldPresetComponent.js'
import { handleLookupProp } from '../src/tools/lookupProp.js'
import { handleGetEncryption } from '../src/tools/getEncryption.js'
import { handleGetType } from '../src/tools/getType.js'
import { handleBatch } from '../src/tools/batch.js'
import { handleQuery } from '../src/tools/query.js'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

describe('Katlux MCP Tools', () => {
	describe('katlux_get_component', () => {
		it('returns exact API schema for KDatatable', () => {
			const res = handleGetComponent({ name: 'KDatatable' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('KDatatable')
			expect(data.category).toBe('data')
			expect(data.props.length).toBeGreaterThan(0)
			expect(data.example).toContain('KDatatable')
		})

		it('auto-prepends K prefix when omitted (e.g. "button" -> "KButton")', () => {
			const res = handleGetComponent({ name: 'button' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('KButton')
		})

		it('returns helpful suggestions when component is not found', () => {
			const res = handleGetComponent({ name: 'NonExistentGrid' })
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('not found in Katlux UI toolkit')
		})

		it('returns exact API schema for KGantt including virtual scrolling props', () => {
			const res = handleGetComponent({ name: 'KGantt' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('KGantt')
			const propNames = data.props.map((p: { name: string }) => p.name)
			expect(propNames).toContain('virtualScroll')
			expect(propNames).toContain('itemHeight')
			expect(propNames).toContain('viewportHeight')
			expect(propNames).toContain('buffer')
		})

		it('filters props, slots, and events when filter argument is provided for token savings', () => {
			const res = handleGetComponent({ name: 'KDatatable', filter: 'select' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.component).toBe('KDatatable')
			expect(data.filter).toBe('select')
			expect(data.matchedCount).toBeGreaterThan(0)
			expect(Array.isArray(data.props)).toBe(true)
			// Verified token-efficient subset: should not return all props
			expect(data.props.length).toBeLessThan(15)
			const names = data.props.map((p: { name: string }) => p.name)
			expect(names.some((n: string) => n.toLowerCase().includes('select'))).toBe(true)
		})
	})

	describe('katlux_lookup_prop', () => {
		it('returns exact prop definition for KDatatable.selectAllScope', () => {
			const res = handleLookupProp({ component: 'KDatatable', prop: 'selectAllScope' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.component).toBe('KDatatable')
			expect(data.matchType).toBe('prop')
			expect(data.definition.name).toBe('selectAllScope')
			expect(data.definition.type).toContain('dataset')
		})

		it('auto-resolves component name without K prefix', () => {
			const res = handleLookupProp({ component: 'datatable', prop: 'virtualScroll' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.component).toBe('KDatatable')
			expect(data.matchType).toBe('prop')
			expect(data.definition.name).toBe('virtualScroll')
		})

		it('finds events when event name is queried', () => {
			const res = handleLookupProp({ component: 'KDatatable', prop: 'update:selectAllScope' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.component).toBe('KDatatable')
			expect(data.matchType).toBe('event')
			expect(data.definition.name).toBe('update:selectAllScope')
		})

		it('returns partial matches when exact name is not found', () => {
			const res = handleLookupProp({ component: 'KDatatable', prop: 'select' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.component).toBe('KDatatable')
			expect(data.partialMatches.props.length).toBeGreaterThan(0)
		})

		it('returns error with available prop suggestions when prop is totally unknown', () => {
			const res = handleLookupProp({ component: 'KDatatable', prop: 'nonExistentProp123' })
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('No prop, event, or slot matching "nonExistentProp123"')
		})
	})

	describe('katlux_list_components', () => {
		it('lists all components when no filter provided', () => {
			const res = handleListComponents({})
			const list = JSON.parse(res.content[0].text)
			expect(list.length).toBeGreaterThanOrEqual(30)
		})

		it('filters components by category', () => {
			const res = handleListComponents({ category: 'charts' })
			const list = JSON.parse(res.content[0].text)
			expect(list.every((c: { category: string; name: string }) => c.category === 'charts')).toBe(true)
			expect(list.some((c: { category: string; name: string }) => c.name === 'KLineChart')).toBe(true)
		})

		it('filters components by search query', () => {
			const res = handleListComponents({ query: 'picker' })
			const list = JSON.parse(res.content[0].text)
			expect(list.length).toBeGreaterThan(0)
			expect(list.some((c: { name: string }) => c.name.toLowerCase().includes('picker'))).toBe(true)
		})
	})

	describe('katlux_get_provider', () => {
		it('returns CFlatClientDataProvider details and recipe', () => {
			const res = handleGetProvider({ name: 'CFlatClientDataProvider' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('CFlatClientDataProvider')
			expect(data.type).toBe('client')
			expect(data.methods.some((m: { name: string }) => m.name === 'setDataChunked')).toBe(true)
			expect(data.recipe).toContain('new CFlatClientDataProvider')
		})

		it('returns CAPIFlatServerDataProvider details', () => {
			const res = handleGetProvider({ name: 'CAPIFlatServerDataProvider' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.type).toBe('server')
			expect(data.recipe).toContain('new CAPIFlatServerDataProvider')
		})

		it('returns ADataProvider details with unpaged mode pageSize documentation', () => {
			const res = handleGetProvider({ name: 'ADataProvider' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('ADataProvider')
			expect(data.type).toBe('base')
			const pageSizeOpt = data.constructorOptions.find((opt: { name: string }) => opt.name === 'pageSize')
			expect(pageSizeOpt).toBeDefined()
			expect(pageSizeOpt.description).toContain('unpaged mode')
		})
	})

	describe('katlux_list_icons', () => {
		it('lists all 48 SVG icons', () => {
			const res = handleListIcons({})
			const data = JSON.parse(res.content[0].text)
			expect(data.total).toBe(48)
			expect(data.icons).toContain('arrow-up')
			expect(data.icons).toContain('check')
			expect(data.icons).toContain('trash')
		})

		it('fuzzy searches icons by query', () => {
			const res = handleListIcons({ query: 'arrow' })
			const data = JSON.parse(res.content[0].text)
			expect(data.matchedCount).toBe(4)
			expect(data.icons).toEqual(
				expect.arrayContaining(['arrow-down', 'arrow-left', 'arrow-right', 'arrow-up'])
			)
		})
	})

	describe('katlux_get_tokens', () => {
		it('returns all token categories when no category passed', () => {
			const res = handleGetTokens({})
			const categories = JSON.parse(res.content[0].text)
			expect(categories.length).toBeGreaterThanOrEqual(5)
		})

		it('returns color tokens with --primary scale', () => {
			const res = handleGetTokens({ category: 'color' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.category).toBe('color')
			expect(data.tokens.some((t: { name: string }) => t.name === '--primary-500')).toBe(true)
		})
	})

	describe('katlux_scaffold', () => {
		it('scaffolds datatable page with CAPIFlatServerDataProvider', () => {
			const res = handleScaffold({
				template: 'datatable-page',
				entityName: 'Product',
				useServerProvider: true
			})
			const code = res.content[0].text
			expect(code).toContain('CAPIFlatServerDataProvider')
			expect(code).toContain('KDatatable(')
			expect(code).toContain(':dataProvider="dataProvider"')
			expect(code).toContain(':visibleFields="visibleFields"')
			expect(code).toContain('url: \'/api/products\'')
		})

		it('scaffolds chart dashboard with pageSize: -1', () => {
			const res = handleScaffold({
				template: 'chart-dashboard',
				entityName: 'Revenue'
			})
			const code = res.content[0].text
			expect(code).toContain('KLineChart')
			expect(code).toContain('pageSize: -1')
		})

		it('scaffolds form with validation', () => {
			const res = handleScaffold({
				template: 'form-with-validation',
				entityName: 'Customer'
			})
			const code = res.content[0].text
			expect(code).toContain('KTextbox(')
			expect(code).toContain('isSubmitting')
			expect(code).toContain(':validation="errors.name')
			expect(code).toContain(':validationText="errors.name"')
			expect(code).toContain(':dataProvider="categoryProvider"')
			expect(code).toContain(':loading="isSubmitting"')
			expect(code).not.toContain(':error="')
			expect(code).not.toContain(':busy="')
			expect(code).not.toContain(':options="')
			expect(code).not.toContain('KBadge')
		})

		it('scaffolds empty-page pattern in Pug and HTML', () => {
			const resPug = handleScaffold({
				pattern: 'empty-page',
				entityName: 'Project',
				format: 'pug'
			})
			expect(resPug.content[0].text).toContain('KPanel(title="Projects")')
			expect(resPug.content[0].text).not.toContain('style="')

			const resHtml = handleScaffold({
				pattern: 'empty-page',
				entityName: 'Project',
				format: 'html'
			})
			expect(resHtml.content[0].text).toContain('<KPanel title="Projects">')
		})

		it('scaffolds datatable-with-filters pattern', () => {
			const res = handleScaffold({
				pattern: 'datatable-with-filters',
				entityName: 'Invoice',
				useServerProvider: true
			})
			const code = res.content[0].text
			expect(code).toContain('KTextbox(')
			expect(code).toContain('KCombobox(')
			expect(code).toContain('KDatePicker(')
			expect(code).toContain('dataProvider.setFilter')
			expect(code).not.toContain('style="')
		})

		it('scaffolds datatable-bulk-actions pattern', () => {
			const res = handleScaffold({
				pattern: 'datatable-bulk-actions',
				entityName: 'Order'
			})
			const code = res.content[0].text
			expect(code).toContain('KBulkActions(')
			expect(code).toContain(':bulkActions="bulkActions"')
			expect(code).toContain('v-model:selectedRows="selectedRows"')
		})

		it('scaffolds modal-crud-form pattern', () => {
			const res = handleScaffold({
				pattern: 'modal-crud-form',
				entityName: 'Device'
			})
			const code = res.content[0].text
			expect(code).toContain('KModal(')
			expect(code).toContain('modalId="create-device-modal"')
			expect(code).toContain('submitForm')
			expect(code).toContain(':validation="errors.name')
			expect(code).toContain(':loading="isSubmitting"')
			expect(code).toContain(':dataProvider="categoryProvider"')
			expect(code).not.toContain(':error="')
			expect(code).not.toContain(':busy="')
			expect(code).not.toContain(':options="')
			expect(code).not.toContain('KBadge')
		})

		it('scaffolds tree-master-detail pattern', () => {
			const res = handleScaffold({
				pattern: 'tree-master-detail',
				entityName: 'Category'
			})
			const code = res.content[0].text
			expect(code).toContain('CTreeClientDataProvider')
			expect(code).toContain('selectedNode')
		})

		it('scaffolds datatable page with minimal density by default, omitting columnHeaders and handler stubs', () => {
			const res = handleScaffold({
				template: 'datatable-page',
				entityName: 'Invoice',
				useServerProvider: true
			})
			const code = res.content[0].text
			expect(code).toContain('KDatatable(')
			expect(code).toContain(':visibleFields="visibleFields"')
			expect(code).not.toContain('columnHeaders')
			expect(code).not.toContain('handleCreate')
			expect(code).not.toContain('handleDelete')
		})

		it('scaffolds datatable page with full density, emitting complete columnHeaders, rowActions, and handler stubs', () => {
			const res = handleScaffold({
				template: 'datatable-page',
				entityName: 'Invoice',
				useServerProvider: true,
				density: 'full'
			})
			const code = res.content[0].text
			expect(code).toContain('columnHeaders')
			expect(code).toContain('rowActions')
			expect(code).toContain('handleCreate')
			expect(code).toContain('handleEdit')
			expect(code).toContain('handleDelete')
		})
	})

	describe('katlux_scaffold_component', () => {
		it('generates atomic snippet for KDatatable (default and virtual variants)', () => {
			const resDef = handleScaffoldComponent({ component: 'KDatatable' })
			expect(resDef.content[0].text).toContain('KDatatable(')
			expect(resDef.content[0].text).toContain('CAPIFlatServerDataProvider')

			const resVirtual = handleScaffoldComponent({
				component: 'KDatatable',
				variant: 'virtual'
			})
			expect(resVirtual.content[0].text).toContain(':virtualScroll="true"')
			expect(resVirtual.content[0].text).toContain(':itemHeight="40"')
		})

		it('generates atomic snippet in HTML format', () => {
			const res = handleScaffoldComponent({
				component: 'KModal',
				format: 'html'
			})
			expect(res.content[0].text).toContain('<KModal')
			expect(res.content[0].text).toContain('modalId="item-modal"')
		})

		it('generates atomic snippet for KCombobox with remote-search variant', () => {
			const res = handleScaffoldComponent({
				component: 'KCombobox',
				variant: 'remote-search'
			})
			expect(res.content[0].text).toContain(':dataProvider="comboboxProvider"')
		})

		it('generates atomic snippet for KDatePicker with range-mode variant', () => {
			const res = handleScaffoldComponent({
				component: 'KDatePicker',
				variant: 'range-mode'
			})
			expect(res.content[0].text).toContain('startDate')
			expect(res.content[0].text).toContain('endDate')
		})

		it('returns error when component does not exist', () => {
			const res = handleScaffoldComponent({ component: 'UnknownWidgetXYZ' })
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('not recognized')
		})

		it('scaffolds KDatatable with minimal density by default (~25 tokens)', () => {
			const res = handleScaffoldComponent({ component: 'KDatatable' })
			const code = res.content[0].text
			expect(code).toContain(":visibleFields=\"['id', 'name', 'status']\"")
			expect(code).not.toContain('columnHeaders')
			expect(code).not.toContain('rowActions')
			expect(code).not.toContain('handleEdit')
			expect(code).not.toContain("from '@katlux/providers'")
		})

		it('scaffolds KDatatable with full density (~110 tokens)', () => {
			const res = handleScaffoldComponent({ component: 'KDatatable', density: 'full' })
			const code = res.content[0].text
			expect(code).toContain('columnHeaders')
			expect(code).toContain('rowActions')
			expect(code).toContain('const columnHeaders: Record<string, string>')
		})


		it('scaffolds KModal with minimal density by default, omitting slots and stubs', () => {
			const res = handleScaffoldComponent({ component: 'KModal' })
			const code = res.content[0].text
			expect(code).toContain('KModal(modalId="item-modal" :opened="isModalOpen" :closeModal="closeModal")')
			expect(code).not.toContain('#header')
			expect(code).not.toContain('#footer')
			expect(code).not.toContain(':closeOnOutsideClick="true"')
			expect(code).not.toContain('handleConfirm')
		})

		it('scaffolds KModal with full density, emitting dialog footer buttons and confirm handlers', () => {
			const res = handleScaffoldComponent({ component: 'KModal', density: 'full' })
			const code = res.content[0].text
			expect(code).toContain('template(#header)')
			expect(code).toContain('template(#footer)')
			expect(code).toContain(':closeOnOutsideClick="true"')
			expect(code).toContain('handleConfirm')
		})
	})

	describe('katlux_scaffold_provider', () => {
		it('generates CAPIFlatServerDataProvider with caching and encryption features', () => {
			const res = handleScaffoldProvider({
				provider: 'CAPIFlatServerDataProvider',
				entityName: 'Product',
				features: ['caching', 'encryption', 'pagination']
			})
			const code = res.content[0].text
			expect(code).toContain('ECacheStrategy.ServerSession')
			expect(code).toContain('tenant-secret-passphrase')
			expect(code).toContain('pageSize: 25')
		})

		it('generates CFlatClientDataProvider with chunked ingest', () => {
			const res = handleScaffoldProvider({
				provider: 'CFlatClientDataProvider',
				entityName: 'Member',
				features: ['chunked', 'caching']
			})
			const code = res.content[0].text
			expect(code).toContain('setDataChunked(dataset, { chunkSize: 250 })')
			expect(code).toContain('ECacheStrategy.LocalStorage')
		})

		it('generates RequestProvider with tag-invalidation', () => {
			const res = handleScaffoldProvider({
				provider: 'RequestProvider',
				entityName: 'Invoice',
				features: ['caching', 'tag-invalidation']
			})
			const code = res.content[0].text
			expect(code).toContain('invalidateByTag(\'invoice-list\')')
		})

		it('generates CWebCryptoEncryptionProvider setup', () => {
			const res = handleScaffoldProvider({
				provider: 'CWebCryptoEncryptionProvider'
			})
			const code = res.content[0].text
			expect(code).toContain('CWebCryptoEncryptionProvider')
			expect(code).toContain('kdfIterations: 310000')
		})

		it('returns error for unsupported provider', () => {
			const res = handleScaffoldProvider({
				provider: 'InvalidDataProvider'
			})
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('not supported')
		})

		it('scaffolds CAPIFlatServerDataProvider with minimal density by default, omitting record interface', () => {
			const res = handleScaffoldProvider({
				provider: 'CAPIFlatServerDataProvider',
				entityName: 'Invoice'
			})
			const code = res.content[0].text
			expect(code).toContain('new CAPIFlatServerDataProvider')
			expect(code).toContain("url: '/api/invoices'")
			expect(code).not.toContain('export interface IInvoiceRecord')
		})

		it('scaffolds CAPIFlatServerDataProvider with full density, emitting typed row interfaces', () => {
			const res = handleScaffoldProvider({
				provider: 'CAPIFlatServerDataProvider',
				entityName: 'Invoice',
				density: 'full'
			})
			const code = res.content[0].text
			expect(code).toContain('export interface IInvoiceRecord')
			expect(code).toContain('new CAPIFlatServerDataProvider<IInvoiceRecord>')
			expect(code).toContain('export const invoiceVisibleFields: (keyof IInvoiceRecord)[]')
			expect(code).toContain('export const invoiceColumnHeaders: Partial<Record<keyof IInvoiceRecord, string>>')
		})
	})

	describe('katlux_create_preset', () => {
		it('scaffolds a preset with base preset cascade snippet via MCP tool', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-mcp-preset-'))
			try {
				const res = handleCreatePreset({
					name: 'test-cyber',
					base: 'modern',
					cwd: testDir
				})
				expect(res.isError).toBeUndefined()
				const payload = JSON.parse(res.content[0].text)
				expect(payload.presetName).toBe('test-cyber')
				expect(payload.basePreset).toBe('modern')
				expect(payload.configSnippet).toContain("activePreset: ['test-cyber', 'modern']")
			} finally {
				rmSync(testDir, { recursive: true, force: true })
			}
		})

		it('returns error result for invalid preset names', () => {
			const res = handleCreatePreset({
				name: 'Invalid Name'
			})
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Failed to scaffold preset')
		})

		it('rejects arbitrary cwd target paths outside workspace root with security error', () => {
			const res = handleCreatePreset({
				name: 'malicious-preset',
				cwd: '/etc'
			})
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Security Error')
		})

		it('supports previewOnly mode without touching disk', () => {
			const res = handleCreatePreset({
				name: 'preview-theme',
				previewOnly: true
			})
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.status).toBe('preview')
			expect(payload.cssVarsContent).toContain('[data-preset~="preview-theme"]')
			expect(payload.configSnippet).toContain("activePreset: 'preview-theme'")
		})

		it('supports explicit targetDir override for custom architectures', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-custom-preset-'))
			try {
				const res = handleCreatePreset({
					name: 'layer-theme',
					targetDir: join(testDir, 'layers/theme/presets/layer-theme'),
					cwd: testDir
				})
				expect(res.isError).toBeUndefined()
				const payload = JSON.parse(res.content[0].text)
				expect(payload.status).toBe('created')
				expect(payload.targetDir).toBe(join(testDir, 'layers/theme/presets/layer-theme'))
			} finally {
				rmSync(testDir, { recursive: true, force: true })
			}
		})
	})

	describe('katlux_scaffold_preset_component', () => {
		it('generates component preview snippet without disk write', () => {
			const res = handleScaffoldPresetComponent({
				component: 'KButton',
				presetName: 'my-preset'
			})
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('<template lang="pug">')
			expect(res.content[0].text).toContain('NuxtLink.KButton')
		})

		it('scaffolds component into explicit targetPresetDir when specified', () => {
			const testDir = mkdtempSync(join(tmpdir(), 'katlux-comp-preset-'))
			try {
				// First create preset in custom directory
				const presetRes = handleCreatePreset({
					name: 'custom-preset',
					targetDir: join(testDir, 'custom-presets/custom-theme'),
					cwd: testDir
				})
				expect(presetRes.isError).toBeUndefined()

				const compRes = handleScaffoldPresetComponent({
					component: 'KButton',
					presetName: 'custom-preset',
					targetPresetDir: join(testDir, 'custom-presets/custom-theme'),
					writeToDisk: true,
					cwd: testDir
				})
				expect(compRes.isError).toBeUndefined()
				const payload = JSON.parse(compRes.content[0].text)
				expect(payload.status).toBe('created')
				expect(payload.content).toContain('NuxtLink.KButton')
			} finally {
				rmSync(testDir, { recursive: true, force: true })
			}
		})

		it('rejects arbitrary cwd target paths outside workspace root with security error', () => {
			const res = handleScaffoldPresetComponent({
				component: 'KButton',
				presetName: 'my-preset',
				writeToDisk: true,
				cwd: '/etc'
			})
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Security Error')
		})
	})

	describe('katlux_get_encryption', () => {
		it('returns overview catalog with available providers, integrations, and instructions when called with no args', () => {
			const res = handleGetEncryption({})
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.title).toContain('Cryptographic')
			expect(data.availableProviders.length).toBeGreaterThanOrEqual(6)
			expect(data.availableIntegrations.length).toBeGreaterThanOrEqual(3)
			expect(data.availableInstructions.length).toBeGreaterThanOrEqual(3)
			expect(data.envelopeContract).toBeDefined()
		})

		it('returns CWebCryptoEncryptionProvider details and recipe with symmetric alias', () => {
			const res = handleGetEncryption({ topic: 'symmetric' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.provider).toBe('CWebCryptoEncryptionProvider')
			expect(data.algorithm).toBe('AES-GCM-256')
			expect(data.methods.some((m: { name: string }) => m.name === 'encrypt')).toBe(true)
			expect(data.recipe).toContain('new CWebCryptoEncryptionProvider')
		})

		it('returns CECDHEncryptionProvider for hybrid tenant key wrapping', () => {
			const res = handleGetEncryption({ topic: 'ecdh' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.provider).toBe('CECDHEncryptionProvider')
			expect(data.algorithm).toContain('ECDH')
			expect(data.recipe).toContain('CECDHEncryptionProvider')
		})

		it('returns CKeyManager for role key wrapping and PEM imports', () => {
			const res = handleGetEncryption({ topic: 'keymanager' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.provider).toBe('CKeyManager')
			expect(data.methods.some((m: { name: string }) => m.name === 'wrapAccountKeyForUser')).toBe(true)
		})

		it('returns examples only when section: examples is specified to save tokens', () => {
			const res = handleGetEncryption({ topic: 'dataprovider', section: 'examples' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.integration).toBe('dataprovider')
			expect(data.example).toContain('CFlatClientDataProvider')
			expect(data.description).toBeUndefined()
		})

		it('returns instructions only when section: instructions is specified', () => {
			const res = handleGetEncryption({ topic: 'threatModel', section: 'instructions' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.title).toContain('Threat Model')
			expect(data.points.some((p: string) => p.includes('GDPR'))).toBe(true)
		})

		it('fuzzy searches across encryption data with query parameter', () => {
			const res = handleGetEncryption({ query: 'aad' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.results.length).toBeGreaterThan(0)
			expect(data.results.some((r: { type: string; name: string }) => r.type === 'instruction' && r.name === 'securityGuarantees')).toBe(true)
		})

		it('returns persistence search architecture when topic: persistenceSearch is requested', () => {
			const res = handleGetEncryption({ topic: 'persistenceSearch' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.title).toContain('Persistence')
			expect(data.points.some((p: string) => p.includes('B-Tree'))).toBe(true)
		})

		it('resolves persistenceSearch via datatable and persistence aliases', () => {
			const res1 = handleGetEncryption({ topic: 'persistence' })
			expect(res1.isError).toBeUndefined()
			const data1 = JSON.parse(res1.content[0].text)
			expect(data1.title).toContain('Persistence')

			const res2 = handleGetEncryption({ topic: 'datatable' })
			expect(res2.isError).toBeUndefined()
			const data2 = JSON.parse(res2.content[0].text)
			expect(data2.title).toContain('Persistence')
		})
	})

	describe('katlux_get_type', () => {
		it('returns exact type definition and import statement for IDataFilter', () => {
			const res = handleGetType({ name: 'IDataFilter' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('IDataFilter')
			expect(data.package).toBe('@katlux/providers')
			expect(data.kind).toBe('interface')
			expect(data.importStatement).toBe("import type { IDataFilter } from '@katlux/providers'")
			expect(data.definition).toContain('operator: EDataFilterOperator')
			expect(data.definition).toContain('field: TDataRow | IDataFilter | IDataFilter[]')
			// Token economy: verify ultra-compact footprint
			expect(res.content[0].text.length).toBeLessThan(600)
		})

		it('performs case-insensitive lookup for type names', () => {
			const res = handleGetType({ name: 'itreenode' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.name).toBe('ITreeNode')
			expect(data.definition).toContain('hasChildren: boolean')
		})

		it('returns disambiguation candidate list for ambiguous queries', () => {
			const res = handleGetType({ name: 'Filter' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.matches).toBeDefined()
			expect(data.matches.length).toBeGreaterThan(1)
			expect(data.hint).toContain("Re-call katlux_get_type with the exact 'name'")
		})

		it('filters types by category', () => {
			const res = handleGetType({ name: 'IEncryptedPayload', category: 'encryption' })
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.category).toBe('encryption')
			expect(data.definition).toContain('__encrypted: true')
		})

		it('supports batch array lookups in katlux_get_type', () => {
			const res = handleGetType({
				name: ['IDataFilter', 'ECacheStrategy', 'NonExistentXYZ']
			})
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.count).toBe(2)
			expect(data.results.some((r: { name: string }) => r.name === 'IDataFilter')).toBe(true)
			expect(data.results.some((r: { name: string }) => r.name === 'ECacheStrategy')).toBe(true)
			expect(data.notFound).toContain('NonExistentXYZ')
		})

		it('returns disambiguation summary for ambiguous items inside batch array', () => {
			const res = handleGetType({
				name: ['Filter', 'ITreeNode']
			})
			expect(res.isError).toBeUndefined()
			const data = JSON.parse(res.content[0].text)
			expect(data.results.some((r: { name: string }) => r.name === 'ITreeNode')).toBe(true)
			expect(data.ambiguous).toBeDefined()
			expect(data.ambiguous[0].query).toBe('Filter')
			expect(data.ambiguous[0].matches.length).toBeGreaterThan(1)
		})
	})

	describe('katlux_batch', () => {
		it('executes heterogeneous multi-tool batch calls in a single roundtrip', () => {
			const res = handleBatch({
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

			// 1st result: katlux_get_type
			expect(payload.results[0].tool).toBe('katlux_get_type')
			expect(payload.results[0].status).toBe('success')
			expect(payload.results[0].data.name).toBe('IDataFilter')

			// 2nd result: katlux_lookup_prop
			expect(payload.results[1].tool).toBe('katlux_lookup_prop')
			expect(payload.results[1].status).toBe('success')
			expect(payload.results[1].data.component).toBe('KDatatable')
			expect(payload.results[1].data.definition.name).toBe('virtualScroll')

			// 3rd result: katlux_scaffold_component
			expect(payload.results[2].tool).toBe('katlux_scaffold_component')
			expect(payload.results[2].status).toBe('success')
			expect(payload.results[2].data).toContain(':dataProvider="comboboxProvider"')
		})

		it('isolates individual sub-tool errors without aborting remaining calls', () => {
			const res = handleBatch({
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

		it('supports density parameter in batch calls for both minimal and full scaffolding', () => {
			const res = handleBatch({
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
		it('handles prefixed type query (type:IDataFilter)', () => {
			const res = handleQuery({ query: 'type:IDataFilter' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('type')
			expect(payload.result.name).toBe('IDataFilter')
			expect(payload.result.package).toBe('@katlux/providers')
		})

		it('handles prefixed component query (component:KDatatable)', () => {
			const res = handleQuery({ query: 'component:KDatatable' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('component')
			expect(payload.result.name).toBe('KDatatable')
		})

		it('handles prefixed prop query (prop:KDatatable.virtualScroll)', () => {
			const res = handleQuery({ query: 'prop:KDatatable.virtualScroll' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('prop')
			expect(payload.result.component).toBe('KDatatable')
			expect(payload.result.prop).toBe('virtualScroll')
			expect(payload.result.type).toBe('boolean')
		})

		it('handles prefixed provider query (provider:CFlatClientDataProvider)', () => {
			const res = handleQuery({ query: 'provider:CFlatClientDataProvider' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('provider')
			expect(payload.result.name).toBe('CFlatClientDataProvider')
		})

		it('handles prefixed token query (token:color)', () => {
			const res = handleQuery({ query: 'token:color' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('token')
			expect(payload.result.category).toBe('color')
		})

		it('handles prefixed icon query (icon:arrow)', () => {
			const res = handleQuery({ query: 'icon:arrow' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('icon')
			expect(payload.result.icons.length).toBeGreaterThan(0)
		})

		it('handles prefixed crypto query (crypto:overview)', () => {
			const res = handleQuery({ query: 'crypto:overview' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('crypto')
			expect(payload.result).toBeDefined()
		})

		it('auto-detects unprefixed type (IDataFilter)', () => {
			const res = handleQuery({ query: 'IDataFilter' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('type')
			expect(payload.result.name).toBe('IDataFilter')
		})

		it('auto-detects unprefixed component (KButton)', () => {
			const res = handleQuery({ query: 'KButton' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('component')
			expect(payload.result.name).toBe('KButton')
		})

		it('auto-detects unprefixed prop (KDatatable.virtualScroll)', () => {
			const res = handleQuery({ query: 'KDatatable.virtualScroll' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('prop')
			expect(payload.result.component).toBe('KDatatable')
			expect(payload.result.prop).toBe('virtualScroll')
		})

		it('auto-detects unprefixed data provider (CAPIFlatServerDataProvider)', () => {
			const res = handleQuery({ query: 'CAPIFlatServerDataProvider' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('provider')
			expect(payload.result.name).toBe('CAPIFlatServerDataProvider')
		})

		it('auto-detects unprefixed encryption provider (CWebCryptoEncryptionProvider)', () => {
			const res = handleQuery({ query: 'CWebCryptoEncryptionProvider' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('provider')
			expect(payload.result.name).toBe('CWebCryptoEncryptionProvider')
		})

		it('supports optional filter to narrow component props', () => {
			const res = handleQuery({ query: 'component:KDatatable', filter: 'virtual' })
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.domain).toBe('component')
			expect(payload.result.props.some((p: any) => p.name.includes('virtual') || p.description?.includes('virtual'))).toBe(true)
		})

		it('returns helpful error when query matches no domain', () => {
			const res = handleQuery({ query: 'CompletelyBogusUnknownThingXYZ99' })
			expect(res.isError).toBe(true)
			expect(res.content[0].text).toContain('Could not resolve query')
		})

		it('supports katlux_query inside katlux_batch', () => {
			const res = handleBatch({
				calls: [
					{
						tool: 'katlux_query',
						args: { query: 'type:IDataFilter' }
					},
					{
						tool: 'katlux_query',
						args: { query: 'prop:KDatatable.virtualScroll' }
					}
				]
			})
			expect(res.isError).toBeUndefined()
			const payload = JSON.parse(res.content[0].text)
			expect(payload.successful).toBe(2)
			expect(payload.results[0].data.domain).toBe('type')
			expect(payload.results[1].data.domain).toBe('prop')
		})
	})
})

