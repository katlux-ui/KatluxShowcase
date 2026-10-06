import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import KDatatableDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue'
import KDatatableGlobal from '../../packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.global.vue'
import { CFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '../../packages/katlux-providers/services/types'

describe('KDatatable Virtual Window State Changes (TASK-026-1-1)', () => {
	let consoleErrorSpy: any
	let consoleWarnSpy: any

	beforeEach(() => {
		consoleErrorSpy = vi.spyOn(console, 'error')
		consoleWarnSpy = vi.spyOn(console, 'warn')
	})

	afterEach(() => {
		expect(consoleErrorSpy).not.toHaveBeenCalled()
		expect(consoleWarnSpy).not.toHaveBeenCalled()
		consoleErrorSpy.mockRestore()
		consoleWarnSpy.mockRestore()
	})

	const generateData = (count: number) => {
		return Array.from({ length: count }, (_, i) => ({
			id: i + 1,
			name: `User ${String(i + 1).padStart(5, '0')}`,
			score: (i + 1) * 10,
			category: i < 30 ? 'Priority' : 'Standard'
		}))
	}

	const baseMountOptions = (dp: CFlatClientDataProvider) => ({
		props: {
			dataProvider: dp,
			visibleFields: ['id', 'name', 'score', 'category'],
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
				KGrid: { template: '<div class="k-grid"><slot /></div>' },
				KLoader: { template: '<div class="k-loader" />' },
				KCheckbox: { template: '<input type="checkbox" />' },
				KTooltip: { template: '<div><slot /></div>' },
				KButton: { template: '<button><slot /></button>' },
				KIcon: { template: '<i />' },
				KBulkActions: { template: '<div class="k-bulk-actions" />' },
				KPagination: { template: '<div class="k-pagination" />' }
			}
		}
	})

	it('scrolls deep then filters: clamps scrollTop, renders valid filtered slice, and preserves spacer geometry', async () => {
		// 10,000 rows, itemHeight: 40, viewportHeight: 400, buffer: 5
		const items = generateData(10000)
		const dp = new CFlatClientDataProvider({ pageSize: 10000 })
		dp.setData(items)

		const wrapper = mount(KDatatableDefault, baseMountOptions(dp))
		await wrapper.vm.$nextTick()

		const container = wrapper.find('.datatable-container')
		expect(container.exists()).toBe(true)

		// 1. Scroll to scrollTop = 200_000 (≈ row 5000)
		container.element.scrollTop = 200_000
		await container.trigger('scroll')
		await wrapper.vm.$nextTick()

		// Verify deep scroll position reached row ~5000
		const initialRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(initialRows.length).toBeGreaterThanOrEqual(10)
		expect(initialRows[0].text()).toContain('User 0499') // buffer 5 -> ~4995

		// 2. Apply a filter that leaves exactly 30 rows (category === 'Priority')
		dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { category: 'Priority' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// Assert A: scrollTop is clamped to max(0, 30*40 - 400) = 800
		const expectedMaxScroll = Math.max(0, 30 * 40 - 400) // 800
		expect(container.element.scrollTop).toBe(expectedMaxScroll)

		// Assert B: Rendered rows are a valid slice of the FILTERED set
		const renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows.length).toBeGreaterThan(0)
		// No blank viewport: at least ceil(400/40) = 10 rows rendered
		expect(renderedRows.length).toBeGreaterThanOrEqual(Math.ceil(400 / 40))

		// First rendered row belongs to filtered data (rawRow = 800/40 = 20; buffer 5 -> index 15 -> id 16)
		const firstRowText = renderedRows[0].text()
		expect(firstRowText).toContain('Priority')
		expect(firstRowText).toContain('User 00016')

		// Last rendered row belongs to filtered data (id 30)
		const lastRowText = renderedRows[renderedRows.length - 1].text()
		expect(lastRowText).toContain('Priority')
		expect(lastRowText).toContain('User 00030')

		// Assert C: Spacer heights obey geometry: topSpacerHeight + renderedRows * 40 + bottomSpacerHeight === 30 * 40
		const topSpacer = wrapper.find('tr.k-virtual-spacer.is-top')
		const bottomSpacer = wrapper.find('tr.k-virtual-spacer.is-bottom')
		const topH = topSpacer.exists() ? parseFloat(topSpacer.attributes('style')!.match(/--spacer-height:\s*([\d.]+)px/)![1]) : 0
		const bottomH = bottomSpacer.exists() ? parseFloat(bottomSpacer.attributes('style')!.match(/--spacer-height:\s*([\d.]+)px/)![1]) : 0

		expect(topH).toBe(15 * 40) // 600px
		expect(bottomH).toBe(0) // 0px since slice reaches the end (index 30)
		expect(topH + renderedRows.length * 40 + bottomH).toBe(30 * 40)
	})

	it('scrolls deep then sorts: renders sorted slice at same scrollTop instead of stale DOM', async () => {
		const items = generateData(10000)
		const dp = new CFlatClientDataProvider({ pageSize: 10000 })
		dp.setData(items)

		const wrapper = mount(KDatatableDefault, baseMountOptions(dp))
		await wrapper.vm.$nextTick()

		const container = wrapper.find('.datatable-container')
		container.element.scrollTop = 200_000
		await container.trigger('scroll')
		await wrapper.vm.$nextTick()

		// Before sort: ascending order at row 5000
		let rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows[0].text()).toContain('User 04996') // index 4995 -> id 4996

		// Sort descending by id
		dp.setSortList([{ field: 'id', direction: 'desc' }], true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// After sort descending: at same scrollTop (200,000, index 5000),
		// index 0 is id 10000, index 4995 is id 10000 - 4995 = 5005
		rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBeGreaterThanOrEqual(10)

		const firstSortedRowText = rows[0].text()
		const lastSortedRowText = rows[rows.length - 1].text()

		// The rendered rows MUST reflect the descending sort order
		expect(firstSortedRowText).toContain('User 05005')
		expect(lastSortedRowText).toContain('User 04985')

		// Confirm descending order across the rendered window
		const firstId = parseInt(firstSortedRowText.match(/User (\d+)/)![1], 10)
		const lastId = parseInt(lastSortedRowText.match(/User (\d+)/)![1], 10)
		expect(firstId).toBeGreaterThan(lastId)
	})

	it('replaces dataset while scrolled deep: recalculates window and renders no undefined rows without errors', async () => {
		const items = generateData(10000)
		const dp = new CFlatClientDataProvider({ pageSize: 10000 })
		dp.setData(items)

		const wrapper = mount(KDatatableDefault, baseMountOptions(dp))
		await wrapper.vm.$nextTick()

		const container = wrapper.find('.datatable-container')
		container.element.scrollTop = 200_000
		await container.trigger('scroll')
		await wrapper.vm.$nextTick()

		// Replace dataset with a shorter list of 50 items
		const newItems = Array.from({ length: 50 }, (_, i) => ({
			id: 1000 + i,
			name: `Replaced ${i + 1}`,
			score: (i + 1) * 5,
			category: 'Standard'
		}))

		dp.setData(newItems)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// Scroll top must have been clamped to maxScroll: 50*40 - 400 = 1600
		expect(container.element.scrollTop).toBe(Math.max(0, 50 * 40 - 400))

		// Check rendered rows
		const rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBeGreaterThanOrEqual(10)

		for (const row of rows) {
			const text = row.text()
			expect(text).not.toContain('undefined')
			expect(text).toContain('Replaced')
		}

		// Ensure spacers match 50 items total
		const topSpacer = wrapper.find('tr.k-virtual-spacer.is-top')
		const bottomSpacer = wrapper.find('tr.k-virtual-spacer.is-bottom')
		const topH = topSpacer.exists() ? parseFloat(topSpacer.attributes('style')!.match(/--spacer-height:\s*([\d.]+)px/)![1]) : 0
		const bottomH = bottomSpacer.exists() ? parseFloat(bottomSpacer.attributes('style')!.match(/--spacer-height:\s*([\d.]+)px/)![1]) : 0

		expect(topH + rows.length * 40 + bottomH).toBe(50 * 40)
	})

	it('functions identically when mounted via KDatatableGlobal wrapper', async () => {
		const items = generateData(10000)
		const dp = new CFlatClientDataProvider({ pageSize: 10000 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['id', 'name', 'score', 'category'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 5
			},
			global: {
				stubs: {
					KGrid: { template: '<div class="k-grid"><slot /></div>' },
					KLoader: { template: '<div class="k-loader" />' },
					KCheckbox: { template: '<input type="checkbox" />' },
					KTooltip: { template: '<div><slot /></div>' },
					KButton: { template: '<button><slot /></button>' },
					KIcon: { template: '<i />' },
					KBulkActions: { template: '<div class="k-bulk-actions" />' },
					KPagination: { template: '<div class="k-pagination" />' }
				}
			}
		})
		await wrapper.vm.$nextTick()

		const container = wrapper.find('.datatable-container')
		expect(container.exists()).toBe(true)

		container.element.scrollTop = 200_000
		await container.trigger('scroll')
		await wrapper.vm.$nextTick()

		dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { category: 'Priority' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(container.element.scrollTop).toBe(Math.max(0, 30 * 40 - 400))
		const renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows.length).toBeGreaterThanOrEqual(10)
		expect(renderedRows[0].text()).toContain('Priority')
	})
})
