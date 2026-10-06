import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import KDatatableDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue'
import KDatatableModern from '../../packages/katlux-preset-modern/src/runtime/components/KDatatable/KDatatable.vue'
import KCheckboxDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KCheckbox/KCheckbox.vue'
import KCheckboxModern from '../../packages/katlux-preset-modern/src/runtime/components/KCheckbox/KCheckbox.vue'
import { CFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '../../packages/katlux-providers/services/types'

describe('KDatatable Virtual Mode Selection & Indeterminate State (TASK-026-1-3)', () => {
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
			name: `User ${i + 1}`,
			category: i < 12 ? 'Special' : 'Standard'
		}))
	}

	const defaultStubs = {
		KGrid: { template: '<div class="k-grid"><slot /></div>' },
		KLoader: { template: '<div class="k-loader" />' },
		KTooltip: { template: '<div><slot /></div>' },
		KButton: { template: '<button><slot /></button>' },
		KIcon: { template: '<i />' },
		KBulkActions: { template: '<div class="k-bulk-actions" />' },
		KPagination: { template: '<div class="k-pagination" />' }
	}

	it('header select-all + filter: selects only filtered records and shows indeterminate state on filter clear', async () => {
		// 50 rows total, with 12 'Special' and 38 'Standard'
		const items = generateData(50)
		const dp = new CFlatClientDataProvider({ pageSize: 50 })
		dp.setData(items)

		// Create reactive test harness with real KDatatableDefault and real KCheckboxDefault
		const Harness = defineComponent({
			components: {
				KDatatable: KDatatableDefault,
				KCheckbox: KCheckboxDefault
			},
			setup() {
				const selectedRows = ref<any[]>([])
				const selectAll = ref(false)
				return { selectedRows, selectAll, dp }
			},
			template: `
				<KDatatable
					:dataProvider="dp"
					:visibleFields="['id', 'name', 'category']"
					:rowActions="[]"
					:bulkActions="[{ label: 'Delete', action: () => {} }]"
					v-model:selectedRows="selectedRows"
					v-model:selectAll="selectAll"
					:virtualScroll="true"
					:itemHeight="40"
					:viewportHeight="400"
					:buffer="5"
				/>
			`
		})

		const wrapper = mount(Harness, {
			global: {
				components: {
					KCheckbox: KCheckboxDefault
				},
				stubs: defaultStubs
			}
		})
		await wrapper.vm.$nextTick()

		// 1. Apply filter leaving exactly 12 items (category == 'Special')
		dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { category: 'Special' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		const headerTh = wrapper.find('thead th.check')
		expect(headerTh.exists()).toBe(true)
		const headerCheckboxLabel = headerTh.find('label.KCheckbox')
		const headerInput = headerTh.find('input[type="checkbox"]')

		// Initially unchecked
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('false')
		expect((headerInput.element as HTMLInputElement).checked).toBe(false)

		// 2. Click the real header checkbox
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// Exactly 12 records selected (not 50, not just visible window)
		expect(wrapper.vm.selectedRows.length).toBe(12)
		expect(wrapper.vm.selectedRows.every(r => r.category === 'Special')).toBe(true)

		// Header is fully checked for the active filtered set
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('true')
		expect((headerInput.element as HTMLInputElement).checked).toBe(true)
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(false)

		// 3. Clear the filter
		dp.setFilter(null, true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// Total items is 50, and 12 items remain selected
		expect(wrapper.vm.selectedRows.length).toBe(12)

		// Header checkbox MUST transition to INDETERMINATE state
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('mixed')
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(true)
	})

	it('header select-all + scroll: newly rendered rows remain checked and single deselection triggers indeterminate', async () => {
		const items = Array.from({ length: 100 }, (_, i) => ({
			id: i + 1,
			name: `User ${i + 1}`,
			category: 'Standard'
		}))
		const dp = new CFlatClientDataProvider({ pageSize: 100 })
		dp.setData(items)

		const Harness = defineComponent({
			components: {
				KDatatable: KDatatableDefault,
				KCheckbox: KCheckboxDefault
			},
			setup() {
				const selectedRows = ref<any[]>([])
				const selectAll = ref(false)
				return { selectedRows, selectAll, dp }
			},
			template: `
				<KDatatable
					:dataProvider="dp"
					:visibleFields="['id', 'name']"
					:rowActions="[]"
					:bulkActions="[{ label: 'Delete', action: () => {} }]"
					v-model:selectedRows="selectedRows"
					v-model:selectAll="selectAll"
					:virtualScroll="true"
					:itemHeight="40"
					:viewportHeight="400"
					:buffer="2"
				/>
			`
		})

		const wrapper = mount(Harness, {
			global: {
				components: {
					KCheckbox: KCheckboxDefault
				},
				stubs: defaultStubs
			}
		})
		await wrapper.vm.$nextTick()

		const headerTh = wrapper.find('thead th.check')
		const headerCheckboxLabel = headerTh.find('label.KCheckbox')
		const headerInput = headerTh.find('input[type="checkbox"]')

		// 1. Select all unfiltered items via header checkbox
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.selectAll).toBe(true)
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('true')

		// 2. Scroll to the end of the virtual list (scrollTop = 100 * 40 - 400 = 3600)
		const container = wrapper.find('.datatable-container')
		container.element.scrollTop = 3600
		await container.trigger('scroll')
		await wrapper.vm.$nextTick()

		// Verify every newly rendered row checkbox at the bottom is checked
		const rowInputs = wrapper.findAll('tbody tr:not(.k-virtual-spacer) td.check input[type="checkbox"]')
		expect(rowInputs.length).toBeGreaterThanOrEqual(10)
		for (const input of rowInputs) {
			expect((input.element as HTMLInputElement).checked).toBe(true)
		}

		// 3. Deselect one row (the last rendered row)
		const lastRowInput = rowInputs[rowInputs.length - 1]
		await lastRowInput.trigger('change')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// 99 items selected
		expect(wrapper.vm.selectedRows.length).toBe(99)
		expect(wrapper.vm.selectAll).toBe(false)

		// Header checkbox MUST transition to indeterminate (aria-checked="mixed")
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('mixed')
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(true)

		// 4. Re-check the deselected row
		await lastRowInput.trigger('change')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// All 100 items selected again -> header restores checked state (aria-checked="true")
		expect(wrapper.vm.selectedRows.length).toBe(100)
		expect(wrapper.vm.selectAll).toBe(true)
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('true')
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(false)
		expect((headerInput.element as HTMLInputElement).checked).toBe(true)
	})

	it('verifies modern preset parity for real checkbox indeterminate states', async () => {
		const items = generateData(50)
		const dp = new CFlatClientDataProvider({ pageSize: 50 })
		dp.setData(items)

		const Harness = defineComponent({
			components: {
				KDatatable: KDatatableModern,
				KCheckbox: KCheckboxModern
			},
			setup() {
				const selectedRows = ref<any[]>([])
				const selectAll = ref(false)
				return { selectedRows, selectAll, dp }
			},
			template: `
				<KDatatable
					:dataProvider="dp"
					:visibleFields="['id', 'name', 'category']"
					:rowActions="[]"
					:bulkActions="[{ label: 'Export', action: () => {} }]"
					v-model:selectedRows="selectedRows"
					v-model:selectAll="selectAll"
					:virtualScroll="true"
					:itemHeight="50"
					:viewportHeight="500"
				/>
			`
		})

		const wrapper = mount(Harness, {
			global: {
				components: {
					KCheckbox: KCheckboxModern
				},
				stubs: defaultStubs
			}
		})
		await wrapper.vm.$nextTick()

		// Apply filter leaving 12 rows
		dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { category: 'Special' },
			active: true
		}, true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		const headerTh = wrapper.find('thead th.check-cell')
		const headerCheckboxLabel = headerTh.find('label.KCheckbox')
		const headerInput = headerTh.find('input[type="checkbox"]')

		// Select all 12 filtered rows
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.selectedRows.length).toBe(12)
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('true')

		// Clear filter
		dp.setFilter(null, true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// Modern header checkbox transitions to indeterminate state
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('mixed')
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(true)
	})
})
