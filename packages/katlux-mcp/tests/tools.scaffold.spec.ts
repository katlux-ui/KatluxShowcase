import { describe, it, expect } from 'vitest'
import { handleScaffold, handleScaffoldComponent, handleScaffoldProvider } from '../src/tools/scaffold.js'

describe('Katlux MCP Tools — Scaffolding', () => {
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
			expect(code).toContain("url: '/api/products'")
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
			expect(code).toContain("invalidateByTag('invoice-list')")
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

	describe('katlux_scaffold (unified tool)', () => {
		it('scaffolds component via kind: "component"', () => {
			const res = handleScaffold({
				kind: 'component',
				component: 'KDatatable',
				variant: 'virtual'
			})
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain(':virtualScroll="true"')
			expect(res.content[0].text).toContain(':itemHeight="40"')
		})

		it('scaffolds provider via kind: "provider"', () => {
			const res = handleScaffold({
				kind: 'provider',
				provider: 'CAPIFlatServerDataProvider',
				entityName: 'Invoice',
				features: ['caching', 'encryption']
			})
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('CAPIFlatServerDataProvider')
			expect(res.content[0].text).toContain('ECacheStrategy')
		})

		it('scaffolds preset in previewOnly mode via kind: "preset"', () => {
			const res = handleScaffold({
				kind: 'preset',
				name: 'cyber-brand',
				base: 'modern',
				previewOnly: true
			})
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('cyber-brand')
		})

		it('scaffolds preset component override via kind: "preset-component"', () => {
			const res = handleScaffold({
				kind: 'preset-component',
				component: 'KButton',
				presetName: 'cyber-brand'
			})
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('NuxtLink.KButton')
		})

		it('scaffolds composite page block via kind: "page"', () => {
			const res = handleScaffold({
				kind: 'page',
				template: 'datatable-page',
				entityName: 'Order'
			})
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('Orders Management')
			expect(res.content[0].text).toContain('CAPIFlatServerDataProvider')
		})

		it('auto-detects component scaffolding when kind is omitted', () => {
			const res = handleScaffold({
				component: 'KButton'
			})
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('KButton(')
		})

		it('auto-detects provider scaffolding when kind is omitted', () => {
			const res = handleScaffold({
				provider: 'CFlatClientDataProvider'
			})
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('CFlatClientDataProvider')
		})

		it('auto-detects preset component scaffolding when presetName is provided', () => {
			const res = handleScaffold({
				component: 'KButton',
				presetName: 'my-theme'
			})
			expect(res.isError).toBeUndefined()
			expect(res.content[0].text).toContain('NuxtLink.KButton')
		})

		it('returns helpful error if required parameters are missing for target kind', () => {
			const resComp = handleScaffold({ kind: 'component' } as any)
			expect(resComp.isError).toBe(true)
			expect(resComp.content[0].text).toContain('Component name is required')

			const resProv = handleScaffold({ kind: 'provider' } as any)
			expect(resProv.isError).toBe(true)
			expect(resProv.content[0].text).toContain('Provider name is required')

			const resPage = handleScaffold({ kind: 'page' } as any)
			expect(resPage.isError).toBe(true)
			expect(resPage.content[0].text).toContain('entityName is required')
		})
	})
})

