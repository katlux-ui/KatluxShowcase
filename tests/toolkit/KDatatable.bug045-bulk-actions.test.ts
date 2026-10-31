import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref, nextTick } from 'vue'
import KDatatableGlobal from '../../packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.global.vue'
import KDatatableDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KDatatable/KDatatable.vue'
import KCheckboxDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KCheckbox/KCheckbox.vue'
import KBulkActionsGlobal from '../../packages/katlux-toolkit/src/runtime/components/KBulkActions/KBulkActions.global.vue'
import KTreeViewDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KTreeView/KTreeView.vue'
import KGanttDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KGantt/KGantt.vue'
import { CFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '../../packages/katlux-providers/services/types'
import type { IKDatatableAction } from '../../packages/katlux-providers/services/types'

describe('BUG-045: Dataset-Scope Select All & Bulk Actions Contract', () => {
	const defaultStubs = {
		KGrid: { template: '<div class="k-grid"><slot /></div>' },
		KLoader: { template: '<div class="k-loader" />' },
		KTooltip: { template: '<div><slot /></div>' },
		KButton: { template: '<button class="k-btn" @click="$emit(\'click\')"><slot /></button>' },
		KIcon: { template: '<i />' },
		KPagination: { template: '<div class="k-pagination" />' }
	}

	it('dataset-scope select all: action receives isAllSelected, unselectedRows, and filter in virtual mode', async () => {
		const items = Array.from({ length: 50 }, (_, i) => ({
			id: i + 1,
			name: `User ${i + 1}`,
			role: 'Developer'
		}))

		const dp = new CFlatClientDataProvider({ pageSize: 0 })
		await dp.setData(items)

		let receivedItems: any[] = []
		let receivedSelectAll: any = null
		let receivedFilter: any = null

		const bulkAction: IKDatatableAction = {
			label: 'Bulk Operation',
			action: (rows: any[], selectAll: boolean, filter: any) => {
				receivedItems = rows
				receivedSelectAll = selectAll
				receivedFilter = filter
			}
		}

		const Harness = defineComponent({
			components: {
				KDatatable: KDatatableDefault,
				KCheckbox: KCheckboxDefault,
				KBulkActions: KBulkActionsGlobal
			},
			setup() {
				const selectedRows = ref<any[]>([])
				const selectAll = ref(false)
				const unselectedRows = ref<any[]>([])
				return { dp, selectedRows, selectAll, unselectedRows, bulkAction }
			},
			template: `
				<KDatatable
					:dataProvider="dp"
					:visibleFields="['id', 'name', 'role']"
					:bulkActions="[bulkAction]"
					:virtualScroll="true"
					:itemHeight="40"
					:viewportHeight="200"
					v-model:selectedRows="selectedRows"
					v-model:selectAll="selectAll"
					v-model:unselectedRows="unselectedRows"
				/>
			`
		})

		const wrapper = mount(Harness, {
			global: {
				components: {
					KCheckbox: KCheckboxDefault,
					KBulkActions: KBulkActionsGlobal
				},
				stubs: defaultStubs
			}
		})

		await nextTick()
		await nextTick()

		// 1. Check Select All header checkbox
		const headerInput = wrapper.find('thead th.check input[type="checkbox"]')
		expect(headerInput.exists()).toBe(true)
		await headerInput.trigger('change')
		await nextTick()
		await nextTick()

		expect(wrapper.vm.selectAll).toBe(true)
		expect(wrapper.vm.unselectedRows.length).toBe(0)

		// 2. Deselect row 1 (excluding it)
		const rowCheckbox = wrapper.find('tbody tr td.check input[type="checkbox"]')
		expect(rowCheckbox.exists()).toBe(true)
		await rowCheckbox.trigger('change')
		await nextTick()
		await nextTick()

		expect(wrapper.vm.unselectedRows.length).toBe(1)
		expect(wrapper.vm.unselectedRows[0].id).toBe(1)
		expect(wrapper.find('.k-bulk-actions .info').text()).toBe('49 items selected (1 excluded)')

		// 3. Click the bulk action button
		const bulkBtn = wrapper.find('.k-bulk-actions button.k-btn')
		expect(bulkBtn.exists()).toBe(true)
		await bulkBtn.trigger('click')
		await nextTick()

		// The action receives isAllSelected: true, items with attached context, and unselectedRows
		expect(receivedSelectAll).toBe(true)
		expect((receivedItems as any).isAllSelected).toBe(true)
		expect((receivedItems as any).unselectedRows.length).toBe(1)
		expect((receivedItems as any).unselectedRows[0].id).toBe(1)
	})

	it('filtered select all boundary: select-all binds only to filtered query scope and resets on filter change', async () => {
		const items = Array.from({ length: 40 }, (_, i) => ({
			id: i + 1,
			name: `User ${i + 1}`,
			category: i < 10 ? 'Special' : 'Regular'
		}))

		const dp = new CFlatClientDataProvider({ pageSize: 0 })
		await dp.setData(items)

		let executedContext: any = null
		const datasetAction: IKDatatableAction = {
			label: 'Dataset Operation',
			action: (payload: any) => {
				executedContext = {
					isAllSelected: payload.isAllSelected,
					filter: payload.filter,
					unselectedRowKeys: payload.unselectedRowKeys
				}
			}
		}

		const Harness = defineComponent({
			components: {
				KDatatable: KDatatableGlobal,
				KCheckbox: KCheckboxDefault,
				KBulkActions: KBulkActionsGlobal
			},
			setup() {
				const selectedRows = ref<any[]>([])
				const selectAll = ref(false)
				const unselectedRows = ref<any[]>([])
				return { dp, selectedRows, selectAll, unselectedRows, datasetAction }
			},
			template: `
				<KDatatable
					:dataProvider="dp"
					:visibleFields="['id', 'name', 'category']"
					:bulkActions="[datasetAction]"
					:virtualScroll="true"
					:itemHeight="40"
					:viewportHeight="200"
					v-model:selectedRows="selectedRows"
					v-model:selectAll="selectAll"
					v-model:unselectedRows="unselectedRows"
				/>
			`
		})

		const wrapper = mount(Harness, {
			global: {
				components: {
					KCheckbox: KCheckboxDefault,
					KBulkActions: KBulkActionsGlobal
				},
				stubs: defaultStubs
			}
		})

		await nextTick()
		await nextTick()

		// 1. Apply filter for category === 'Special' (10 items match)
		await dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { category: 'Special' },
			active: true
		}, true)
		await nextTick()
		await nextTick()

		// 2. Select All
		const headerInput = wrapper.find('thead th.check input[type="checkbox"]')
		await headerInput.trigger('change')
		await nextTick()
		await nextTick()

		expect(wrapper.vm.selectAll).toBe(true)

		// 3. Trigger bulk action
		const bulkBtn = wrapper.find('.k-bulk-actions button.k-btn')
		await bulkBtn.trigger('click')
		await nextTick()

		expect(executedContext.isAllSelected).toBe(true)
		expect(executedContext.filter).toBeDefined()
		expect(executedContext.filter.field).toEqual({ category: 'Special' })

		// 4. Updating the filter resets selectAll
		await dp.setFilter({
			operator: EDataFilterOperator.Equal,
			field: { category: 'Regular' },
			active: true
		}, true)
		await nextTick()
		await nextTick()

		expect(wrapper.vm.selectAll).toBe(false)
		expect(wrapper.vm.unselectedRows.length).toBe(0)
	})

	it('hierarchy prop forwarding: KTreeView and KGantt pass selectAllScope and unselectedRows down to KDatatable', async () => {
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		await dp.setData([
			{ id: 1, title: 'Item 1', startDate: '2026-01-01', endDate: '2026-01-02' },
			{ id: 2, title: 'Item 2', startDate: '2026-01-03', endDate: '2026-01-04' }
		])

		// 1. Test KTreeView forwards selectAllScope and unselectedRows to KDatatable
		const treeWrapper = mount(KTreeViewDefault, {
			props: {
				dataProvider: dp,
				columns: [{ field: 'title', header: 'Title' }],
				treeColumnIndex: 0,
				showCheckboxes: true,
				selectedRows: [],
				selectAll: true,
				selectAllScope: 'dataset',
				unselectedRows: [{ id: 1 }],
				expandedNodes: new Set<string | number>(),
				toggleNode: () => {},
				toggleRowSelection: () => {},
				toggleSelectAll: () => {},
				isRowSelected: () => true
			},
			global: {
				components: {
					KCheckbox: KCheckboxDefault,
					KDatatable: KDatatableDefault,
					KBulkActions: KBulkActionsGlobal
				},
				stubs: defaultStubs
			}
		})

		await nextTick()
		const datatableInsideTree = treeWrapper.findComponent(KDatatableDefault)
		expect(datatableInsideTree.exists()).toBe(true)
		expect(datatableInsideTree.props('selectAllScope')).toBe('dataset')
		expect(datatableInsideTree.props('unselectedRows')).toEqual([{ id: 1 }])

		// 2. Test KGantt forwards selectAllScope and unselectedRows to KTreeView
		const ganttWrapper = mount(KGanttDefault, {
			props: {
				dataProvider: dp,
				columns: [{ field: 'title', header: 'Title' }],
				treeColumnIndex: 0,
				globalDateRange: { start: 0, end: 1000 },
				totalDuration: 1000,
				resolvedMapping: { tasksField: 'tasks', startDate: 'startDate', endDate: 'endDate', title: 'title' },
				getTasksForRow: () => [],
				getTaskStyle: () => ({}),
				selectedRows: [],
				selectAll: true,
				selectAllScope: 'dataset',
				unselectedRows: [{ id: 2 }]
			},
			global: {
				components: {
					KCheckbox: KCheckboxDefault,
					KTreeView: KTreeViewDefault,
					KDatatable: KDatatableDefault,
					KBulkActions: KBulkActionsGlobal
				},
				stubs: defaultStubs
			}
		})

		await nextTick()
		const treeInsideGantt = ganttWrapper.findComponent(KTreeViewDefault)
		expect(treeInsideGantt.exists()).toBe(true)
		expect(treeInsideGantt.props('selectAllScope')).toBe('dataset')
		expect(treeInsideGantt.props('unselectedRows')).toEqual([{ id: 2 }])
	})
})
