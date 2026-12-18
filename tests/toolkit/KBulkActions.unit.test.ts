import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import KBulkActions from '#toolkit/components/KBulkActions/KBulkActions.global.vue'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KDatatableModern from '#preset-modern/components/KDatatable/KDatatable.vue'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'
import KDataIteratorDefault from '#toolkit/presets/default/components/KDataIterator/KDataIterator.vue'
import KCheckboxDefault from '#toolkit/presets/default/components/KCheckbox/KCheckbox.vue'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { CFlatServerDataProvider } from '#providers/DataProvider/CFlatServerDataProvider'
import type { IKDatatableAction } from '@katlux/providers'

describe('KBulkActions Component (Toolkit Unit Tests)', () => {
	const origUseAppConfig = (globalThis as any).useAppConfig

	afterEach(() => {
		;(globalThis as any).useAppConfig = origUseAppConfig
		clearPresetComponentCache()
	})
	it('mounts and renders action buttons when 3 or fewer actions are provided', () => {
		const actions: IKDatatableAction[] = [
			{ label: 'Export', action: vi.fn() },
			{ label: 'Delete', action: vi.fn(), type: 'danger' }
		]

		const wrapper = mount(KBulkActions, {
			props: {
				bulkActions: actions,
				selectedRows: [{ id: 1 }, { id: 2 }],
				selectAll: false
			}
		})

		expect(wrapper.exists()).toBe(true)
		const buttons = wrapper.findAll('.k-bulk-actions button')
		expect(buttons.length).toBeGreaterThanOrEqual(2)
		expect(wrapper.text()).toContain('Export')
		expect(wrapper.text()).toContain('Delete')
	})

	it('disables actions when no rows are selected and selectAll is false', () => {
		const actions: IKDatatableAction[] = [
			{ label: 'Archive', action: vi.fn() }
		]

		const wrapper = mount(KBulkActions, {
			props: {
				bulkActions: actions,
				selectedRows: [],
				selectAll: false
			}
		})

		const btn = wrapper.find('.k-bulk-actions button')
		expect(btn.attributes('disabled')).toBeDefined()
	})

	it('enables actions and executes callback when clicked with selected rows', async () => {
		const exportFn = vi.fn()
		const actions: IKDatatableAction[] = [
			{ label: 'Export All', action: exportFn }
		]

		const wrapper = mount(KBulkActions, {
			props: {
				bulkActions: actions,
				selectedRows: [{ id: 10 }],
				selectAll: false
			}
		})

		const btn = wrapper.find('.k-bulk-actions button')
		expect(btn.attributes('disabled')).toBeUndefined()

		await btn.trigger('click')
		expect(exportFn).toHaveBeenCalled()
	})

	it('forwards idKey and datasetRows from KBulkActions.global.vue to action handlers in dataset selectAll mode', async () => {
		const actionFn = vi.fn()
		const datasetRows = [
			{ sku: 'SKU-1', name: 'Alpha' },
			{ sku: 'SKU-2', name: 'Beta' },
			{ sku: 'SKU-3', name: 'Gamma' }
		]

		const wrapper = mount(KBulkActions, {
			props: {
				bulkActions: [{ label: 'Archive', action: actionFn }],
				selectedRows: [],
				selectAll: true,
				unselectedRows: [{ sku: 'SKU-2', name: 'Beta' }],
				datasetRows,
				idKey: 'sku'
			}
		})

		const btn = wrapper.find('.k-bulk-actions button')
		expect(btn.attributes('disabled')).toBeUndefined()
		await btn.trigger('click')

		expect(actionFn).toHaveBeenCalledTimes(1)
		const [payload, isAll] = actionFn.mock.calls[0]
		expect(isAll).toBe(true)
		expect(payload).toEqual([datasetRows[0], datasetRows[2]])
		expect(payload.selectedRowKeys).toEqual(['SKU-1', 'SKU-3'])
		expect(payload.unselectedRowKeys).toEqual(['SKU-2'])
	})

	it('passes idKey and resolves dataset-wide bulk action items in KDatatable (default & modern) and KDataIterator, while keeping unloaded server datasets empty', async () => {
		const stubs = {
			KGrid: { template: '<div class="k-grid"><slot /></div>' },
			KLoader: { template: '<div class="k-loader" />' },
			KTooltip: { template: '<div><slot /></div>' },
			KButton: { emits: ['click'], template: '<button class="k-btn" @click="$emit(\'click\')"><slot /></button>' },
			KIcon: { template: '<i />' },
			KPagination: { template: '<div class="k-pagination" />' }
		}
		const globalCfg = {
			components: { KCheckbox: KCheckboxDefault, KBulkActions },
			stubs
		}

		// Positive: client-side dataset with custom idKey across default & modern KDatatable
		const clientDp = new CFlatClientDataProvider({ pageSize: 2, idKey: 'customId' })
		await clientDp.setData([
			{ customId: 'c-1', name: 'One' },
			{ customId: 'c-2', name: 'Two' },
			{ customId: 'c-3', name: 'Three' }
		])

		const defaultAction = vi.fn()
		const defaultTable = mount(KDatatableGlobal, {
			props: {
				dataProvider: clientDp,
				visibleFields: ['customId', 'name'],
				bulkActions: [{ label: 'Export', action: defaultAction }],
				selectAll: true,
				selectAllScope: 'dataset',
				selectedRows: [],
				unselectedRows: [{ customId: 'c-2', name: 'Two' }]
			},
			global: globalCfg
		})
		await nextTick()
		await defaultTable.find('.k-bulk-actions button.k-btn').trigger('click')

		expect(defaultAction).toHaveBeenCalledTimes(1)
		const [defaultPayload] = defaultAction.mock.calls[0]
		expect(defaultPayload).toEqual([
			{ customId: 'c-1', name: 'One' },
			{ customId: 'c-3', name: 'Three' }
		])
		expect(defaultPayload.selectedRowKeys).toEqual(['c-1', 'c-3'])
		expect(defaultPayload.unselectedRowKeys).toEqual(['c-2'])

		registerPresetComponents('modern', {
			'./components/KDatatable/KDatatable.vue': KDatatableModern
		})
		;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'modern' } })

		const modernAction = vi.fn()
		const modernTable = mount(KDatatableGlobal, {
			props: {
				dataProvider: clientDp,
				visibleFields: ['customId', 'name'],
				bulkActions: [{ label: 'Export', action: modernAction }],
				selectAll: true,
				selectAllScope: 'dataset',
				selectedRows: [],
				unselectedRows: [{ customId: 'c-1', name: 'One' }]
			},
			global: globalCfg
		})
		await nextTick()
		await modernTable.find('.k-bulk-actions button').trigger('click')

		expect(modernAction).toHaveBeenCalledTimes(1)
		const [modernPayload] = modernAction.mock.calls[0]
		expect(modernPayload).toEqual([
			{ customId: 'c-2', name: 'Two' },
			{ customId: 'c-3', name: 'Three' }
		])
		expect(modernPayload.selectedRowKeys).toEqual(['c-2', 'c-3'])
		expect(modernPayload.unselectedRowKeys).toEqual(['c-1'])

		;(globalThis as any).useAppConfig = origUseAppConfig
		clearPresetComponentCache()

		// Positive: KDataIterator with dataset-scoped selectAll
		const iteratorAction = vi.fn()
		const iterator = mount(KDataIteratorDefault, {
			props: {
				dataProvider: clientDp,
				bulkActions: [{ label: 'Export', action: iteratorAction }],
				selectAll: true,
				selectAllScope: 'dataset',
				selectedRows: [],
				unselectedRows: [{ customId: 'c-3', name: 'Three' }]
			},
			global: globalCfg
		})
		await nextTick()
		await iterator.find('.k-bulk-actions button.k-btn').trigger('click')

		expect(iteratorAction).toHaveBeenCalledTimes(1)
		const [iterPayload] = iteratorAction.mock.calls[0]
		expect(iterPayload.selectedRowKeys).toEqual(['c-1', 'c-2'])
		expect(iterPayload.unselectedRowKeys).toEqual(['c-3'])

		// Negative: server-side dataset with more rows on server than loaded in memory stays [] with isAllSelected and idKey
		const serverDp = new CFlatServerDataProvider({
			pageSize: 2,
			idKey: 'srvId'
		})
		serverDp.pageDataHandler = () => ({
			rows: [{ srvId: 's-1', name: 'S1' }, { srvId: 's-2', name: 'S2' }],
			rowCount: 100
		})
		await serverDp.loadPageData()

		const serverAction = vi.fn()
		const serverTable = mount(KDatatableGlobal, {
			props: {
				dataProvider: serverDp,
				visibleFields: ['srvId', 'name'],
				bulkActions: [{ label: 'Delete All', action: serverAction }],
				selectAll: true,
				selectAllScope: 'dataset',
				selectedRows: [],
				unselectedRows: [{ srvId: 's-2', name: 'S2' }]
			},
			global: globalCfg
		})
		await nextTick()
		await serverTable.find('.k-bulk-actions button.k-btn').trigger('click')

		expect(serverAction).toHaveBeenCalledTimes(1)
		const [serverPayload, serverSelectAll] = serverAction.mock.calls[0]
		expect(serverSelectAll).toBe(true)
		expect(serverPayload).toEqual([])
		expect(serverPayload.isAllSelected).toBe(true)
		expect(serverPayload.unselectedRowKeys).toEqual(['s-2'])
	})

	describe('Keyboard Interaction', () => {
		it('focuses enabled inline bulk action buttons and blocks focus when no rows are selected', async () => {
			const actions: IKDatatableAction[] = [
				{ label: 'Export', action: vi.fn() },
				{ label: 'Delete', action: vi.fn(), type: 'danger' }
			]

			const enabledWrapper = mount(KBulkActions, {
				attachTo: document.body,
				props: {
					bulkActions: actions,
					selectedRows: [{ id: 1 }],
					selectAll: false
				}
			})

			const enabledBtn = enabledWrapper.find('.k-bulk-actions button.KButton')
			;(enabledBtn.element as HTMLButtonElement).focus()
			expect(document.activeElement).toBe(enabledBtn.element)
			await enabledBtn.trigger('keydown', { key: 'Enter' })
			await enabledBtn.trigger('keydown', { key: ' ' })
			enabledWrapper.unmount()

			const disabledWrapper = mount(KBulkActions, {
				attachTo: document.body,
				props: {
					bulkActions: actions,
					selectedRows: [],
					selectAll: false
				}
			})
			const disabledBtn = disabledWrapper.find('.k-bulk-actions button.KButton')
			expect(disabledBtn.attributes('disabled')).toBeDefined()
			;(disabledBtn.element as HTMLButtonElement).focus()
			expect(document.activeElement).not.toBe(disabledBtn.element)
			disabledWrapper.unmount()
		})

		it('supports ArrowDown/ArrowUp/Home/End/Enter keyboard selection in overflow combobox mode (>3 actions) and executes on Apply', async () => {
			const exportFn = vi.fn()
			const archiveFn = vi.fn()
			const publishFn = vi.fn()
			const deleteFn = vi.fn()
			const actions: IKDatatableAction[] = [
				{ label: 'Export', action: exportFn },
				{ label: 'Archive', action: archiveFn },
				{ label: 'Publish', action: publishFn },
				{ label: 'Delete', action: deleteFn, type: 'danger' }
			]

			const wrapper = mount(KBulkActions, {
				attachTo: document.body,
				props: {
					bulkActions: actions,
					selectedRows: [{ id: 42, name: 'Row 42' }],
					selectAll: false
				}
			})
			await flushPromises()

			const combobox = wrapper.find('[role="combobox"]')
			const applyBtn = wrapper.find('.k-bulk-actions button.KButton')
			expect(combobox.attributes('tabindex')).toBe('0')
			expect(combobox.attributes('aria-disabled')).toBe('false')
			expect(applyBtn.attributes('disabled')).toBeDefined()

			;(combobox.element as HTMLElement).focus()
			expect(document.activeElement).toBe(combobox.element)

			// Navigate options with ArrowDown, End, ArrowUp, Home, then select Archive (index 1) via Enter
			await combobox.trigger('keydown', { key: 'ArrowDown' })
			expect(combobox.attributes('aria-expanded')).toBe('true')
			expect(combobox.attributes('aria-activedescendant')).toMatch(/-opt-0$/)

			await combobox.trigger('keydown', { key: 'End' })
			expect(combobox.attributes('aria-activedescendant')).toMatch(/-opt-3$/)

			await combobox.trigger('keydown', { key: 'Home' })
			expect(combobox.attributes('aria-activedescendant')).toMatch(/-opt-0$/)

			await combobox.trigger('keydown', { key: 'ArrowDown' })
			expect(combobox.attributes('aria-activedescendant')).toMatch(/-opt-1$/)

			await combobox.trigger('keydown', { key: 'Enter' })
			expect(combobox.attributes('aria-expanded')).toBe('false')
			expect(applyBtn.attributes('disabled')).toBeUndefined()

			await applyBtn.trigger('click')
			expect(archiveFn).toHaveBeenCalledTimes(1)
			expect(archiveFn.mock.calls[0][0]).toEqual([{ id: 42, name: 'Row 42' }])
			expect(exportFn).not.toHaveBeenCalled()

			wrapper.unmount()
		})

		it('closes overflow action combobox on Escape without enabling Apply and ignores keys when no rows are selected', async () => {
			const actions: IKDatatableAction[] = [
				{ label: 'Export', action: vi.fn() },
				{ label: 'Archive', action: vi.fn() },
				{ label: 'Publish', action: vi.fn() },
				{ label: 'Delete', action: vi.fn() }
			]

			const wrapper = mount(KBulkActions, {
				props: {
					bulkActions: actions,
					selectedRows: [{ id: 1 }],
					selectAll: false
				}
			})
			await flushPromises()

			const combobox = wrapper.find('[role="combobox"]')
			const applyBtn = wrapper.find('.k-bulk-actions button.KButton')

			await combobox.trigger('keydown', { key: 'ArrowDown' })
			expect(combobox.attributes('aria-expanded')).toBe('true')

			await combobox.trigger('keydown', { key: 'Escape' })
			expect(combobox.attributes('aria-expanded')).toBe('false')
			expect(applyBtn.attributes('disabled')).toBeDefined()

			// Disabled state when selection becomes empty
			await wrapper.setProps({ selectedRows: [], selectAll: false })
			expect(combobox.attributes('aria-disabled')).toBe('true')
			expect(combobox.attributes('tabindex')).toBe('-1')
			await combobox.trigger('keydown', { key: 'ArrowDown' })
			expect(combobox.attributes('aria-expanded')).toBe('false')

			wrapper.unmount()
		})
	})
})

