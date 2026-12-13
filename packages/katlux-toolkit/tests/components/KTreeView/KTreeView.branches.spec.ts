import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { CTreeClientDataProvider } from '@katlux/providers'
import { useKTreeViewLogic, type KTreeViewProps } from '../../../src/runtime/components/KTreeView/KTreeView.logic'

describe('KTreeView.logic branch coverage', () => {
	it('handles virtualScroll selectAllScope override, watches, toggleNode, and toggleRowSelection', async () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const dp = new CTreeClientDataProvider({
			data: [
				{ id: 1, parentId: null, name: 'Root' },
				{ id: 2, parentId: 1, name: 'Child' }
			],
			idKey: 'id',
			parentKey: 'parentId'
		} as any)
		await dp.setData([
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child' }
		])

		const emit = vi.fn()
		const Comp = defineComponent({
			props: {
				dataProvider: { type: Object, required: true },
				columns: { type: Array, required: true },
				treeColumnIndex: { type: Number, default: 0 },
				parentKey: { type: String, default: 'parentId' },
				idKey: { type: String, default: 'id' },
				virtualScroll: Boolean,
				selectAllScope: String,
				selectedRows: Array,
				selectAll: Boolean,
				unselectedRows: Array
			},
			setup(props) {
				return useKTreeViewLogic(props as unknown as KTreeViewProps, emit as any)
			},
			render() {
				return h('div')
			}
		})

		const wrapper = mount(Comp, {
			props: {
				dataProvider: dp,
				columns: [{ field: 'name', header: 'Name' }],
				virtualScroll: true,
				selectAllScope: 'page',
				selectAll: true,
				selectedRows: [],
				unselectedRows: []
			}
		})

		expect(warnSpy).toHaveBeenCalledWith(
			expect.stringContaining('Overriding selectAllScope to "dataset"')
		)
		expect(wrapper.vm.selectAllScope).toBe('dataset')

		await wrapper.setProps({ selectedRows: [{ id: 1 }], selectAll: false, unselectedRows: [{ id: 2 }] })
		expect(wrapper.vm.selectedRows).toEqual([{ id: 1 }])
		expect(wrapper.vm.selectAll).toBe(false)
		expect(wrapper.vm.unselectedRows).toEqual([{ id: 2 }])
		expect(emit).toHaveBeenCalledWith('update:selectedRows', [{ id: 1 }])
		expect(emit).toHaveBeenCalledWith('update:selectAll', false)
		expect(emit).toHaveBeenCalledWith('update:unselectedRows', [{ id: 2 }])

		await wrapper.setProps({ selectAll: true, unselectedRows: [] })
		expect(wrapper.vm.selectAll).toBe(true)
		expect(wrapper.vm.unselectedRows).toEqual([])
		expect(wrapper.vm.isRowSelected({ id: 1, parentId: null, name: 'Root' })).toBe(true)
		expect(wrapper.vm.isRowSelected({ id: 2, parentId: 1, name: 'Child' })).toBe(true)

		// Dataset scope toggleRowSelection excludes the entire branch, then re-includes it
		wrapper.vm.toggleRowSelection({ id: 1, parentId: null, name: 'Root' })
		expect(wrapper.vm.unselectedRows.map((r: any) => r.id)).toEqual([1, 2])
		expect(wrapper.vm.isRowSelected({ id: 1, parentId: null, name: 'Root' })).toBe(false)
		expect(wrapper.vm.isRowSelected({ id: 2, parentId: 1, name: 'Child' })).toBe(false)

		wrapper.vm.toggleRowSelection({ id: 1, parentId: null, name: 'Root' })
		expect(wrapper.vm.unselectedRows).toEqual([])
		expect(wrapper.vm.isRowSelected({ id: 1, parentId: null, name: 'Root' })).toBe(true)
		expect(wrapper.vm.isRowSelected({ id: 2, parentId: 1, name: 'Child' })).toBe(true)

		// toggleNode expands via provider and emits node-toggle + update:expandedNodes
		wrapper.vm.toggleNode(1)
		expect(dp.expandedNodes.has(1)).toBe(true)
		expect(wrapper.vm.expandedNodes.has(1)).toBe(true)
		expect(emit).toHaveBeenCalledWith('node-toggle', 1)
		expect(emit).toHaveBeenCalledWith('update:expandedNodes', dp.expandedNodes)

		warnSpy.mockRestore()
		wrapper.unmount()
	})

	it('warns when toggleNode is called on a provider without toggleNode', () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const emit = vi.fn()
		const mockDp: any = {
			pageData: [],
			subscribe: vi.fn(() => () => {})
		}
		const logic = useKTreeViewLogic({
			dataProvider: mockDp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id'
		}, emit as any)
		logic.toggleNode(1)
		expect(warnSpy).toHaveBeenCalledWith('DataProvider does not support toggleNode')
		expect(emit).toHaveBeenCalledWith('node-toggle', 1)
		expect(emit).not.toHaveBeenCalledWith('update:expandedNodes', expect.anything())
		warnSpy.mockRestore()
	})

	it('handles toggleRowSelection in page scope (select and deselect whole branch)', async () => {
		const dp = new CTreeClientDataProvider({
			data: [
				{ id: 1, parentId: null, name: 'Root' },
				{ id: 2, parentId: 1, name: 'Child' }
			],
			idKey: 'id',
			parentKey: 'parentId'
		} as any)
		await dp.setData([
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child' }
		])
		const logic = useKTreeViewLogic({
			dataProvider: dp,
			columns: [{ field: 'name', header: 'Name' }],
			treeColumnIndex: 0,
			parentKey: 'parentId',
			idKey: 'id',
			selectAllScope: 'page',
			selectAll: false
		})
		expect(logic.selectAllScope.value).toBe('page')

		logic.toggleRowSelection({ id: 1, parentId: null, name: 'Root' })
		expect(logic.selectedRows.value.map((r: any) => r.id)).toEqual([1, 2])
		expect(logic.isRowSelected({ id: 1 })).toBe(true)
		expect(logic.isRowSelected({ id: 2 })).toBe(true)

		logic.toggleRowSelection({ id: 1, parentId: null, name: 'Root' })
		expect(logic.selectedRows.value).toEqual([])
		expect(logic.isRowSelected({ id: 1 })).toBe(false)
		expect(logic.isRowSelected({ id: 2 })).toBe(false)
	})
})

