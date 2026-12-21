import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KDatatableModern from '#preset-modern/components/KDatatable/KDatatable.vue'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'

describe('KDatatable Virtual Mode — Viewport Resize & Keyboard Nav (TASK-026-1-4)', () => {
	let consoleErrorSpy: any
	let consoleWarnSpy: any
	const origUseAppConfig = (globalThis as any).useAppConfig

	beforeEach(() => {
		consoleErrorSpy = vi.spyOn(console, 'error')
		consoleWarnSpy = vi.spyOn(console, 'warn')
	})

	afterEach(() => {
		;(globalThis as any).useAppConfig = origUseAppConfig
		clearPresetComponentCache()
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

	const baseMountOptions = (dp: CFlatClientDataProvider, overrides: Record<string, any> = {}) => ({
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
			buffer: 5,
			...overrides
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

	describe('Dynamic Viewport Resize', () => {
		it('default preset: dynamically updating viewportHeight from 400 to 800 doubles visible row capacity', async () => {
			const items = generateData(10000)
			const dp = new CFlatClientDataProvider({ pageSize: 10000 })
			dp.setData(items)

			const wrapper = mount(KDatatableGlobal, baseMountOptions(dp, {
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 5
			}))
			await wrapper.vm.$nextTick()

			// Initial: viewportHeight = 400, itemHeight = 40 => 10 in-view rows + 2*5 buffer + 1 = 21 rows
			const initialRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
			expect(initialRows.length).toBe(21)

			// Dynamically update viewportHeight to 800
			await wrapper.setProps({ viewportHeight: 800 })
			await wrapper.vm.$nextTick()

			// Resized: viewportHeight = 800, itemHeight = 40 => 20 in-view rows (doubled) + 2*5 buffer + 1 = 31 rows
			const resizedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
			expect(resizedRows.length).toBe(31)

			// Shrink back to 400
			await wrapper.setProps({ viewportHeight: 400 })
			await wrapper.vm.$nextTick()

			const shrunkenRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
			expect(shrunkenRows.length).toBe(21)
		})

		it('modern preset: dynamically updating viewportHeight from 400 to 800 doubles in-view row capacity', async () => {
			const items = generateData(10000)
			const dp = new CFlatClientDataProvider({ pageSize: 10000 })
			dp.setData(items)

			registerPresetComponents('modern', {
				'./components/KDatatable/KDatatable.vue': KDatatableModern
			})
			;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'modern' } })

			const wrapper = mount(KDatatableGlobal, baseMountOptions(dp, {
				itemHeight: 50,
				viewportHeight: 400,
				buffer: 5
			}))
			await wrapper.vm.$nextTick()

			// Initial: 400 / 50 = 8 in-view rows + 10 buffer + 1 = 19 rows
			const initialRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
			expect(initialRows.length).toBe(19)

			// Resize to 800: 800 / 50 = 16 in-view rows + 10 buffer + 1 = 27 rows
			await wrapper.setProps({ viewportHeight: 800 })
			await wrapper.vm.$nextTick()

			const resizedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
			expect(resizedRows.length).toBe(27)
		})
	})

	describe('In-Window Keyboard Navigation After Deep Scroll', () => {
		it('default preset: navigating after deep scroll keeps focus within visible viewport slice rather than jumping to row 0', async () => {
			const items = generateData(10000)
			const dp = new CFlatClientDataProvider({ pageSize: 10000 })
			dp.setData(items)

			const wrapper = mount(KDatatableGlobal, baseMountOptions(dp, {
				itemHeight: 40,
				viewportHeight: 400,
				buffer: 5
			}))
			await wrapper.vm.$nextTick()

			const container = wrapper.find('.datatable-container')
			expect(container.exists()).toBe(true)

			// 1. Scroll container deeply to scrollTop = 200,000 (row 5,000)
			container.element.scrollTop = 200_000
			await container.trigger('scroll')
			await wrapper.vm.$nextTick()

			// Verify visible slice covers row 5,000
			const rowsAfterScroll = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
			expect(rowsAfterScroll.length).toBeGreaterThanOrEqual(10)
			// Buffer 5 puts start around 4995; row 5000 is present
			const hasRow5000 = rowsAfterScroll.some(r => r.text().includes('User 05001'))
			expect(hasRow5000).toBe(true)

			// 2. Press ArrowDown after scroll: should focus first visible in-view row (5,000) instead of jumping to row 0
			await container.trigger('keydown', { key: 'ArrowDown' })
			await wrapper.vm.$nextTick()

			const activeFocusRow1 = wrapper.find('tbody tr.active-focus')
			expect(activeFocusRow1.exists()).toBe(true)
			expect(activeFocusRow1.text()).toContain('User 05001') // index 5000
			expect(activeFocusRow1.text()).not.toContain('User 00001') // MUST NOT jump to row 0!

			// 3. Press ArrowDown again: moves to row 5,001
			await container.trigger('keydown', { key: 'ArrowDown' })
			await wrapper.vm.$nextTick()

			const activeFocusRow2 = wrapper.find('tbody tr.active-focus')
			expect(activeFocusRow2.exists()).toBe(true)
			expect(activeFocusRow2.text()).toContain('User 05002') // index 5001

			// 4. Press ArrowUp: moves back to row 5,000
			await container.trigger('keydown', { key: 'ArrowUp' })
			await wrapper.vm.$nextTick()

			const activeFocusRow3 = wrapper.find('tbody tr.active-focus')
			expect(activeFocusRow3.exists()).toBe(true)
			expect(activeFocusRow3.text()).toContain('User 05001') // index 5000

			// 5. Press PageDown: advances by 10 rows (viewport step) to row 5,010
			await container.trigger('keydown', { key: 'PageDown' })
			await wrapper.vm.$nextTick()

			const activeFocusRow4 = wrapper.find('tbody tr.active-focus')
			expect(activeFocusRow4.exists()).toBe(true)
			expect(activeFocusRow4.text()).toContain('User 05011') // index 5010

			// 6. Press PageUp: advances back by 10 rows to row 5,000
			await container.trigger('keydown', { key: 'PageUp' })
			await wrapper.vm.$nextTick()

			const activeFocusRow5 = wrapper.find('tbody tr.active-focus')
			expect(activeFocusRow5.exists()).toBe(true)
			expect(activeFocusRow5.text()).toContain('User 05001') // index 5000

			// 7. Explicit Home/End navigation still works
			await container.trigger('keydown', { key: 'Home' })
			await wrapper.vm.$nextTick()
			// Calling Home triggers scrollToIndex(0)
			expect(container.element.scrollTop).toBe(0)

			await container.trigger('keydown', { key: 'End' })
			await wrapper.vm.$nextTick()
			// Calling End triggers scrollToIndex(9999)
			expect(container.element.scrollTop).toBeGreaterThan(0)
		})

		it('modern preset: navigating after deep scroll keeps focus within visible viewport slice rather than jumping to row 0', async () => {
			const items = generateData(10000)
			const dp = new CFlatClientDataProvider({ pageSize: 10000 })
			dp.setData(items)

			registerPresetComponents('modern', {
				'./components/KDatatable/KDatatable.vue': KDatatableModern
			})
			;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'modern' } })

			const wrapper = mount(KDatatableGlobal, baseMountOptions(dp, {
				itemHeight: 50,
				viewportHeight: 500,
				buffer: 5
			}))
			await wrapper.vm.$nextTick()

			const container = wrapper.find('.k-datatable-wrapper')
			expect(container.exists()).toBe(true)

			// Scroll deeply to scrollTop = 250,000 (row 5,000)
			container.element.scrollTop = 250_000
			await container.trigger('scroll')
			await wrapper.vm.$nextTick()

			// Press ArrowDown
			await container.trigger('keydown', { key: 'ArrowDown' })
			await wrapper.vm.$nextTick()

			const activeFocusRow1 = wrapper.find('tbody tr.active-focus')
			expect(activeFocusRow1.exists()).toBe(true)
			expect(activeFocusRow1.text()).toContain('User 05001') // index 5000
			expect(activeFocusRow1.text()).not.toContain('User 00001')

			// Press ArrowDown again -> 5,001
			await container.trigger('keydown', { key: 'ArrowDown' })
			await wrapper.vm.$nextTick()

			const activeFocusRow2 = wrapper.find('tbody tr.active-focus')
			expect(activeFocusRow2.exists()).toBe(true)
			expect(activeFocusRow2.text()).toContain('User 05002')

			// Press ArrowUp -> 5,000
			await container.trigger('keydown', { key: 'ArrowUp' })
			await wrapper.vm.$nextTick()

			const activeFocusRow3 = wrapper.find('tbody tr.active-focus')
			expect(activeFocusRow3.exists()).toBe(true)
			expect(activeFocusRow3.text()).toContain('User 05001')
		})
	})
})
