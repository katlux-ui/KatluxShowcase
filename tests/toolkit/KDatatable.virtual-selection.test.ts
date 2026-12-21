import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KDatatableModern from '#preset-modern/components/KDatatable/KDatatable.vue'
import KCheckboxDefault from '#toolkit/presets/default/components/KCheckbox/KCheckbox.vue'
import KCheckboxModern from '#preset-modern/components/KCheckbox/KCheckbox.vue'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '#providers/types'

describe('KDatatable Virtual Mode Selection & Indeterminate State (TASK-026-1-3)', () => {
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

	it('header select-all + filter: selects dataset via boolean flag and maintains checked state', async () => {
		// 50 rows total, with 12 'Special' and 38 'Standard'
		const items = generateData(50)
		const dp = new CFlatClientDataProvider({ pageSize: 50 })
		dp.setData(items)

		// Create reactive test harness with real KDatatableDefault and real KCheckboxDefault
		const Harness = defineComponent({
			components: {
				KDatatable: KDatatableGlobal,
				KCheckbox: KCheckboxDefault
			},
			setup() {
				const selectedRows = ref<any[]>([])
				const selectAll = ref(false)
				const unselectedRows = ref<any[]>([])
				return { selectedRows, selectAll, unselectedRows, dp }
			},
			template: `
				<KDatatable
					:dataProvider="dp"
					:visibleFields="['id', 'name', 'category']"
					:rowActions="[]"
					:bulkActions="[{ label: 'Delete', action: () => {} }]"
					v-model:selectedRows="selectedRows"
					v-model:selectAll="selectAll"
					v-model:unselectedRows="unselectedRows"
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

		// Dataset mode sets selectAll flag without copying rows
		expect(wrapper.vm.selectAll).toBe(true)
		expect(wrapper.vm.unselectedRows.length).toBe(0)

		// Header is fully checked for the active filtered set
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('true')
		expect((headerInput.element as HTMLInputElement).checked).toBe(true)
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(false)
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
				KDatatable: KDatatableGlobal,
				KCheckbox: KCheckboxDefault
			},
			setup() {
				const selectedRows = ref<any[]>([])
				const selectAll = ref(false)
				const unselectedRows = ref<any[]>([])
				return { selectedRows, selectAll, unselectedRows, dp }
			},
			template: `
				<KDatatable
					:dataProvider="dp"
					:visibleFields="['id', 'name']"
					:rowActions="[]"
					:bulkActions="[{ label: 'Delete', action: () => {} }]"
					v-model:selectedRows="selectedRows"
					v-model:selectAll="selectAll"
					v-model:unselectedRows="unselectedRows"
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

		// 1 item tracked in unselectedRows, selectAll remains true
		expect(wrapper.vm.unselectedRows.length).toBe(1)
		expect(wrapper.vm.selectAll).toBe(true)

		// Header checkbox MUST transition to indeterminate (aria-checked="mixed")
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('mixed')
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(true)

		// 4. Re-check the deselected row
		await lastRowInput.trigger('change')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		// All items included again -> header restores checked state (aria-checked="true")
		expect(wrapper.vm.unselectedRows.length).toBe(0)
		expect(wrapper.vm.selectAll).toBe(true)
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('true')
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(false)
		expect((headerInput.element as HTMLInputElement).checked).toBe(true)
	})

	it('verifies modern preset parity for real checkbox indeterminate states', async () => {
		const items = generateData(50)
		const dp = new CFlatClientDataProvider({ pageSize: 50 })
		dp.setData(items)

		registerPresetComponents('modern', {
			'./components/KDatatable/KDatatable.vue': KDatatableModern
		})
		;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'modern' } })

		const Harness = defineComponent({
			components: {
				KDatatable: KDatatableGlobal,
				KCheckbox: KCheckboxModern
			},
			setup() {
				const selectedRows = ref<any[]>([])
				const selectAll = ref(false)
				const unselectedRows = ref<any[]>([])
				return { selectedRows, selectAll, unselectedRows, dp }
			},
			template: `
				<KDatatable
					:dataProvider="dp"
					:visibleFields="['id', 'name', 'category']"
					:rowActions="[]"
					:bulkActions="[{ label: 'Export', action: () => {} }]"
					v-model:selectedRows="selectedRows"
					v-model:selectAll="selectAll"
					v-model:unselectedRows="unselectedRows"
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

		const headerTh = wrapper.find('thead th.check-cell')
		const headerCheckboxLabel = headerTh.find('label.KCheckbox')
		const headerInput = headerTh.find('input[type="checkbox"]')

		// Select all
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.selectAll).toBe(true)
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('true')

		// Deselect first row
		const bodyRows = wrapper.findAll('tbody tr')
		const row1Input = bodyRows[0].find('td.check-cell input[type="checkbox"]')
		await row1Input.trigger('change')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.unselectedRows.length).toBe(1)
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('mixed')
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(true)

		// 3. Re-click header checkbox from indeterminate state -> returns to checked state (selects all again)
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.selectAll).toBe(true)
		expect(wrapper.vm.unselectedRows.length).toBe(0)
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('true')
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(false)
		expect((headerInput.element as HTMLInputElement).checked).toBe(true)

		// 4. Click once more from checked state -> deselects all
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.selectAll).toBe(false)
		expect(wrapper.vm.unselectedRows.length).toBe(0)
		expect(headerCheckboxLabel.attributes('aria-checked')).toBe('false')
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(false)
		expect((headerInput.element as HTMLInputElement).checked).toBe(false)
	})
})
