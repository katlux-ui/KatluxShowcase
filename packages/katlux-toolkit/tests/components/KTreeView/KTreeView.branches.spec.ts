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

		expect(warnSpy).toHaveBeenCalled()
		await wrapper.setProps({ selectedRows: [{ id: 1 }], selectAll: false, unselectedRows: [{ id: 2 }] })
		await wrapper.setProps({ selectAll: true, unselectedRows: [] })

		// Dataset scope toggleRowSelection (exclude then re-include)
		wrapper.vm.toggleRowSelection({ id: 1, parentId: null, name: 'Root' })
		expect(wrapper.vm.unselectedRows.length).toBeGreaterThan(0)
		wrapper.vm.toggleRowSelection({ id: 1, parentId: null, name: 'Root' })
		expect(wrapper.vm.unselectedRows).toEqual([])

		// toggleNode
		wrapper.vm.toggleNode(1)
		expect(emit).toHaveBeenCalledWith('node-toggle', 1)

		warnSpy.mockRestore()
		wrapper.unmount()
	})

	it('warns when toggleNode is called on a provider without toggleNode', () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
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
		})
		logic.toggleNode(1)
		expect(warnSpy).toHaveBeenCalledWith('DataProvider does not support toggleNode')
		warnSpy.mockRestore()
	})

	it('handles toggleRowSelection in page scope (select and deselect)', async () => {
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
		logic.toggleRowSelection({ id: 1, parentId: null, name: 'Root' })
		expect(logic.selectedRows.value.length).toBeGreaterThan(0)
		logic.toggleRowSelection({ id: 1, parentId: null, name: 'Root' })
		expect(logic.selectedRows.value).toEqual([])
	})
})

