import { describe, it, expect, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '#providers/types'
import {
	generateVirtualUsers,
	VIRTUAL_FULL_STUBS,
	VIRTUAL_MINIMAL_STUBS
} from './KDatatable.virtual.fixtures'

describe('KDatatable Virtual Scrolling & Sticky Headers Unit Tests (TASK-002)', () => {
	const originalFetch = (globalThis as any).$fetch

	afterEach(() => {
		(globalThis as any).$fetch = originalFetch
	})

	it('renders traditional paginated layout with KPagination when virtualScroll is false', () => {
		const items = generateVirtualUsers(50)
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email', 'role'],
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
				virtualScroll: false
			},
			global: {
				stubs: VIRTUAL_FULL_STUBS
			}
		})

		expect(wrapper.classes()).not.toContain('is-virtual-scroll')
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(true)

		// Page size is 10, so exactly 10 rows should be rendered
		const rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBe(10)
	})

	it('activates virtual windowing and renders top/bottom spacers when virtualScroll is true with 10,000 items', () => {
		const items = generateVirtualUsers(10000)
		const dp = new CFlatClientDataProvider({ pageSize: 10000 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email', 'role'],
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 5
			},
			global: {
				stubs: VIRTUAL_FULL_STUBS
			}
		})

		expect(wrapper.classes()).toContain('is-virtual-scroll')
		// Traditional pagination controls are hidden in virtual mode
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(false)

		// 10,000 items in dataset, but DOM should only mount ~21-25 rows!
		const dataRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(dataRows.length).toBeLessThan(35)
		expect(dataRows.length).toBeGreaterThan(15)

		// Top spacer is 0 at top, bottom spacer exists for the remaining ~9975 rows
		const topSpacer = wrapper.find('tr.k-virtual-spacer.is-top')
		expect(topSpacer.exists()).toBe(false) // 0 height, so v-if is false initially

		const bottomSpacer = wrapper.find('tr.k-virtual-spacer.is-bottom')
		expect(bottomSpacer.exists()).toBe(true)
	})

	it('activates virtual windowing with default provider pageSize (10) over 10,000 items', () => {
		const items = generateVirtualUsers(10000)
		// Default CFlatClientDataProvider has pageSize: 10, pageData.length is 10
		const dp = new CFlatClientDataProvider()
		dp.setData(items)
		expect(dp.pageData.length).toBe(10)
		expect(dp.allData.length).toBe(10000)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email', 'role'],
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 5
			},
			global: {
				stubs: VIRTUAL_FULL_STUBS
			}
		})

		expect(wrapper.classes()).toContain('is-virtual-scroll')
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(false)

		// 10,000 items in dataset, DOM should mount the virtual window (~20-25 rows)
		const dataRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(dataRows.length).toBeLessThan(35)
		expect(dataRows.length).toBeGreaterThan(15)

		// Bottom spacer must exist and be calculated from all 10,000 rows (not just the 10 pageData rows)
		const bottomSpacer = wrapper.find('tr.k-virtual-spacer.is-bottom')
		expect(bottomSpacer.exists()).toBe(true)
	})

	it('supports keyboard navigation via ArrowDown/ArrowUp in virtual mode', async () => {
		const items = generateVirtualUsers(100)
		const dp = new CFlatClientDataProvider({ pageSize: 100 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400
			},
			global: {
				stubs: VIRTUAL_MINIMAL_STUBS
			}
		})

		const container = wrapper.find('.datatable-container')
		expect(container.exists()).toBe(true)

		await container.trigger('keydown', { key: 'ArrowDown' })
		const focusedRow = wrapper.find('tr.active-focus')
		expect(focusedRow.exists()).toBe(true)
	})

	it('dynamically reflects filtering and sorting in virtual mode using rowMap / rowCount', async () => {
		const items = [
			{ id: 1, name: 'Charlie', role: 'Member' },
			{ id: 2, name: 'Alice', role: 'Admin' },
			{ id: 3, name: 'Bob', role: 'Member' },
			{ id: 4, name: 'David', role: 'Admin' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 100 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'role'],
				rowActions: [],
				bulkActions: [],
				selectedRows: [],
				selectAll: false,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400
			},
			global: {
				stubs: {
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KLoader: true,
					KCheckbox: true,
					KPagination: true
				}
			}
		})

		await wrapper.vm.$nextTick()

		// Filter for role == 'Admin' (immediate = true to bypass debounce)
		dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { role: 'Admin' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// Only Alice and David should be rendered in virtual window
		let rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer)')
		expect(rows.length).toBe(2)
		expect(rows[0].text()).toContain('Alice')
		expect(rows[1].text()).toContain('David')

		// Sort by name descending -> David, Alice (immediate = true)
		dp.setSortList([{ field: 'name', direction: 'desc' }], true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer)')
		expect(rows.length).toBe(2)
		expect(rows[0].text()).toContain('David')
		expect(rows[1].text()).toContain('Alice')
	})

	it('selects all virtual rows when selectAll is toggled in virtual mode', async () => {
		const items = Array.from({ length: 50 }, (_, i) => ({
			id: i + 1,
			name: `User ${i + 1}`
		}))
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)

		const selectedRows = ref<any[]>([])
		const selectAll = ref(false)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				bulkActions: [{ label: 'Action', action: () => {} }],
				virtualScroll: true,
				selectedRows: selectedRows.value,
				selectAll: selectAll.value,
				'onUpdate:selectedRows': (val: any[]) => {
					selectedRows.value = val
					wrapper.setProps({ selectedRows: val })
				},
				'onUpdate:selectAll': (val: boolean) => {
					selectAll.value = val
					wrapper.setProps({ selectAll: val })
				}
			},
			global: {
				stubs: {
					KGrid: { template: '<div class="k-grid"><slot /></div>' },
					KLoader: true,
					KCheckbox: {
						props: ['modelValue'],
						template: '<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" />'
					},
					KBulkActions: true,
					KPagination: true
				}
			}
		})

		await wrapper.vm.$nextTick()

		// Toggle selectAll via header checkbox
		const headerCheckbox = wrapper.find('thead th.check input[type="checkbox"]')
		await headerCheckbox.trigger('change')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// In dataset mode (virtualScroll), selectAll is a fast boolean flag without row duplication
		expect(selectAll.value).toBe(true)
		expect(selectedRows.value.length).toBe(0)
	})

	it('preserves undefined itemHeight default in KDatatableGlobal to allow preset-specific defaults (BUG-038)', async () => {
		const items = generateVirtualUsers(20)
		const dp = new CFlatClientDataProvider({ pageSize: 20 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name'],
				virtualScroll: true
				// itemHeight omitted
			},
			global: {
				stubs: VIRTUAL_MINIMAL_STUBS
			}
		})

		await wrapper.vm.$nextTick()
		expect(wrapper.props().itemHeight).toBeUndefined()
	})

	it('immediately re-renders row order and empty state when mutating dataProvider sortList or filter (BUG-044)', async () => {
		const items = [
			{ id: 1, name: 'Zebra', email: 'z@example.com' },
			{ id: 2, name: 'Apple', email: 'a@example.com' },
			{ id: 3, name: 'Mango', email: 'm@example.com' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'email'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 300
			},
			global: {
				stubs: {
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KLoader: { template: '<div class="k-loader-stub" />' },
					KCheckbox: { template: '<input type="checkbox" />' },
					KTooltip: { template: '<div><slot /></div>' },
					KPagination: true
				}
			}
		})

		await wrapper.vm.$nextTick()

		let names = wrapper.findAll('tbody tr:not(.empty-row):not(.k-virtual-spacer) td:nth-child(2)').map(td => td.text())
		expect(names).toEqual(['Zebra', 'Apple', 'Mango'])

		// Mutate sortList directly on provider instance
		dp.setSortList([{ field: 'name', direction: 'asc' }], true)
		await wrapper.vm.$nextTick()

		names = wrapper.findAll('tbody tr:not(.empty-row):not(.k-virtual-spacer) td:nth-child(2)').map(td => td.text())
		expect(names).toEqual(['Apple', 'Mango', 'Zebra'])

		// Mutate filter directly on provider instance
		dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'Apple' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()

		names = wrapper.findAll('tbody tr:not(.empty-row):not(.k-virtual-spacer) td:nth-child(2)').map(td => td.text())
		expect(names).toEqual(['Apple'])

		// Filter with no matches -> displays empty state
		dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { name: 'Nonexistent' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()

		const emptyState = wrapper.find('tr.empty-row td.empty-state')
		expect(emptyState.exists()).toBe(true)
		expect(emptyState.text().toLowerCase()).toContain('no result found for filter')
	})
})
