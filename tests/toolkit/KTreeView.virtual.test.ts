import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KTreeView from '../../packages/katlux-toolkit/src/runtime/components/KTreeView/KTreeView.global.vue'
import KDatatable from '../../packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.global.vue'
import { CTreeClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CTreeClientDataProvider'

describe('KTreeView Virtualization for Massive Hierarchies Unit Tests (TASK-001 & TASK-002)', () => {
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
	// Generate a 50,000 node hierarchical dataset: 50 root nodes, each having 10 categories, each having 100 leaf items
	const generate50kHierarchy = () => {
		const nodes: Array<{ id: string | number; parentId: string | number | null; name: string; type: string }> = []
		let id = 1

		for (let r = 1; r <= 50; r++) {
			const rootId = id++
			nodes.push({ id: rootId, parentId: null, name: `Root Region ${r}`, type: 'region' })
			for (let c = 1; c <= 10; c++) {
				const catId = id++
				nodes.push({ id: catId, parentId: rootId, name: `Category ${r}-${c}`, type: 'category' })
				for (let item = 1; item <= 99; item++) {
					const itemId = id++
					nodes.push({ id: itemId, parentId: catId, name: `Item ${r}-${c}-${item}`, type: 'item' })
				}
			}
		}
		return nodes
	}

	it('renders only ~20-30 DOM elements when virtualizing 50,000 nodes with all roots expanded', async () => {
		const nodes = generate50kHierarchy()
		expect(nodes.length).toBeGreaterThanOrEqual(50000)

		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 100000,
			expandedByDefault: true
		})
		dp.setData(nodes)

		const columns = [
			{ field: 'name', header: 'Node Name' },
			{ field: 'type', header: 'Type' }
		]

		const wrapper = mount(KTreeView, {
			props: {
				dataProvider: dp,
				columns,
				treeColumnIndex: 0,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 500,
				buffer: 5
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// The table should have .is-virtual-scroll class
		const table = wrapper.find('.k-datatable')
		expect(table.classes()).toContain('is-virtual-scroll')

		// Despite 50,000 nodes being in the tree and expanded, the DOM must ONLY mount ~20-35 rows
		const renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows.length).toBeLessThan(35)
		expect(renderedRows.length).toBeGreaterThan(15)

		// Verify indentation uses --tree-node-depth CSS property
		const treeCell = wrapper.find('.tree-cell')
		expect(treeCell.exists()).toBe(true)
		expect(treeCell.attributes('style')).toContain('--tree-node-depth')
	})

	it('preserves node expansion toggle and updates virtual window', async () => {
		const nodes = [
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 2, parentId: 1, name: 'Child 1.1' },
			{ id: 3, parentId: 1, name: 'Child 1.2' },
			{ id: 4, parentId: null, name: 'Root 2' }
		]
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false
		})
		dp.setData(nodes)

		const columns = [{ field: 'name', header: 'Name' }]

		const wrapper = mount(KTreeView, {
			props: {
				dataProvider: dp,
				columns,
				treeColumnIndex: 0,
				virtualScroll: true
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Initially collapsed: only roots 1 and 4 are visible
		let rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBe(2)

		// Expand Root 1
		dp.toggleNode(1)
		await wrapper.vm.$nextTick()

		rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBe(4)
	})

	it('maintains checkbox selection across virtualized tree nodes', async () => {
		const nodes = [
			{ id: 1, parentId: null, name: 'Node 1' },
			{ id: 2, parentId: null, name: 'Node 2' }
		]
		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId'
		})
		dp.setData(nodes)

		const selectedRows = [nodes[0]]
		const wrapper = mount(KTreeView, {
			props: {
				dataProvider: dp,
				columns: [{ field: 'name', header: 'Name' }],
				bulkActions: [{ label: 'Delete', action: () => {} }],
				selectedRows,
				selectAll: false,
				virtualScroll: true
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Row 1 should have selected class
		const renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows[0].classes()).toContain('selected')
		expect(renderedRows[1].classes()).not.toContain('selected')
	})
})
