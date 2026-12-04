import { describe, it, expect } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { CTreeClientDataProvider } from '@katlux/providers'
import { useKTreeViewLogic } from '#toolkit/components/KTreeView/KTreeView.logic'
import KTreeView from '#toolkit/components/KTreeView/KTreeView.global.vue'
import KDatatable from '#toolkit/components/KDatatable/KDatatable.global.vue'

describe('KTreeView Component & Provider Integration Tests (DEBT-005)', () => {
	const createSampleTreeData = () => [
		{ id: 1, parentId: null, name: 'Documents' },
		{ id: 2, parentId: 1, name: 'Work' },
		{ id: 3, parentId: 2, name: 'Project-A.pdf' },
		{ id: 4, parentId: 1, name: 'Personal' },
		{ id: 5, parentId: 4, name: 'Resume.docx' },
		{ id: 6, parentId: null, name: 'Pictures' },
		{ id: 7, parentId: 6, name: 'Vacation.jpg' },
	]

	it('renders only root nodes when expandedByDefault is false', () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false
		})
		dp.setData(createSampleTreeData())

		const scope = effectScope()
		const { visibleRows } = scope.run(() => useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id'
		}))!

		// Only Documents (1) and Pictures (6) are visible
		expect(visibleRows.value.length).toBe(2)
		expect(visibleRows.value.map((r: any) => r.id)).toEqual([1, 6])
		scope.stop()
	})

	it('expands child nodes when parent node is toggled', () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false
		})
		dp.setData(createSampleTreeData())

		const scope = effectScope()
		const { visibleRows, toggleNode } = scope.run(() => useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id'
		}))!

		// Toggle Documents (1)
		toggleNode(1)

		// Now Documents (1), Work (2), Personal (4), Pictures (6) should be visible
		expect(visibleRows.value.length).toBe(4)
		expect(visibleRows.value.map((r: any) => r.id)).toEqual([1, 2, 4, 6])

		// Toggle Work (2)
		toggleNode(2)
		expect(visibleRows.value.length).toBe(5)
		expect(visibleRows.value.map((r: any) => r.id)).toEqual([1, 2, 3, 4, 6])
	})

	it('hides all descendant nodes when an ancestor node is collapsed', () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: true
		})
		dp.setData(createSampleTreeData())

		const scope = effectScope()
		const { visibleRows, toggleNode } = scope.run(() => useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id'
		}))!

		// All 7 nodes initially visible
		expect(visibleRows.value.length).toBe(7)

		// Collapse Documents (1)
		toggleNode(1)

		// Nodes 2, 3, 4, 5 should be hidden; only Documents (1) and Pictures branch (6, 7) remain
		expect(visibleRows.value.length).toBe(3)
		expect(visibleRows.value.map((r: any) => r.id)).toEqual([1, 6, 7])
	})

	it('manages row selection and selectAll toggle correctly', () => {
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false
		})
		dp.setData(createSampleTreeData())

		const scope = effectScope()
		const { selectedRows, toggleRowSelection, isRowSelected, toggleSelectAll, selectAll, visibleRows } = scope.run(() => useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id',
			bulkActions: [{ action: () => {}, label: 'Delete' }]
		}))!

		const rootItem = visibleRows.value[0]
		toggleRowSelection(rootItem)
		expect(isRowSelected(rootItem)).toBe(true)
		expect(selectedRows.value.length).toBe(5)

		// Deselect
		toggleRowSelection(rootItem)
		expect(isRowSelected(rootItem)).toBe(false)
		expect(selectedRows.value.length).toBe(0)

		// Select all visible (includes collapsed descendants across both branches)
		toggleSelectAll()
		expect(selectAll.value).toBe(true)
		expect(selectedRows.value.length).toBe(7)

		// Deselect all
		toggleSelectAll()
		expect(selectAll.value).toBe(false)
		expect(selectedRows.value.length).toBe(0)
	})

	describe('Keyboard Interaction', () => {
		const defaultGlobal = {
			components: {
				KDatatable
			},
			stubs: {
				KLoader: { template: '<div class="k-loader-stub" />' },
				KCheckbox: { template: '<input type="checkbox" />' },
				KTooltip: { template: '<div><slot /></div>' },
				KButton: { template: '<button><slot /></button>' },
				KIcon: { template: '<i />' },
				KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
				KPagination: { template: '<div class="k-pagination-stub" />' },
				KGrid: { template: '<div><slot /></div>' }
			}
		}

		it('expands and collapses tree nodes via Enter and Space on tree-toggle buttons', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: false
			})
			dp.setData(createSampleTreeData())

			const wrapper = mount(KTreeView, {
				props: {
					dataProvider: dp,
					columns: [{ field: 'name', header: 'Name' }],
					treeColumnIndex: 0
				},
				global: defaultGlobal
			})

			await nextTick()

			let rows = wrapper.findAll('tbody tr:not(.empty-row)')
			expect(rows.length).toBe(2)

			const firstToggle = rows[0].find('.tree-toggle')
			expect(firstToggle.exists()).toBe(true)
			expect(firstToggle.attributes('role')).toBe('button')
			expect(firstToggle.attributes('tabindex')).toBe('0')
			expect(firstToggle.attributes('aria-expanded')).toBe('false')

			// Unrelated keys do not toggle expansion
			await firstToggle.trigger('keydown', { key: 'ArrowDown' })
			await nextTick()
			expect(wrapper.emitted('node-toggle')).toBeUndefined()

			// Enter expands Documents (1) -> reveals Work (2) and Personal (4)
			await firstToggle.trigger('keydown', { key: 'Enter' })
			await nextTick()
			expect(wrapper.emitted('node-toggle')?.at(-1)).toEqual([1])
			rows = wrapper.findAll('tbody tr:not(.empty-row)')
			expect(rows.length).toBe(4)
			expect(rows[0].find('.tree-toggle').attributes('aria-expanded')).toBe('true')

			// Space collapses Documents (1) back to 2 root rows
			await rows[0].find('.tree-toggle').trigger('keydown', { key: ' ' })
			await nextTick()
			expect(wrapper.emitted('node-toggle')?.at(-1)).toEqual([1])
			rows = wrapper.findAll('tbody tr:not(.empty-row)')
			expect(rows.length).toBe(2)
			expect(rows[0].find('.tree-toggle').attributes('aria-expanded')).toBe('false')

			wrapper.unmount()
		})

		it('navigates tree rows with ArrowDown, ArrowUp, PageDown, PageUp, Home, and End in virtual mode', async () => {
			const manyNodes = Array.from({ length: 30 }, (_, i) => ({
				id: i + 1,
				parentId: null,
				name: `Node ${i + 1}`
			}))
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 100,
				expandedByDefault: true
			})
			dp.setData(manyNodes)

			const wrapper = mount(KTreeView, {
				props: {
					dataProvider: dp,
					columns: [{ field: 'name', header: 'Name' }],
					treeColumnIndex: 0,
					virtualScroll: true,
					itemHeight: 40,
					viewportHeight: 200,
					buffer: 2
				},
				global: defaultGlobal
			})

			await nextTick()

			const container = wrapper.find('.datatable-container')
			expect(container.exists()).toBe(true)
			expect(container.attributes('tabindex')).toBe('0')

			await container.trigger('keydown', { key: 'ArrowDown' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Node 1')

			await container.trigger('keydown', { key: 'ArrowDown' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Node 2')

			await container.trigger('keydown', { key: 'ArrowUp' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Node 1')

			await container.trigger('keydown', { key: 'PageDown' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Node 6')

			await container.trigger('keydown', { key: 'PageUp' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Node 1')

			await container.trigger('keydown', { key: 'End' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Node 30')

			await container.trigger('keydown', { key: 'Home' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').text()).toContain('Node 1')

			wrapper.unmount()
		})

		it('does not apply row active-focus on ArrowDown when virtualScroll is disabled', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: false
			})
			dp.setData(createSampleTreeData())

			const wrapper = mount(KTreeView, {
				props: {
					dataProvider: dp,
					columns: [{ field: 'name', header: 'Name' }],
					treeColumnIndex: 0,
					virtualScroll: false
				},
				global: defaultGlobal
			})

			await nextTick()

			const container = wrapper.find('.datatable-container')
			await container.trigger('keydown', { key: 'ArrowDown' })
			await nextTick()
			expect(wrapper.find('tbody tr.active-focus').exists()).toBe(false)

			wrapper.unmount()
		})
	})
})
