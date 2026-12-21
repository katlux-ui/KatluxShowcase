import { describe, it, expect } from 'vitest'
import { ref, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import {
	CFlatClientDataProvider,
	CTreeClientDataProvider,
	CTreeServerDataProvider
} from '@katlux/providers'
import { useVirtualDataset } from '#toolkit/composables/useVirtualDataset'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import KDatatableModern from '#preset-modern/components/KDatatable/KDatatable.vue'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'
import KCheckboxDefault from '#toolkit/presets/default/components/KCheckbox/KCheckbox.vue'
import KCheckboxModern from '#preset-modern/components/KCheckbox/KCheckbox.vue'

interface ITreeSampleRow {
	id: number
	parentId: number | null
	name: string
	childCount?: number
}

const createSampleTree = (): ITreeSampleRow[] => [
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

describe('useVirtualDataset', () => {
	describe('tree selection indeterminate state, symmetric cascading, and unloaded server children', () => {
		it('negative case: flat provider never reports row indeterminate state and never cascades selection', () => {
			const flatDp = new CFlatClientDataProvider({ pageSize: 10 })
			flatDp.setData([
				{ id: 1, parentId: null, name: 'Parent-like' },
				{ id: 2, parentId: 1, name: 'Child-like' },
			])

			const ds = useVirtualDataset({ dataProvider: flatDp })
			ds.toggleRow(flatDp.pageData[1])

			expect(ds.isRowSelected(flatDp.pageData[1])).toBe(true)
			expect(ds.isRowSelected(flatDp.pageData[0])).toBe(false)
			expect(ds.isRowIndeterminate(flatDp.pageData[0])).toBe(false)
			expect(ds.isRowIndeterminate(flatDp.pageData[1])).toBe(false)
		})

		it('computes indeterminate state and cascades symmetrically between parents and children (page scope)', () => {
			const dp = new CTreeClientDataProvider<ITreeSampleRow>({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true,
				pageSize: 50,
			})
			dp.setData(createSampleTree())

			const selectedRows = ref<any[]>([])
			const ds = useVirtualDataset({
				dataProvider: dp,
				selectedRows,
				selectAllScope: 'page',
			})

			const byId = (id: number) => createSampleTree().find(r => r.id === id)!

			// Selecting 1 of 3 children -> parent becomes indeterminate, leaf is not indeterminate
			ds.toggleRow(byId(2))
			expect(ds.isRowSelected(byId(2))).toBe(true)
			expect(ds.isRowIndeterminate(byId(2))).toBe(false)
			expect(ds.isRowSelected(byId(1))).toBe(false)
			expect(ds.isRowIndeterminate(byId(1))).toBe(true)
			expect(ds.isIndeterminate.value).toBe(true)

			// Selecting 2nd child -> parent still indeterminate
			ds.toggleRow(byId(3))
			expect(ds.isRowSelected(byId(1))).toBe(false)
			expect(ds.isRowIndeterminate(byId(1))).toBe(true)

			// Selecting 3rd (last) child -> symmetric upward cascade selects parent
			ds.toggleRow(byId(4))
			expect(ds.isRowSelected(byId(1))).toBe(true)
			expect(ds.isRowIndeterminate(byId(1))).toBe(false)
			expect(selectedRows.value.map(r => r.id).sort((a, b) => a - b)).toEqual([1, 2, 3, 4])

			// Multi-level symmetric upward cascade: 7, 8, 9 -> WebApp (6) selected, Projects (5) indeterminate
			ds.toggleRow(byId(7))
			ds.toggleRow(byId(8))
			ds.toggleRow(byId(9))
			expect(ds.isRowSelected(byId(6))).toBe(true)
			expect(ds.isRowIndeterminate(byId(6))).toBe(false)
			expect(ds.isRowSelected(byId(5))).toBe(false)
			expect(ds.isRowIndeterminate(byId(5))).toBe(true)

			// Selecting MobileApp (10) promotes Projects (5) to selected and makes entire page selected
			ds.toggleRow(byId(10))
			expect(ds.isRowSelected(byId(5))).toBe(true)
			expect(ds.isRowIndeterminate(byId(5))).toBe(false)
			expect(ds.isAllSelected.value).toBe(true)
			expect(ds.isIndeterminate.value).toBe(false)

			// Deselecting 1 leaf (7) unchecks WebApp (6) and Projects (5) -> both become indeterminate
			ds.toggleRow(byId(7))
			expect(ds.isRowSelected(byId(6))).toBe(false)
			expect(ds.isRowIndeterminate(byId(6))).toBe(true)
			expect(ds.isRowSelected(byId(5))).toBe(false)
			expect(ds.isRowIndeterminate(byId(5))).toBe(true)
			expect(ds.isRowSelected(byId(8))).toBe(true)
			expect(ds.isRowSelected(byId(10))).toBe(true)

			// Clicking indeterminate parent (WebApp 6) selects full branch and promotes Projects (5) back to selected
			ds.toggleRow(byId(6))
			expect(ds.isRowSelected(byId(6))).toBe(true)
			expect(ds.isRowIndeterminate(byId(6))).toBe(false)
			expect(ds.isRowSelected(byId(5))).toBe(true)
			expect(ds.isRowIndeterminate(byId(5))).toBe(false)
		})

		it('preserves header and collapsed-parent indeterminate state when children are collapsed', () => {
			const dp = new CTreeClientDataProvider<ITreeSampleRow>({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: false,
				pageSize: 50,
			})
			dp.setData(createSampleTree())

			const ds = useVirtualDataset({ dataProvider: dp, selectAllScope: 'page' })
			dp.expand(5)
			dp.expand(6)
			ds.toggleRow({ id: 7, parentId: 6, name: 'index.html' })
			dp.collapse(5)

			expect(ds.isRowSelected({ id: 5 })).toBe(false)
			expect(ds.isRowIndeterminate({ id: 5 })).toBe(true)
			expect(ds.isAllSelected.value).toBe(false)
			expect(ds.isIndeterminate.value).toBe(true)
		})

		it('cascades symmetrically in dataset selectAll exclusion mode', () => {
			const dp = new CTreeClientDataProvider<ITreeSampleRow>({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true,
				pageSize: 50,
			})
			dp.setData(createSampleTree())

			const selectedRows = ref<any[]>([])
			const selectAll = ref(false)
			const unselectedRows = ref<any[]>([])
			const ds = useVirtualDataset({
				dataProvider: dp,
				selectedRows,
				selectAll,
				unselectedRows,
				selectAllScope: 'dataset',
			})

			ds.handleSelectAll()
			expect(selectAll.value).toBe(true)
			expect(ds.isRowSelected({ id: 5 })).toBe(true)
			expect(ds.isRowIndeterminate({ id: 5 })).toBe(false)

			// Uncheck leaf 7 -> excludes 7 and ancestors (6, 5); 6 and 5 become indeterminate
			ds.toggleRow({ id: 7, parentId: 6, name: 'index.html' })
			expect(unselectedRows.value.map(r => r.id).sort((a, b) => a - b)).toEqual([5, 6, 7])
			expect(ds.isRowSelected({ id: 6 })).toBe(false)
			expect(ds.isRowIndeterminate({ id: 6 })).toBe(true)
			expect(ds.isRowSelected({ id: 5 })).toBe(false)
			expect(ds.isRowIndeterminate({ id: 5 })).toBe(true)

			// Uncheck remaining children (8, 9) of WebApp (6) -> WebApp is no longer indeterminate, Projects still is
			ds.toggleRow({ id: 8, parentId: 6, name: 'styles.css' })
			ds.toggleRow({ id: 9, parentId: 6, name: 'app.js' })
			expect(ds.isRowSelected({ id: 6 })).toBe(false)
			expect(ds.isRowIndeterminate({ id: 6 })).toBe(false)
			expect(ds.isRowSelected({ id: 5 })).toBe(false)
			expect(ds.isRowIndeterminate({ id: 5 })).toBe(true)

			// Re-check 7, 8, 9 -> symmetrically restores WebApp (6) and Projects (5)
			ds.toggleRow({ id: 7, parentId: 6, name: 'index.html' })
			ds.toggleRow({ id: 8, parentId: 6, name: 'styles.css' })
			expect(ds.isRowIndeterminate({ id: 6 })).toBe(true)
			ds.toggleRow({ id: 9, parentId: 6, name: 'app.js' })
			expect(unselectedRows.value).toEqual([])
			expect(ds.isRowSelected({ id: 6 })).toBe(true)
			expect(ds.isRowIndeterminate({ id: 6 })).toBe(false)
			expect(ds.isRowSelected({ id: 5 })).toBe(true)
			expect(ds.isRowIndeterminate({ id: 5 })).toBe(false)
		})

		it('cascades selection and exclusion to unloaded server-side children when expanded', async () => {
			const serverDataset = [
				{ id: 1, parentId: null, name: 'Root Folder', hasChildren: true },
				{ id: 2, parentId: 1, name: 'Sub Folder', hasChildren: true },
				{ id: 3, parentId: 2, name: 'Deep Leaf A', hasChildren: false },
				{ id: 4, parentId: 2, name: 'Deep Leaf B', hasChildren: false },
				{ id: 5, parentId: 1, name: 'Direct Leaf', hasChildren: false },
			]

			const dp = new CTreeServerDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: false,
				pageSize: 50,
			})
			await dp.setPageDataHandler(async (_page, _size, _filter, _sort, treeParams) => {
				const rawExpanded = treeParams?.expandedNodes
				const expanded = rawExpanded instanceof Set ? rawExpanded : new Set(rawExpanded || [])
				const isVisible = (row: any): boolean => {
					let pId = row.parentId
					while (pId !== null && pId !== undefined) {
						if (!expanded.has(pId)) return false
						const parent = serverDataset.find(n => n.id === pId)
						pId = parent ? parent.parentId : null
					}
					return true
				}
				const visible = serverDataset.filter(isVisible).map(row => ({
					...row,
					__treeNode: {
						id: row.id,
						parentId: row.parentId,
						depth: row.parentId === null ? 0 : (row.parentId === 1 ? 1 : 2),
						hasChildren: row.hasChildren,
						isExpanded: expanded.has(row.id),
					},
				}))
				return { rows: visible, rowCount: visible.length }
			})

			const selectedRows = ref<any[]>([])
			const selectAll = ref(false)
			const unselectedRows = ref<any[]>([])
			const ds = useVirtualDataset({
				dataProvider: dp,
				selectedRows,
				selectAll,
				unselectedRows,
				selectAllScope: 'dataset',
			})

			// 1. Collapsed server parent selected before its children load
			const rootRow = dp.pageData[0]
			expect((rootRow.__treeNode as { hasChildren?: boolean }).hasChildren).toBe(true)
			ds.toggleRow(rootRow)
			expect(ds.isRowSelected(rootRow)).toBe(true)
			expect(ds.isRowIndeterminate(rootRow)).toBe(false)

			// Expanding Root Folder loads Sub Folder (2, still collapsed) and Direct Leaf (5) -> both inherit selection
			dp.toggleNode(1)
			await nextTick()
			await new Promise(resolve => setTimeout(resolve, 20))
			await nextTick()

			expect(ds.isRowSelected({ id: 2 })).toBe(true)
			expect(ds.isRowSelected({ id: 5 })).toBe(true)

			// Expanding Sub Folder (2) loads Deep Leaf A (3) & B (4) -> both inherit selection
			dp.toggleNode(2)
			await nextTick()
			await new Promise(resolve => setTimeout(resolve, 20))
			await nextTick()

			expect(ds.isRowSelected({ id: 3 })).toBe(true)
			expect(ds.isRowSelected({ id: 4 })).toBe(true)

			// Unchecking Deep Leaf A (3) unchecks ancestors (2, 1) -> both become indeterminate
			ds.toggleRow({ id: 3 })
			expect(ds.isRowSelected({ id: 2 })).toBe(false)
			expect(ds.isRowIndeterminate({ id: 2 })).toBe(true)
			expect(ds.isRowSelected({ id: 1 })).toBe(false)
			expect(ds.isRowIndeterminate({ id: 1 })).toBe(true)

			// Collapsing Root Folder (1) preserves indeterminate state even while children are hidden by server
			dp.toggleNode(1)
			await nextTick()
			await new Promise(resolve => setTimeout(resolve, 20))
			await nextTick()
			expect(ds.isRowSelected(dp.pageData[0])).toBe(false)
			expect(ds.isRowIndeterminate(dp.pageData[0])).toBe(true)

			// 2. Dataset selectAll=true exclusion on collapsed server parent propagates to children when expanded
			dp.collapseAll()
			await nextTick()
			await new Promise(resolve => setTimeout(resolve, 20))
			await nextTick()
			ds.handleSelectAll()
			expect(selectAll.value).toBe(true)

			// Exclude collapsed Root Folder (1)
			ds.toggleRow(dp.pageData[0])
			expect(ds.isRowSelected(dp.pageData[0])).toBe(false)
			expect(ds.isRowIndeterminate(dp.pageData[0])).toBe(false)

			// Expanding Root Folder (1) auto-excludes newly loaded children (2, 5)
			dp.toggleNode(1)
			await nextTick()
			await new Promise(resolve => setTimeout(resolve, 20))
			await nextTick()
			expect(ds.isRowSelected({ id: 2 })).toBe(false)
			expect(ds.isRowSelected({ id: 5 })).toBe(false)

			// Re-including Direct Leaf (5) makes Root Folder (1) indeterminate
			ds.toggleRow({ id: 5 })
			expect(ds.isRowSelected({ id: 5 })).toBe(true)
			expect(ds.isRowSelected({ id: 1 })).toBe(false)
			expect(ds.isRowIndeterminate({ id: 1 })).toBe(true)
		})

		it('does not prematurely promote server parent to selected while unloaded children remain on another page', async () => {
			const pages: Record<number, any[]> = {
				1: [
					{ id: 1, parentId: null, name: 'Folder', __treeNode: { id: 1, parentId: null, depth: 0, hasChildren: true, childCount: 2, isExpanded: true } },
					{ id: 2, parentId: 1, name: 'Child 1', __treeNode: { id: 2, parentId: 1, depth: 1, hasChildren: false, isExpanded: false } },
				],
				2: [
					{ id: 3, parentId: 1, name: 'Child 2', __treeNode: { id: 3, parentId: 1, depth: 1, hasChildren: false, isExpanded: false } },
				],
			}
			const dp = new CTreeServerDataProvider({ idKey: 'id', parentKey: 'parentId', pageSize: 2 })
			await dp.setPageDataHandler(async (page) => ({
				rows: pages[page] || [],
				rowCount: 3,
			}))

			const ds = useVirtualDataset({
				dataProvider: dp,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 80,
				buffer: 0,
				pageSize: 2,
			})

			await nextTick()
			// Select only loaded Child 1 while Child 2 is still unloaded on page 2
			ds.toggleRow(pages[1][1])
			expect(ds.isRowSelected({ id: 2 })).toBe(true)
			expect(ds.isRowSelected({ id: 1 })).toBe(false)
			expect(ds.isRowIndeterminate({ id: 1 })).toBe(true)

			// Scroll to load page 2 (Child 2)
			ds.onScroll({ target: { scrollTop: 40, clientHeight: 80 } } as any)
			await nextTick()
			await new Promise(resolve => setTimeout(resolve, 30))
			await nextTick()

			// Select Child 2 -> now all children are loaded and selected -> Folder promotes to selected!
			ds.toggleRow(pages[2][0])
			expect(ds.isRowSelected({ id: 1 })).toBe(true)
			expect(ds.isRowIndeterminate({ id: 1 })).toBe(false)
		})

		it.each([
			{ name: 'default KDatatable', preset: 'default' as const, Checkbox: KCheckboxDefault },
			{ name: 'modern KDatatable', preset: 'modern' as const, Checkbox: KCheckboxModern },
		])('wires row indeterminate state into $name DOM checkboxes', async ({ preset, Checkbox }) => {
			const origUseAppConfig = (globalThis as any).useAppConfig
			if (preset === 'modern') {
				registerPresetComponents('modern', {
					'./components/KDatatable/KDatatable.vue': KDatatableModern
				})
			}
			;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: preset } })
			try {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true,
				pageSize: 50,
			})
			dp.setData([
				{ id: 1, parentId: null, name: 'Documents' },
				{ id: 2, parentId: 1, name: 'Resume.pdf' },
				{ id: 3, parentId: 1, name: 'CoverLetter.docx' },
			])

			const selectedRows = ref<any[]>([])
			const selectAll = ref(false)
			const unselectedRows = ref<any[]>([])

			const wrapper = mount(KDatatableGlobal as any, {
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
					components: { KCheckbox: Checkbox },
					stubs: {
						KGrid: { template: '<div><slot /></div>' },
						KLoader: { template: '<div />' },
						KTooltip: { template: '<div><slot /></div>' },
						KButton: { template: '<button><slot /></button>' },
						KIcon: { template: '<i />' },
						KBulkActions: { template: '<div />' },
						KPagination: { template: '<div />' },
					},
				},
			})

			await nextTick()
			const rowCheckboxFor = (text: string) => {
				const row = wrapper.findAll('tbody tr').find(tr => tr.text().includes(text))
				expect(row, `Row "${text}" should be rendered`).toBeDefined()
				return row!.find('.KCheckbox')
			}

			// Select one child -> parent checkbox becomes aria-checked="mixed"
			await rowCheckboxFor('Resume.pdf').find('input[type="checkbox"]').trigger('change')
			await nextTick()
			expect(rowCheckboxFor('Resume.pdf').attributes('aria-checked')).toBe('true')
			expect(rowCheckboxFor('Documents').attributes('aria-checked')).toBe('mixed')

			// Select remaining child -> parent checkbox becomes aria-checked="true"
			await rowCheckboxFor('CoverLetter.docx').find('input[type="checkbox"]').trigger('change')
			await nextTick()
			expect(rowCheckboxFor('Documents').attributes('aria-checked')).toBe('true')
			} finally {
				;(globalThis as any).useAppConfig = origUseAppConfig
				clearPresetComponentCache()
			}
		})
	})
})

