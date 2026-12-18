import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KDatatableDefault from '#toolkit/presets/default/components/KDatatable/KDatatable.vue'
import KDataIteratorGlobal from '#toolkit/components/KDatatable/KDataIterator.global.vue'
import KDataIteratorDefault from '#toolkit/presets/default/components/KDataIterator/KDataIterator.vue'
import KPaginationGlobal from '#toolkit/components/KPagination/KPagination.global.vue'
import KCheckboxDefault from '#toolkit/presets/default/components/KCheckbox/KCheckbox.vue'
import { useKDatatableLogic } from '#toolkit/components/KDatatable/KDatatable.logic'
import { useKDataIteratorLogic, type KDataIteratorProps } from '#toolkit/components/KDatatable/KDataIterator.logic'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'
import { CFlatClientDataProvider, EDataFilterOperator } from '@katlux/providers'

const defaultStubs = {
	KGrid: { template: '<div class="k-grid"><slot /></div>' },
	KLoader: { template: '<div class="k-loader" />' },
	KTooltip: { template: '<div><slot /></div>' },
	KButton: {
		emits: ['click'],
		template: '<button class="k-btn" v-bind="$attrs" @click="$emit(\'click\', $event)"><slot /></button>'
	},
	KIcon: { template: '<i />' },
	KBulkActions: { template: '<div class="k-bulk-actions" />' }
}

const createSampleRows = (count = 15) =>
	Array.from({ length: count }, (_, i) => ({
		id: i + 1,
		name: i % 2 === 0 ? `Alice ${i + 1}` : `Bob ${i + 1}`
	}))

describe('KDatatable and KDataIterator single-emit event behavior', () => {
	const origUseAppConfig = (globalThis as any).useAppConfig

	afterEach(() => {
		;(globalThis as any).useAppConfig = origUseAppConfig
		clearPresetComponentCache()
	})

	describe('dpFilter transition while selectAll is true', () => {
		it('KDatatable emits update:selectAll, update:selectedRows, and update:unselectedRows at most once per filter transition', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 5 })
			await dp.setData(createSampleRows(6))
			await dp.loadPageData()

			const emit = vi.fn()
			const logic = useKDatatableLogic(
				{ dataProvider: dp, selectAllScope: 'page' },
				emit as any
			)

			logic.handleSelectAll()
			logic.setSelectAll(true)
			logic.setUnselectedRows([{ id: 2, name: 'Bob 2' }])
			await nextTick()
			emit.mockClear()

			await logic.setFilter(
				{ field: { name: 'Alice 1' }, operator: EDataFilterOperator.Equal, active: true },
				true
			)
			await nextTick()
			await nextTick()

			const selectAllCalls = emit.mock.calls.filter(([e]) => e === 'update:selectAll')
			const selectedRowsCalls = emit.mock.calls.filter(([e]) => e === 'update:selectedRows')
			const unselectedRowsCalls = emit.mock.calls.filter(([e]) => e === 'update:unselectedRows')
			const filterCalls = emit.mock.calls.filter(([e]) => e === 'update:filter')

			expect(selectAllCalls).toEqual([['update:selectAll', false]])
			expect(selectedRowsCalls).toEqual([['update:selectedRows', []]])
			expect(unselectedRowsCalls).toEqual([['update:unselectedRows', []]])
			expect(filterCalls).toHaveLength(1)
		})

		it('KDatatable dataset-scoped filter transition while selectAll is true emits reset events at most once', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 5 })
			await dp.setData(createSampleRows(6))
			await dp.loadPageData()

			const emit = vi.fn()
			useKDatatableLogic(
				{ dataProvider: dp, selectAllScope: 'dataset', selectAll: true },
				emit as any
			)
			emit.mockClear()

			await dp.setFilter(
				{ field: { name: 'Alice 1' }, operator: EDataFilterOperator.Equal, active: true },
				true
			)
			await nextTick()
			await nextTick()

			expect(emit.mock.calls.filter(([e]) => e === 'update:selectAll')).toHaveLength(1)
			expect(emit.mock.calls.filter(([e]) => e === 'update:selectedRows').length).toBeLessThanOrEqual(1)
			expect(emit.mock.calls.filter(([e]) => e === 'update:unselectedRows').length).toBeLessThanOrEqual(1)
		})

		it('KDataIterator emits update:selectAll and update:selectedRows at most once per filter transition while selectAll is true', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 5 })
			await dp.setData(createSampleRows(6))
			await dp.loadPageData()

			const emit = vi.fn()
			const Comp = defineComponent({
				props: {
					dataProvider: { type: Object, required: true },
					selectAll: Boolean,
					selectedRows: Array
				},
				setup(props) {
					return useKDataIteratorLogic(props as unknown as KDataIteratorProps, emit as any)
				},
				render() {
					return h('div')
				}
			})

			const wrapper = mount(Comp, {
				props: {
					dataProvider: dp,
					selectAll: true,
					selectedRows: [{ id: 1, name: 'Alice 1' }]
				}
			})

			await dp.setFilter(
				{ field: { name: 'Alice 1' }, operator: EDataFilterOperator.Equal, active: true },
				true
			)
			await nextTick()
			await nextTick()

			const selectAllCalls = emit.mock.calls.filter(([e]) => e === 'update:selectAll')
			const selectedRowsCalls = emit.mock.calls.filter(([e]) => e === 'update:selectedRows')
			const filterCalls = emit.mock.calls.filter(([e]) => e === 'update:filter')

			expect(selectAllCalls).toEqual([['update:selectAll', false]])
			expect(selectedRowsCalls).toEqual([['update:selectedRows', []]])
			expect(filterCalls).toHaveLength(1)

			wrapper.unmount()
		})
	})

	describe('handleSelectAll single-emit behavior', () => {
		it('KDatatable emits update:selectedRows once when toggling selectAll via handleSelectAll in page scope', async () => {
			const rows = createSampleRows(4)
			const dp = new CFlatClientDataProvider({ pageSize: 2 })
			await dp.setData(rows)

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'name'],
					bulkActions: [{ label: 'Delete', action: vi.fn() }],
					selectAllScope: 'page'
				},
				global: {
					components: {
						KCheckbox: KCheckboxDefault,
						KPagination: KPaginationGlobal
					},
					stubs: defaultStubs
				}
			})

			await nextTick()
			await nextTick()

			const headerCheckbox = wrapper.find('thead th.check input[type="checkbox"]')
			expect(headerCheckbox.exists()).toBe(true)

			await headerCheckbox.trigger('change')
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:selectedRows')).toHaveLength(1)
			expect(wrapper.emitted('update:selectedRows')![0][0]).toHaveLength(2)

			await headerCheckbox.trigger('change')
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:selectedRows')).toHaveLength(2)
			expect(wrapper.emitted('update:selectedRows')![1][0]).toEqual([])

			wrapper.unmount()
		})

		it('KDatatable emits update:selectedRows once when toggling selectAll via handleSelectAll in dataset scope', async () => {
			const rows = createSampleRows(6)
			const dp = new CFlatClientDataProvider({ pageSize: 0 })
			await dp.setData(rows)

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'name'],
					bulkActions: [{ label: 'Delete', action: vi.fn() }],
					virtualScroll: true,
					itemHeight: 40,
					viewportHeight: 200,
					selectAllScope: 'dataset',
					selectedRows: [rows[0]]
				},
				global: {
					components: {
						KCheckbox: KCheckboxDefault,
						KPagination: KPaginationGlobal
					},
					stubs: defaultStubs
				}
			})

			await nextTick()
			await nextTick()

			const preset = wrapper.findComponent(KDatatableDefault)
			const headerCheckbox = wrapper.find('thead th.check input[type="checkbox"]')
			expect(headerCheckbox.exists()).toBe(true)
			await headerCheckbox.trigger('change')
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:selectAll')).toEqual([[true]])
			expect(wrapper.emitted('update:selectedRows')).toEqual([[[]]])

			// Emitting a delayed preset selectedRows sync with the same empty selection does not re-emit
			preset.vm.$emit('update:selectedRows', [])
			await nextTick()
			expect(wrapper.emitted('update:selectedRows')).toHaveLength(1)

			wrapper.unmount()
		})

		it('KDataIterator emits update:selectedRows once when preset updates selectAll and selectedRows together', async () => {
			const rows = createSampleRows(4)
			const dp = new CFlatClientDataProvider({ pageSize: 2 })
			await dp.setData(rows)

			const wrapper = mount(KDataIteratorGlobal, {
				props: {
					dataProvider: dp,
					bulkActions: [{ label: 'Delete', action: vi.fn() }],
					selectAllScope: 'dataset',
					selectedRows: [rows[0]]
				},
				global: {
					components: {
						KPagination: KPaginationGlobal
					},
					stubs: defaultStubs
				}
			})

			await nextTick()
			await nextTick()

			const preset = wrapper.findComponent(KDataIteratorDefault)
			preset.vm.$emit('update:selectAll', true)
			preset.vm.$emit('update:selectedRows', [])
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:selectAll')).toEqual([[true]])
			expect(wrapper.emitted('update:selectedRows')).toEqual([[[]]])

			// A subsequent matching updateSelectedRows from the preset does not emit a duplicate event
			preset.vm.$emit('update:selectedRows', [])
			await nextTick()
			expect(wrapper.emitted('update:selectedRows')).toHaveLength(1)

			wrapper.unmount()
		})

		it('KDataIterator preserves page-scoped selectedRows without overwriting them when selectAll flips false', async () => {
			const rows = createSampleRows(4)
			const dp = new CFlatClientDataProvider({ pageSize: 2 })
			await dp.setData(rows)

			const wrapper = mount(KDataIteratorGlobal, {
				props: {
					dataProvider: dp,
					bulkActions: [{ label: 'Delete', action: vi.fn() }],
					selectAllScope: 'page',
					selectAll: true
				},
				global: {
					components: {
						KPagination: KPaginationGlobal
					},
					stubs: defaultStubs
				}
			})

			await nextTick()
			await nextTick()

			const preset = wrapper.findComponent(KDataIteratorDefault)
			const pageSelection = rows.slice(0, 2)
			preset.vm.$emit('update:selectedRows', pageSelection)
			preset.vm.$emit('update:selectAll', false)
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:selectAll')).toEqual([[false]])
			expect(wrapper.emitted('update:selectedRows')).toEqual([[pageSelection]])

			wrapper.unmount()
		})
	})

	describe('KDatatable pagination single-emit behavior', () => {
		it('emits update:currentPage and update:pageSize once in non-virtual mode via KPagination', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 5 })
			await dp.setData(createSampleRows(15))

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'name']
				},
				global: {
					components: {
						KCheckbox: KCheckboxDefault,
						KPagination: KPaginationGlobal
					},
					stubs: defaultStubs
				}
			})

			await nextTick()
			await nextTick()

			const page2Button = wrapper.find('button[aria-label="Page 2"]')
			expect(page2Button.exists()).toBe(true)

			await page2Button.trigger('click')
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:currentPage')).toEqual([[2]])

			const pagination = wrapper.findComponent(KPaginationGlobal)
			pagination.vm.$emit('update:pageSize', 10)
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:pageSize')).toEqual([[10]])

			wrapper.unmount()
		})

		it('emits update:currentPage once in virtualScroll mode when preset emits update:currentPage', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 5 })
			await dp.setData(createSampleRows(15))

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'name'],
					virtualScroll: true,
					itemHeight: 40,
					viewportHeight: 200
				},
				global: {
					components: {
						KCheckbox: KCheckboxDefault,
						KPagination: KPaginationGlobal
					},
					stubs: defaultStubs
				}
			})

			await nextTick()
			const preset = wrapper.findComponent(KDatatableDefault)
			preset.vm.$emit('update:currentPage', 3)
			await nextTick()

			expect(wrapper.emitted('update:currentPage')).toEqual([[3]])
			expect(dp.currentPage).toBe(1)

			// Re-emitting the same page does not emit duplicate update:currentPage
			preset.vm.$emit('update:currentPage', 3)
			await nextTick()
			expect(wrapper.emitted('update:currentPage')).toHaveLength(1)

			wrapper.unmount()
		})

		it('supports custom 3rd-party presets emitting update:selectedRows, update:selectAll, and update:currentPage with single-emit guarantees', async () => {
			const rows = createSampleRows(10)
			const dp = new CFlatClientDataProvider({ pageSize: 5 })
			await dp.setData(rows)

			const CustomDatatable = defineComponent({
				name: 'CustomDatatable',
				props: ['selectedRows', 'selectAll', 'currentPage'],
				emits: ['update:selectedRows', 'update:selectAll', 'update:currentPage'],
				render() {
					return h('div', { class: 'custom-preset-datatable' })
				}
			})

			registerPresetComponents('custom-dt-test', {
				'./components/KDatatable/KDatatable.vue': CustomDatatable
			})
			;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'custom-dt-test' } })

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'name']
				}
			})

			await nextTick()
			const custom = wrapper.findComponent(CustomDatatable)
			expect(custom.exists()).toBe(true)

			custom.vm.$emit('update:selectedRows', [rows[0]])
			custom.vm.$emit('update:selectedRows', [rows[0]])
			custom.vm.$emit('update:selectAll', true)
			custom.vm.$emit('update:selectAll', true)
			custom.vm.$emit('update:currentPage', 2)
			custom.vm.$emit('update:currentPage', 2)
			await nextTick()

			expect(wrapper.emitted('update:selectedRows')).toEqual([[[rows[0]]]])
			expect(wrapper.emitted('update:selectAll')).toEqual([[true]])
			expect(wrapper.emitted('update:currentPage')).toEqual([[2]])
			expect(dp.currentPage).toBe(2)

			wrapper.unmount()
		})
	})

	describe('KDataIterator controlled pagination and custom preset single-emit behavior', () => {
		it('binds KPagination in controlled mode without :dataProvider and emits update:currentPage and update:pageSize once', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 5 })
			await dp.setData(createSampleRows(15))

			const wrapper = mount(KDataIteratorGlobal, {
				props: {
					dataProvider: dp
				},
				slots: {
					row: (p: any) => h('div', { class: 'iter-row' }, p.row.name)
				},
				global: {
					components: {
						KPagination: KPaginationGlobal
					},
					stubs: defaultStubs
				}
			})

			await nextTick()
			await nextTick()

			const pagination = wrapper.findComponent(KPaginationGlobal)
			expect(pagination.exists()).toBe(true)
			expect(pagination.props('dataProvider')).toBeUndefined()
			expect(pagination.props('currentPage')).toBe(1)
			expect(pagination.props('pageSize')).toBe(5)
			expect(pagination.props('totalItems')).toBe(15)

			const page2Button = wrapper.find('button[aria-label="Page 2"]')
			expect(page2Button.exists()).toBe(true)
			await page2Button.trigger('click')
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:currentPage')).toEqual([[2]])
			expect(dp.currentPage).toBe(2)

			pagination.vm.$emit('update:pageSize', 10)
			await nextTick()
			await nextTick()

			expect(wrapper.emitted('update:pageSize')).toEqual([[10]])
			expect(dp.pageSize).toBe(10)

			wrapper.unmount()
		})

		it('emits update:currentPage once in KDataIterator virtualScroll mode without mutating dp.currentPage', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 5 })
			await dp.setData(createSampleRows(15))

			const wrapper = mount(KDataIteratorGlobal, {
				props: {
					dataProvider: dp,
					virtualScroll: true,
					itemHeight: 60,
					gap: 10,
					viewportHeight: 280
				},
				slots: {
					row: (p: any) => h('div', { class: 'iter-row' }, p.row.name)
				},
				global: {
					components: {
						KPagination: KPaginationGlobal
					},
					stubs: defaultStubs
				}
			})

			await nextTick()
			const preset = wrapper.findComponent(KDataIteratorDefault)
			preset.vm.$emit('update:currentPage', 3)
			await nextTick()

			expect(wrapper.emitted('update:currentPage')).toEqual([[3]])
			expect(dp.currentPage).toBe(1)

			// Re-emitting the same page does not emit duplicate update:currentPage
			preset.vm.$emit('update:currentPage', 3)
			await nextTick()
			expect(wrapper.emitted('update:currentPage')).toHaveLength(1)

			wrapper.unmount()
		})

		it('supports custom 3rd-party KDataIterator presets emitting update:selectedRows, update:selectAll, and update:currentPage with single-emit guarantees', async () => {
			const rows = createSampleRows(10)
			const dp = new CFlatClientDataProvider({ pageSize: 5 })
			await dp.setData(rows)

			const CustomDataIterator = defineComponent({
				name: 'CustomDataIterator',
				props: ['selectedRows', 'selectAll', 'currentPage'],
				emits: ['update:selectedRows', 'update:selectAll', 'update:currentPage'],
				render() {
					return h('div', { class: 'custom-preset-iterator' })
				}
			})

			registerPresetComponents('custom-iter-test', {
				'./components/KDataIterator/KDataIterator.vue': CustomDataIterator
			})
			;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'custom-iter-test' } })

			const wrapper = mount(KDataIteratorGlobal, {
				props: {
					dataProvider: dp
				}
			})

			await nextTick()
			const custom = wrapper.findComponent(CustomDataIterator)
			expect(custom.exists()).toBe(true)

			custom.vm.$emit('update:selectedRows', [rows[0]])
			custom.vm.$emit('update:selectedRows', [rows[0]])
			custom.vm.$emit('update:selectAll', true)
			custom.vm.$emit('update:selectAll', true)
			custom.vm.$emit('update:currentPage', 2)
			custom.vm.$emit('update:currentPage', 2)
			await nextTick()

			expect(wrapper.emitted('update:selectedRows')).toEqual([[[rows[0]]]])
			expect(wrapper.emitted('update:selectAll')).toEqual([[true]])
			expect(wrapper.emitted('update:currentPage')).toEqual([[2]])
			expect(dp.currentPage).toBe(2)

			wrapper.unmount()
		})
	})
})
