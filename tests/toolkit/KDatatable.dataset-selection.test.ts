import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KDatatableModern from '#preset-modern/components/KDatatable/KDatatable.vue'
import KCheckboxDefault from '#toolkit/presets/default/components/KCheckbox/KCheckbox.vue'
import KCheckboxModern from '#preset-modern/components/KCheckbox/KCheckbox.vue'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'

describe('KDatatable Dataset-Scope Selection & Unselected Row Exclusions (BUG-017)', () => {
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

	const defaultStubs = {
		KGrid: { template: '<div class="k-grid"><slot /></div>' },
		KLoader: { template: '<div class="k-loader" />' },
		KTooltip: { template: '<div><slot /></div>' },
		KButton: { template: '<button><slot /></button>' },
		KIcon: { template: '<i />' },
		KBulkActions: { template: '<div class="k-bulk-actions" />' },
		KPagination: { template: '<div class="k-pagination" />' }
	}

	it('selectAllScope: dataset mode sets selectAll flag without duplicating rows, tracks deselections in unselectedRows, and shows indeterminate state', async () => {
		const items = [
			{ id: 1, name: 'Item 1' },
			{ id: 2, name: 'Item 2' },
			{ id: 3, name: 'Item 3' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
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
					selectAllScope="dataset"
					v-model:selectedRows="selectedRows"
					v-model:selectAll="selectAll"
					v-model:unselectedRows="unselectedRows"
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

		const headerInput = wrapper.find('thead th input[type="checkbox"]')

		// 1. Click header select-all checkbox
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()

		// selectAll flag is true, selectedRows remains empty in dataset mode (fast flag)
		expect(wrapper.vm.selectAll).toBe(true)
		expect(wrapper.vm.selectedRows.length).toBe(0)
		expect(wrapper.vm.unselectedRows.length).toBe(0)

		// 2. Deselect row 2
		const bodyRows = wrapper.findAll('tbody tr')
		expect(bodyRows.length).toBe(3)
		const row2Input = bodyRows[1].find('td input[type="checkbox"]')
		await row2Input.trigger('change')
		await wrapper.vm.$nextTick()

		// Row 2 is tracked in unselectedRows, header is now indeterminate
		expect(wrapper.vm.unselectedRows.length).toBe(1)
		expect(wrapper.vm.unselectedRows[0].id).toBe(2)
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(true)

		// 3. Click header checkbox again (from indeterminate state) -> returns to checked state (select all again)
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.selectAll).toBe(true)
		expect(wrapper.vm.selectedRows.length).toBe(0)
		expect(wrapper.vm.unselectedRows.length).toBe(0)
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(false)

		// 4. Click header checkbox once more (from checked state) -> resets all selection
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.selectAll).toBe(false)
		expect(wrapper.vm.selectedRows.length).toBe(0)
		expect(wrapper.vm.unselectedRows.length).toBe(0)
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(false)
	})

	it('selectAllScope: page mode (default) populates selectedRows only with current page rows', async () => {
		const items = [
			{ id: 1, name: 'Item 1' },
			{ id: 2, name: 'Item 2' },
			{ id: 3, name: 'Item 3' },
			{ id: 4, name: 'Item 4' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 2 })
		dp.setData(items)

		const Harness = defineComponent({
			components: {
				KDatatable: KDatatableGlobal,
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
					selectAllScope="page"
					v-model:selectedRows="selectedRows"
					v-model:selectAll="selectAll"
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

		const headerInput = wrapper.find('thead th input[type="checkbox"]')

		// Click header select all
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()

		// Only the 2 rows on the current page are selected into selectedRows
		expect(wrapper.vm.selectedRows.length).toBe(2)
		expect(wrapper.vm.selectedRows.map(r => r.id)).toEqual([1, 2])
	})

	it('preserves selectedRows across page changes (multi-page retention)', async () => {
		const items = [
			{ id: 1, name: 'Item 1' },
			{ id: 2, name: 'Item 2' },
			{ id: 3, name: 'Item 3' },
			{ id: 4, name: 'Item 4' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 2 })
		dp.setData(items)

		const Harness = defineComponent({
			components: {
				KDatatable: KDatatableGlobal,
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

		// 1. Select row 1 on page 1
		const bodyRows = wrapper.findAll('tbody tr')
		const row1Input = bodyRows[0].find('td input[type="checkbox"]')
		await row1Input.trigger('change')
		await wrapper.vm.$nextTick()
		expect(wrapper.vm.selectedRows.map(r => r.id)).toEqual([1])

		// 2. Change page to 2
		dp.setCurrentPage(2)
		await wrapper.vm.$nextTick()

		// Row 1 from page 1 is preserved!
		expect(wrapper.vm.selectedRows.map(r => r.id)).toEqual([1])

		// 3. Select row 4 on page 2
		const page2Rows = wrapper.findAll('tbody tr')
		const row4Input = page2Rows[1].find('td input[type="checkbox"]')
		await row4Input.trigger('change')
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.selectedRows.map(r => r.id)).toEqual([1, 4])
	})

	it('works identically in KDatatableModern preset', async () => {
		const items = [
			{ id: 10, name: 'Modern 1' },
			{ id: 20, name: 'Modern 2' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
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
					:visibleFields="['id', 'name']"
					:rowActions="[]"
					:bulkActions="[{ label: 'Delete', action: () => {} }]"
					selectAllScope="dataset"
					v-model:selectedRows="selectedRows"
					v-model:selectAll="selectAll"
					v-model:unselectedRows="unselectedRows"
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
		const headerInput = headerTh.find('input[type="checkbox"]')

		// Select all
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.selectAll).toBe(true)

		// Deselect first row
		const bodyRows = wrapper.findAll('tbody tr')
		const row1Input = bodyRows[0].find('td.check-cell input[type="checkbox"]')
		await row1Input.trigger('change')
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.unselectedRows.length).toBe(1)
		expect(wrapper.vm.unselectedRows[0].id).toBe(10)
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(true)

		// 3. Re-click header checkbox from indeterminate state -> returns to checked state (all selected again)
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.selectAll).toBe(true)
		expect(wrapper.vm.unselectedRows.length).toBe(0)
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(false)

		// 4. Click once more from checked state -> resets all selection
		await headerInput.trigger('change')
		await wrapper.vm.$nextTick()

		expect(wrapper.vm.selectAll).toBe(false)
		expect(wrapper.vm.unselectedRows.length).toBe(0)
		expect((headerInput.element as HTMLInputElement).indeterminate).toBe(false)
	})
})
