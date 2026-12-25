import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import { CFlatClientDataProvider, CTreeClientDataProvider } from '@katlux/providers'
import { useKTreeViewLogic } from '#toolkit/components/KTreeView/KTreeView.logic'
import { useVirtualDataset } from '#toolkit/composables/useVirtualDataset'
import KTreeView from '#toolkit/components/KTreeView/KTreeView.global.vue'
import KDatatable from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KTreeCell from '#toolkit/presets/default/components/KTreeView/KTreeCell.vue'
import KCheckbox from '#toolkit/presets/default/components/KCheckbox/KCheckbox.vue'
import KDatatableModern from '#preset-modern/components/KDatatable/KDatatable.vue'
import KCheckboxModern from '#preset-modern/components/KCheckbox/KCheckbox.vue'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'

type SampleNode = {
	id: number
	parentId: number | null
	name: string
}

const createHierarchyData = (): SampleNode[] => [
	{ id: 1, parentId: null, name: 'Documents' },
	{ id: 2, parentId: 1, name: 'Resume.pdf' },
	{ id: 3, parentId: 1, name: 'CoverLetter.docx' },
	{ id: 4, parentId: 1, name: 'Portfolio.pdf' },
	{ id: 5, parentId: null, name: 'Projects' },
	{ id: 6, parentId: 5, name: 'WebApp' },
	{ id: 7, parentId: 6, name: 'index.html' },
	{ id: 8, parentId: 6, name: 'styles.css' },
	{ id: 9, parentId: 6, name: 'app.js' },
	{ id: 10, parentId: 5, name: 'MobileApp' },
]

describe('KTreeView & useVirtualDataset descendant cascade selection (BUG-089)', () => {
	const createProvider = (expandedByDefault = true, data = createHierarchyData()) => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault,
			pageSize: 50,
		})
		dp.setData(data)
		return dp
	}

	it('negative case: flat CFlatClientDataProvider toggles only the clicked row', () => {
		const flatDp = new CFlatClientDataProvider({ pageSize: 10 })
		flatDp.setData([
			{ id: 1, parentId: null, name: 'Row 1' },
			{ id: 2, parentId: 1, name: 'Row 2' },
		])
		const selectedRows = ref<any[]>([])
		const selectAll = ref(false)
		const unselectedRows = ref<any[]>([])

		const ds = useVirtualDataset({
			dataProvider: flatDp,
			selectedRows,
			selectAll,
			unselectedRows,
		})

		ds.toggleRow(flatDp.pageData[0])
		expect(selectedRows.value.map(r => r.id)).toEqual([1])
		expect(ds.isRowSelected(flatDp.pageData[1])).toBe(false)
	})

	it('cascade-selects and deselects all descendants (including collapsed branches) and unchecks ancestors on child deselect', () => {
		const dp = createProvider(false)
		const { visibleRows, selectedRows, toggleRowSelection, isRowSelected, toggleNode } = useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id',
			bulkActions: [{ action: () => {}, label: 'Delete' }],
		})

		const projects = visibleRows.value.find(r => r.id === 5)!
		toggleRowSelection(projects)

		// Projects (5) -> WebApp (6) -> (7, 8, 9) + MobileApp (10)
		expect(selectedRows.value.map(r => Number(r.id)).sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9, 10])

		// Expanding collapsed parent reveals selected descendants
		toggleNode(5)
		toggleNode(6)
		const indexHtml = visibleRows.value.find(r => r.id === 7)!
		expect(isRowSelected(indexHtml)).toBe(true)

		// Unchecking a child removes it and its ancestors (WebApp, Projects) while keeping siblings selected
		toggleRowSelection(indexHtml)
		expect(selectedRows.value.map(r => Number(r.id)).sort((a, b) => a - b)).toEqual([8, 9, 10])
		expect(isRowSelected(projects)).toBe(false)

		// Re-selecting Projects checks the full branch again without duplicates
		toggleRowSelection(projects)
		expect(selectedRows.value.map(r => Number(r.id)).sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9, 10])

		// Unchecking Projects clears the entire branch
		toggleRowSelection(projects)
		expect(selectedRows.value).toEqual([])
	})

	it('supports dataset-scope selectAll descendant exclusions', () => {
		const dp = createProvider(true)
		const { visibleRows, selectAll, unselectedRows, toggleSelectAll, toggleRowSelection, isRowSelected, isRowIndeterminate } = useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id',
			selectAllScope: 'dataset',
			bulkActions: [{ action: () => {}, label: 'Delete' }],
		})

		const webApp = visibleRows.value.find(r => r.id === 6)!
		toggleSelectAll()
		expect(selectAll.value).toBe(true)

		// Unchecking WebApp excludes WebApp + (7, 8, 9) and ancestor Projects (5), making Projects indeterminate
		toggleRowSelection(webApp)
		expect(unselectedRows.value.map(r => Number(r.id)).sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9])
		expect(isRowSelected({ id: 5 })).toBe(false)
		expect(isRowIndeterminate({ id: 5 })).toBe(true)
		expect(isRowSelected({ id: 7 })).toBe(false)
		expect(isRowSelected({ id: 1 })).toBe(true)

		// Re-checking WebApp restores WebApp + (7, 8, 9) and promotes Projects (5) back to selected
		toggleRowSelection(webApp)
		expect(unselectedRows.value).toEqual([])
		expect(isRowSelected({ id: 5 })).toBe(true)
		expect(isRowIndeterminate({ id: 5 })).toBe(false)
		expect(isRowSelected({ id: 7 })).toBe(true)
	})

	it('guards against circular parent references without infinite loops', () => {
		const cyclicData: SampleNode[] = [
			{ id: 1, parentId: 2, name: 'Node A' },
			{ id: 2, parentId: 1, name: 'Node B' },
		]
		const dp = createProvider(true, cyclicData)
		const { selectedRows, toggleRowSelection } = useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id',
			bulkActions: [{ action: () => {}, label: 'Delete' }],
		})

		toggleRowSelection({ id: 1, parentId: 2, name: 'Node A' })
		expect(selectedRows.value.map(r => Number(r.id)).sort((a, b) => a - b)).toEqual([1, 2])
	})

	it('wires KTreeView + default KDatatable + KCheckbox DOM checkboxes with header indeterminate state', async () => {
		const dp = createProvider(true)
		const wrapper = mount(KTreeView, {
			props: {
				dataProvider: dp,
				columns: [{ field: 'name', header: 'Name' }],
				treeColumnIndex: 0,
				parentKey: 'parentId',
				idKey: 'id',
				bulkActions: [{ action: () => {}, label: 'Delete' }],
			},
			global: {
				components: {
					KDatatable,
					KTreeCell,
					KCheckbox,
				},
				stubs: {
					KLoader: { template: '<div class="k-loader-stub" />' },
					KTooltip: { template: '<div><slot /></div>' },
					KButton: { template: '<button><slot /></button>' },
					KIcon: { template: '<i />' },
					KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
					KPagination: { template: '<div class="k-pagination-stub" />' },
					KGrid: { template: '<div><slot /></div>' },
				},
			},
		})

		await wrapper.vm.$nextTick()

		const rowCheckboxFor = (text: string) => {
			const row = wrapper.findAll('tbody tr').find(tr => tr.text().includes(text))
			expect(row, `Row "${text}" should be rendered`).toBeDefined()
			return row!.find('.KCheckbox')
		}

		await rowCheckboxFor('Documents').find('input[type="checkbox"]').trigger('change')
		await wrapper.vm.$nextTick()

		expect(rowCheckboxFor('Documents').attributes('aria-checked')).toBe('true')
		expect(rowCheckboxFor('Resume.pdf').attributes('aria-checked')).toBe('true')
		expect(rowCheckboxFor('CoverLetter.docx').attributes('aria-checked')).toBe('true')
		expect(rowCheckboxFor('Portfolio.pdf').attributes('aria-checked')).toBe('true')
		expect(wrapper.find('thead .KCheckbox').attributes('aria-checked')).toBe('mixed')
	})

	it('wires @katlux/preset-modern KDatatable cascade selection natively', async () => {
		const origUseAppConfig = (globalThis as any).useAppConfig
		registerPresetComponents('modern', {
			'./components/KDatatable/KDatatable.vue': KDatatableModern
		})
		;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'modern' } })
		try {
		const dp = createProvider(true)
		const selectedRows = ref<any[]>([])
		const selectAll = ref(false)
		const unselectedRows = ref<any[]>([])

		const wrapper = mount(KDatatable, {
			props: {
				dataProvider: dp,
				visibleFields: ['name'],
				bulkActions: [{ action: () => {}, label: 'Delete' }],
				selectedRows: selectedRows.value,
				selectAll: selectAll.value,
				unselectedRows: unselectedRows.value,
				'onUpdate:selectedRows': (val: any[]) => {
					selectedRows.value = val
					wrapper.setProps({ selectedRows: val })
				},
				'onUpdate:selectAll': (val: boolean) => {
					selectAll.value = val
					wrapper.setProps({ selectAll: val })
				},
				'onUpdate:unselectedRows': (val: any[]) => {
					unselectedRows.value = val
					wrapper.setProps({ unselectedRows: val })
				},
			},
			global: {
				components: {
					KCheckbox: KCheckboxModern,
				},
				stubs: {
					KLoader: { template: '<div class="k-loader-stub" />' },
					KTooltip: { template: '<div><slot /></div>' },
					KButton: { template: '<button><slot /></button>' },
					KIcon: { template: '<i />' },
					KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
					KPagination: { template: '<div class="k-pagination-stub" />' },
				},
			},
		})

		await wrapper.vm.$nextTick()

		const rowCheckboxFor = (text: string) => {
			const row = wrapper.findAll('tbody tr').find(tr => tr.text().includes(text))
			expect(row).toBeDefined()
			return row!.find('.KCheckbox')
		}

		await rowCheckboxFor('Documents').find('input[type="checkbox"]').trigger('change')
		await wrapper.vm.$nextTick()

		expect(rowCheckboxFor('Documents').attributes('aria-checked')).toBe('true')
		expect(rowCheckboxFor('Resume.pdf').attributes('aria-checked')).toBe('true')
		expect(wrapper.find('thead .KCheckbox').attributes('aria-checked')).toBe('mixed')
		} finally {
			;(globalThis as any).useAppConfig = origUseAppConfig
			clearPresetComponentCache()
		}
	})
})
