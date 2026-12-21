import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { h } from 'vue'
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KModernDatatable from '#preset-modern/components/KDatatable/KDatatable.vue'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'

describe('Modern Preset KDatatable Component (packages/katlux-preset-modern)', () => {
	const origUseAppConfig = (globalThis as any).useAppConfig

	beforeEach(() => {
		registerPresetComponents('modern', {
			'./components/KDatatable/KDatatable.vue': KModernDatatable
		})
		;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'modern' } })
	})

	afterEach(() => {
		;(globalThis as any).useAppConfig = origUseAppConfig
		clearPresetComponentCache()
	})
	const defaultStubs = {
		KCheckbox: {
			props: ['modelValue', 'value'],
			template: '<input type="checkbox" :checked="modelValue" />'
		},
		KPagination: {
			template: '<div class="k-pagination-stub"></div>'
		},
		KButton: {
			props: ['type', 'iconOnly'],
			template: '<button class="k-button-stub"><slot name="icon" /><slot /></button>'
		},
		KTooltip: {
			props: ['text', 'disabled'],
			template: '<div class="k-tooltip-stub" :data-text="text"><slot /></div>'
		},
		KIcon: {
			props: ['iconname'],
			template: '<span class="k-icon-stub"></span>'
		},
		KBulkActions: {
			props: ['bulkActions', 'selectedRows', 'selectAll'],
			template: '<div class="k-bulk-actions-stub"></div>'
		}
	}

	it('should render table rows correctly with CFlatClientDataProvider', async () => {
		const sampleData = [
			{ id: 1, name: 'Alpha Item', email: 'alpha@example.com' },
			{ id: 2, name: 'Beta Item', email: 'beta@example.com' }
		]
		const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
		dataProvider.setData(sampleData)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name', 'email']
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()

		expect(wrapper.find('table[role="grid"]').exists()).toBe(true)
		expect(wrapper.text()).toContain('Alpha Item')
		expect(wrapper.text()).toContain('Beta Item')
		expect(wrapper.text()).toContain('alpha@example.com')
		expect(wrapper.text()).toContain('beta@example.com')
	})

	it('should display loading overlay when provider loading or initialLoad is active', async () => {
		const dataProvider = new CFlatClientDataProvider()
		dataProvider.loading = true
		dataProvider.notify()

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name']
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()
		expect(wrapper.find('.loading-overlay').exists()).toBe(true)
		expect(wrapper.find('table').attributes('aria-busy')).toBe('true')

		// Data arrives
		dataProvider.loading = false
		dataProvider.setData([{ id: 1, name: 'Finished Loading' }])
		await wrapper.vm.$nextTick()

		expect(wrapper.find('.loading-overlay').exists()).toBe(false)
		expect(wrapper.find('table').attributes('aria-busy')).toBe('false')
		expect(wrapper.text()).toContain('Finished Loading')
	})

	it('should conditionally render row actions based on rowAction.visible', async () => {
		const sampleData = [
			{ id: 1, name: 'Odd Row' },
			{ id: 2, name: 'Even Row' }
		]
		const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
		dataProvider.setData(sampleData)

		const editActionFn = vi.fn()
		const deleteActionFn = vi.fn()

		const rowActions = [
			{
				label: 'Edit',
				icon: 'edit',
				action: editActionFn
			},
			{
				label: 'Delete',
				icon: 'trash',
				visible: (row: any) => row.id % 2 === 0, // Only visible on even row
				action: deleteActionFn
			}
		]

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name'],
				rowActions
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()

		// Row 1 (odd): should have only 1 action (Edit)
		const rows = wrapper.findAll('tbody tr:not(.empty-row)')
		expect(rows.length).toBe(2)

		const row1Actions = rows[0].findAll('.k-tooltip-stub')
		expect(row1Actions.length).toBe(1)
		expect(row1Actions[0].attributes('data-text')).toBe('Edit')

		// Row 2 (even): should have 2 actions (Edit and Delete)
		const row2Actions = rows[1].findAll('.k-tooltip-stub')
		expect(row2Actions.length).toBe(2)
		expect(row2Actions[0].attributes('data-text')).toBe('Edit')
		expect(row2Actions[1].attributes('data-text')).toBe('Delete')
	})

	it('should mark rows as selected matching idKey even if object references differ', async () => {
		const sampleData = [
			{ id: 10, name: 'Selected Row' },
			{ id: 20, name: 'Unselected Row' }
		]
		const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
		dataProvider.setData(sampleData)

		// Pass a copy of the object (different reference, same ID)
		const selectedRows = [{ id: 10, name: 'Selected Row Copy' }]

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name'],
				selectedRows,
				bulkActions: [{ label: 'Bulk Delete', action: vi.fn() }]
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()

		const rows = wrapper.findAll('tbody tr:not(.empty-row)')
		expect(rows[0].classes()).toContain('selected')
		expect(rows[1].classes()).not.toContain('selected')
	})

	it('should render custom column headers, column widths, and slots', async () => {
		const sampleData = [{ id: 1, name: 'Custom Item' }]
		const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
		dataProvider.setData(sampleData)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name'],
				columnHeaders: { name: 'Full Name' },
				columnWidths: { name: '250px' },
				cellSlots: {
					'cell-name': (props: any) => h('span', { class: 'custom-name-slot' }, `Custom: ${props.value}`)
				}
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()

		// Column Header assertion
		const thName = wrapper.find('th[data-field="name"]')
		expect(thName.text()).toBe('Full Name')
		expect(thName.attributes('style')).toContain('width: 250px')

		// Custom slot assertion
		expect(wrapper.find('.custom-name-slot').text()).toBe('Custom: Custom Item')
	})

	it('should display emptyStateText and emptyFilterStateText correctly', async () => {
		const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
		dataProvider.setData([])

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name'],
				emptyStateText: 'Custom empty data message',
				emptyFilterStateText: 'Custom filter not found message'
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()
		expect(wrapper.find('.empty-state').text()).toContain('Custom empty data message')

		// Active filter with empty results
		dataProvider.setFilter({
			operator: EDataFilterOperator.In,
			field: { name: 'nonexistent' },
			active: true
		})
		dataProvider.loadPageData()
		await wrapper.vm.$nextTick()

		expect(wrapper.find('.empty-state').text()).toContain('Custom filter not found message')
	})

	it('should toggle bulk actions header when rows are selected', async () => {
		const sampleData = [
			{ id: 1, name: 'Item 1' },
			{ id: 2, name: 'Item 2' }
		]
		const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
		dataProvider.setData(sampleData)

		const bulkActions = [
			{ label: 'Delete Selected', action: vi.fn() }
		]

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name'],
				bulkActions,
				selectedRows: []
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()

		// When 0 items selected, header should not appear
		expect(wrapper.find('.header').exists()).toBe(false)

		// When item is selected, header should appear with selected count and bulk actions
		await wrapper.setProps({ selectedRows: [sampleData[0]] })
		await wrapper.vm.$nextTick()

		expect(wrapper.find('.header').exists()).toBe(true)
		expect(wrapper.find('.selected-count').text()).toContain('1 items selected')
		expect(wrapper.find('.k-bulk-actions-stub').exists()).toBe(true)
	})

	it('activates virtual scrolling with sticky headers and top/bottom spacer rows', async () => {
		const sampleData = Array.from({ length: 500 }, (_, i) => ({ id: i + 1, name: `Modern Item ${i + 1}` }))
		const dataProvider = new CFlatClientDataProvider({ pageSize: 500 })
		dataProvider.setData(sampleData)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name'],
				virtualScroll: true,
				itemHeight: 50,
				viewportHeight: 500
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()

		expect(wrapper.classes()).toContain('is-virtual-scroll')
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(false)

		// 500 items, but DOM mounts only a fraction (~21 rows)
		const rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBeLessThan(35)
		expect(rows.length).toBeGreaterThan(15)

		// Bottom spacer exists for remaining items
		expect(wrapper.find('tr.k-virtual-spacer.is-bottom').exists()).toBe(true)
	})

	it('activates virtual scrolling with default provider pageSize (10) over 10,000 items in modern preset', async () => {
		const sampleData = Array.from({ length: 10000 }, (_, i) => ({ id: i + 1, name: `Modern Item ${i + 1}` }))
		const dataProvider = new CFlatClientDataProvider()
		dataProvider.setData(sampleData)
		expect(dataProvider.pageData.length).toBe(10)
		expect(dataProvider.allData.length).toBe(10000)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name'],
				virtualScroll: true,
				itemHeight: 50,
				viewportHeight: 500
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()

		expect(wrapper.classes()).toContain('is-virtual-scroll')
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(false)

		// 10,000 items, DOM mounts virtual window slice (~21 rows)
		const rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBeLessThan(35)
		expect(rows.length).toBeGreaterThan(15)

		// Bottom spacer must exist and be computed from all 10,000 items
		expect(wrapper.find('tr.k-virtual-spacer.is-bottom').exists()).toBe(true)
	})

	it('mounts in virtual mode without explicit itemHeight and syncs spacer calculations with modern preset row height (BUG-038)', async () => {
		const sampleData = Array.from({ length: 500 }, (_, i) => ({ id: i + 1, name: `Modern Item ${i + 1}` }))
		const dataProvider = new CFlatClientDataProvider({ pageSize: 500 })
		dataProvider.setData(sampleData)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name'],
				virtualScroll: true,
				// NOTE: itemHeight is omitted to test preset-aware default resolution
				viewportHeight: 500
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()

		// Verify root CSS variables pin the modern row height to 50px
		const rootStyle = wrapper.attributes('style') || ''
		expect(rootStyle).toContain('--k-datatable-row-height: 50px')
		expect(rootStyle).toContain('--virtual-item-height: 50px')

		// Verify rows are rendered in virtual slice
		const rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBeGreaterThan(0)
		expect(rows.length).toBeLessThan(500)

		// Verify bottom spacer exists and its height is exactly computed using 50px per unrendered item
		const bottomSpacer = wrapper.find('tr.k-virtual-spacer.is-bottom')
		expect(bottomSpacer.exists()).toBe(true)
		const spacerStyle = bottomSpacer.attributes('style') || ''
		const spacerHeightMatch = spacerStyle.match(/--spacer-height:\s*([\d.]+)px/)
		expect(spacerHeightMatch).not.toBeNull()
		const spacerHeight = parseFloat(spacerHeightMatch![1])

		const unrenderedCount = 500 - rows.length
		expect(spacerHeight).toBe(unrenderedCount * 50)
		// Crucially, must not desync to 40px or 56px
		expect(spacerHeight).not.toBe(unrenderedCount * 40)
		expect(spacerHeight).not.toBe(unrenderedCount * 56)
	})

	it('immediately re-renders row order when mutating dataProvider.sortList without UI interaction (BUG-044)', async () => {
		const sampleData = [
			{ id: 1, name: 'Zebra', email: 'z@example.com' },
			{ id: 2, name: 'Apple', email: 'a@example.com' },
			{ id: 3, name: 'Mango', email: 'm@example.com' }
		]
		const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
		dataProvider.setData(sampleData)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name', 'email']
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()

		let names = wrapper.findAll('tbody tr:not(.empty-row) td:nth-child(2)').map(td => td.text())
		expect(names).toEqual(['Zebra', 'Apple', 'Mango'])

		// Mutate sortList on provider instance directly
		dataProvider.setSortList([{ field: 'name', direction: 'asc' }], true)
		await wrapper.vm.$nextTick()

		names = wrapper.findAll('tbody tr:not(.empty-row) td:nth-child(2)').map(td => td.text())
		expect(names).toEqual(['Apple', 'Mango', 'Zebra'])

		// Mutate sortList descending
		dataProvider.setSortList([{ field: 'name', direction: 'desc' }], true)
		await wrapper.vm.$nextTick()

		names = wrapper.findAll('tbody tr:not(.empty-row) td:nth-child(2)').map(td => td.text())
		expect(names).toEqual(['Zebra', 'Mango', 'Apple'])
	})

	it('immediately updates header text and rows when mutating dataProvider.filter without UI interaction (BUG-044)', async () => {
		const sampleData = [
			{ id: 1, name: 'Alpha', email: 'alpha@example.com' },
			{ id: 2, name: 'Beta', email: 'beta@example.com' },
			{ id: 3, name: 'Gamma', email: 'gamma@example.com' }
		]
		const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
		dataProvider.setData(sampleData)

		const bulkActions = [{ action: vi.fn(), label: 'Delete' }]

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				visibleFields: ['id', 'name', 'email'],
				bulkActions,
				selectAll: true,
				'onUpdate:selectAll': (val: boolean) => {
					wrapper.setProps({ selectAll: val })
				}
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()

		// When unfiltered with selectAll, header says "3 items selected"
		expect(wrapper.find('.selected-count').text()).toBe('3 items selected')

		// Mutate filter on provider directly -> resets selectAll per filter boundary invariant and filters rows immediately
		dataProvider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'Alpha' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(wrapper.find('.header').exists()).toBe(false)

		// Re-enabling selectAll after filter reflects the filtered count (1 item)
		await wrapper.setProps({ selectAll: true })
		await wrapper.vm.$nextTick()
		expect(wrapper.find('.selected-count').text()).toBe('1 items selected')

		// Rows are immediately filtered
		const rows = wrapper.findAll('tbody tr:not(.empty-row)')
		expect(rows.length).toBe(1)
		expect(rows[0].text()).toContain('Alpha')

		// Mutate filter with no matches -> displays empty state immediately
		dataProvider.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'Nonexistent' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()

		const emptyState = wrapper.find('tr.empty-row td.empty-state')
		expect(emptyState.exists()).toBe(true)
		expect(emptyState.text().toLowerCase()).toBe('no result found for filter')
	})

	it('renders KBulkActions in top header when rows are selected', async () => {
		const sampleData = [{ id: 1, name: 'Item 1' }]
		const dataProvider = new CFlatClientDataProvider()
		dataProvider.setData(sampleData)

		const bulkActions = [
			{ label: 'Bulk Delete', action: vi.fn() }
		]

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				bulkActions,
				selectedRows: [sampleData[0]]
			},
			global: {
				stubs: defaultStubs
			}
		})

		await wrapper.vm.$nextTick()

		const header = wrapper.find('.header')
		expect(header.exists()).toBe(true)
		const bulkActionsStub = header.find('.k-bulk-actions-stub')
		expect(bulkActionsStub.exists()).toBe(true)
	})

	it('emits update:currentPage and update:pageSize when pagination triggers update and binds KPagination in controlled mode', async () => {
		const sampleData = [{ id: 1, name: 'Item 1' }]
		const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
		dataProvider.setData(sampleData)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider,
				virtualScroll: false
			},
			global: {
				stubs: {
					...defaultStubs,
					KPagination: {
						props: ['currentPage', 'pageSize', 'totalItems', 'dataProvider'],
						emits: ['update:currentPage', 'update:pageSize'],
						template: '<div class="k-pagination-stub" :data-has-dp="String(Boolean(dataProvider))" :data-page="currentPage" :data-size="pageSize" :data-total="totalItems" @click="$emit(\'update:currentPage\', 2); $emit(\'update:pageSize\', 25)"></div>'
					}
				}
			}
		})

		await wrapper.vm.$nextTick()

		const pagination = wrapper.find('.k-pagination-stub')
		expect(pagination.exists()).toBe(true)
		expect(pagination.attributes('data-has-dp')).toBe('false')
		expect(pagination.attributes('data-page')).toBe('1')
		expect(pagination.attributes('data-size')).toBe('10')
		expect(pagination.attributes('data-total')).toBe('1')
		await pagination.trigger('click')

		expect(wrapper.emitted('update:currentPage')).toBeTruthy()
		expect(wrapper.emitted('update:currentPage')![0]).toEqual([2])
		expect(wrapper.emitted('update:pageSize')).toBeTruthy()
		expect(wrapper.emitted('update:pageSize')![0]).toEqual([25])
	})
})

