import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import KDatatableDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue'
import { CFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'

describe('KDatatable Virtual Scrolling & Sticky Headers Unit Tests (TASK-002)', () => {
	const generateData = (count: number) => {
		return Array.from({ length: count }, (_, i) => ({
			id: i + 1,
			name: `User ${i + 1}`,
			email: `user${i + 1}@example.com`,
			role: i % 2 === 0 ? 'Admin' : 'Member'
		}))
	}

	it('renders traditional paginated layout with KPagination when virtualScroll is false', () => {
		const items = generateData(50)
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)

		const wrapper = mount(KDatatableDefault, {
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
				stubs: {
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KLoader: { template: '<div class="k-loader-stub" />' },
					KCheckbox: { template: '<input type="checkbox" />' },
					KTooltip: { template: '<div><slot /></div>' },
					KButton: { template: '<button><slot /></button>' },
					KIcon: { template: '<i />' },
					KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
					KPagination: { template: '<div class="k-pagination-stub" />' }
				}
			}
		})

		expect(wrapper.classes()).not.toContain('is-virtual-scroll')
		expect(wrapper.find('.k-pagination-stub').exists()).toBe(true)

		// Page size is 10, so exactly 10 rows should be rendered
		const rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBe(10)
	})

	it('activates virtual windowing and renders top/bottom spacers when virtualScroll is true with 10,000 items', () => {
		const items = generateData(10000)
		const dp = new CFlatClientDataProvider({ pageSize: 10000 })
		dp.setData(items)

		const wrapper = mount(KDatatableDefault, {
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
				stubs: {
					KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
					KLoader: { template: '<div class="k-loader-stub" />' },
					KCheckbox: { template: '<input type="checkbox" />' },
					KTooltip: { template: '<div><slot /></div>' },
					KButton: { template: '<button><slot /></button>' },
					KIcon: { template: '<i />' },
					KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
					KPagination: { template: '<div class="k-pagination-stub" />' }
				}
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

	it('supports keyboard navigation via ArrowDown/ArrowUp in virtual mode', async () => {
		const items = generateData(100)
		const dp = new CFlatClientDataProvider({ pageSize: 100 })
		dp.setData(items)

		const wrapper = mount(KDatatableDefault, {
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
				stubs: {
					KGrid: { template: '<div><slot /></div>' },
					KLoader: true,
					KCheckbox: true
				}
			}
		})

		const container = wrapper.find('.datatable-container')
		expect(container.exists()).toBe(true)

		await container.trigger('keydown', { key: 'ArrowDown' })
		const focusedRow = wrapper.find('tr.active-focus')
		expect(focusedRow.exists()).toBe(true)
	})
})
