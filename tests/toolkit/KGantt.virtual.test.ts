import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KGantt from '../../packages/katlux-toolkit/src/runtime/components/KGantt/KGantt.global.vue'
import KTreeView from '../../packages/katlux-toolkit/src/runtime/components/KTreeView/KTreeView.global.vue'
import KDatatable from '../../packages/katlux-toolkit/src/runtime/components/KDatatable/KDatatable.global.vue'
import { CTreeClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CTreeClientDataProvider'

describe('KGantt Virtual Scrolling Unit Tests', () => {
	const defaultGlobal = {
		components: {
			KTreeView,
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

	const generateGanttDataset = (count: number = 500) => {
		const data: any[] = []
		let id = 1
		for (let i = 1; i <= count / 10; i++) {
			const deptId = id++
			data.push({
				id: deptId,
				parentId: null,
				resource: `Department ${i}`,
				tasks: [
					{ id: `d-${deptId}`, title: `Milestone ${i}`, startDate: '2026-03-01', endDate: '2026-03-10' }
				]
			})
			for (let j = 1; j <= 9; j++) {
				const resId = id++
				data.push({
					id: resId,
					parentId: deptId,
					resource: `Team Member ${i}.${j}`,
					tasks: [
						{ id: `t-${resId}`, title: `Task ${resId}`, startDate: '2026-03-02', endDate: '2026-03-08' }
					]
				})
			}
		}
		return data
	}

	it('renders only a small window of DOM rows when virtualizing 500+ resource rows', async () => {
		const dataset = generateGanttDataset(500)
		expect(dataset.length).toBe(500)

		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 1000,
			expandedByDefault: true
		})
		dp.setData(dataset)

		const columns = [
			{ field: 'resource', header: 'Resource' }
		]

		const wrapper = mount(KGantt, {
			props: {
				dataProvider: dp,
				columns,
				treeColumnIndex: 0,
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 500,
				buffer: 5,
				startDate: '2026-03-01',
				endDate: '2026-03-31',
				mode: 'date'
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// KGantt root should have .is-virtual-scroll class
		const ganttRoot = wrapper.find('.KGantt')
		expect(ganttRoot.classes()).toContain('is-virtual-scroll')

		// Nested KDatatable should also receive .is-virtual-scroll class
		const table = wrapper.find('.k-datatable')
		expect(table.classes()).toContain('is-virtual-scroll')

		// Despite 500 rows in dataset, DOM renders only ~20-35 rows
		const renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(renderedRows.length).toBeLessThan(40)
		expect(renderedRows.length).toBeGreaterThan(10)

		// Timeline ruler header should be present in thead
		const ruler = wrapper.find('.gantt-ruler')
		expect(ruler.exists()).toBe(true)

		// Timeline cell should be rendered in visible rows
		const timelineCells = wrapper.findAll('.gantt-cell')
		expect(timelineCells.length).toBeGreaterThan(0)
	})

	it('toggles node expansion in virtual mode and dynamically adjusts visible window', async () => {
		const dataset = [
			{
				id: 1,
				parentId: null,
				resource: 'Parent Team',
				tasks: [{ id: 'p1', title: 'Parent Task', startDate: '2026-03-01', endDate: '2026-03-10' }]
			},
			{
				id: 2,
				parentId: 1,
				resource: 'Child Member A',
				tasks: [{ id: 'c1', title: 'Child Task A', startDate: '2026-03-02', endDate: '2026-03-05' }]
			},
			{
				id: 3,
				parentId: 1,
				resource: 'Child Member B',
				tasks: [{ id: 'c2', title: 'Child Task B', startDate: '2026-03-04', endDate: '2026-03-08' }]
			},
			{
				id: 4,
				parentId: null,
				resource: 'Standalone Team',
				tasks: [{ id: 's1', title: 'Standalone Task', startDate: '2026-03-01', endDate: '2026-03-10' }]
			}
		]

		const dp = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: false
		})
		dp.setData(dataset)

		const columns = [{ field: 'resource', header: 'Resource' }]

		const wrapper = mount(KGantt, {
			props: {
				dataProvider: dp,
				columns,
				treeColumnIndex: 0,
				virtualScroll: true,
				startDate: '2026-03-01',
				endDate: '2026-03-31'
			},
			global: defaultGlobal
		})

		await wrapper.vm.$nextTick()

		// Initially collapsed: only 2 root rows visible (id: 1 and id: 4)
		let rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBe(2)

		// Expand parent node
		dp.toggleNode(1)
		await wrapper.vm.$nextTick()

		// Expanded: 4 rows visible
		rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBe(4)
	})
})
