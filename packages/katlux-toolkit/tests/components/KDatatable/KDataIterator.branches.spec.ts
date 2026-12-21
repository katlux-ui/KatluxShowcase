import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { CFlatClientDataProvider } from '@katlux/providers'
import {
	normalizeIteratorColumns,
	useKDataIteratorLogic,
	type KDataIteratorProps
} from '../../../src/runtime/components/KDatatable/KDataIterator.logic'

describe('KDataIterator.logic branch coverage', () => {
	it('normalizes columns with valid and invalid inputs', () => {
		expect(normalizeIteratorColumns(undefined)).toBe(3)
		expect(normalizeIteratorColumns(0)).toBe(3)
		expect(normalizeIteratorColumns(-2)).toBe(3)
		expect(normalizeIteratorColumns('abc')).toBe(3)
		expect(normalizeIteratorColumns(4.8)).toBe(4)
		expect(normalizeIteratorColumns('2')).toBe(2)
	})

	it('syncs props, watches, layout, columns, and selection state', async () => {
		const dp = new CFlatClientDataProvider({
			data: [
				{ id: 1, name: 'A' },
				{ id: 2, name: 'B' },
				{ id: 3, name: 'C' }
			],
			idKey: 'id',
			pageSize: 2
		} as any)
		await dp.setData([
			{ id: 1, name: 'A' },
			{ id: 2, name: 'B' },
			{ id: 3, name: 'C' }
		])

		const emit = vi.fn()
		const Comp = defineComponent({
			props: {
				dataProvider: { type: Object, required: true },
				currentPage: Number,
				page: Number,
				pageSize: Number,
				itemsPerPage: Number,
				search: String,
				selectedRows: Array,
				selectAll: Boolean,
				virtualScroll: Boolean,
				layout: String,
				columns: [Number, String]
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
				selectedRows: [{ id: 1 }],
				selectAll: false,
				layout: 'grid',
				columns: 4
			}
		})

		expect(wrapper.vm.activeLayout).toBe('grid')
		expect(wrapper.vm.activeColumns).toBe(4)
		expect(wrapper.vm.selectedRows).toEqual([{ id: 1 }])

		await wrapper.setProps({ pageSize: 1, search: 'A', layout: 'list', columns: 2 })
		expect(dp.pageSize).toBe(1)
		expect(dp.currentPage).toBe(1)
		expect(wrapper.vm.activeLayout).toBe('list')
		expect(wrapper.vm.activeColumns).toBe(2)
		expect(emit).toHaveBeenCalledWith('update:search', 'A')

		await wrapper.setProps({ currentPage: 2 })
		expect(dp.currentPage).toBe(2)

		await wrapper.setProps({ selectedRows: [{ id: 2 }] })
		expect(wrapper.vm.selectedRows).toEqual([{ id: 2 }])

		await wrapper.setProps({ selectAll: true })
		expect(wrapper.vm.selectAll).toBe(true)

		// Filter change resets selectAll & selectedRows and emits updates
		await dp.setFilter({ name: 'A' } as any)
		await wrapper.vm.$nextTick()
		expect(wrapper.vm.selectAll).toBe(false)
		expect(wrapper.vm.selectedRows).toEqual([])
		expect(emit).toHaveBeenCalledWith('update:selectAll', false)
		expect(emit).toHaveBeenCalledWith('update:selectedRows', [])
		expect(emit).toHaveBeenCalledWith('update:filter', { name: 'A' })

		// Command-driven dataset selectAll clears selectedRows and emits update:selectAll
		wrapper.vm.setSelectAllScope('dataset')
		wrapper.vm.setSelectedRows([{ id: 1 }])
		emit.mockClear()
		wrapper.vm.handleSelectAll()
		await wrapper.vm.$nextTick()
		expect(wrapper.vm.selectAll).toBe(true)
		expect(wrapper.vm.selectedRows).toEqual([])
		expect(emit).toHaveBeenCalledWith('update:selectAll', true)
		expect(emit).toHaveBeenCalledWith('update:selectedRows', [])

		wrapper.vm.setLayout('grid')
		expect(wrapper.vm.activeLayout).toBe('grid')
		expect(emit).toHaveBeenCalledWith('update:layout', 'grid')

		wrapper.vm.setLayout('list')
		expect(wrapper.vm.activeLayout).toBe('list')
		expect(emit).toHaveBeenCalledWith('update:layout', 'list')

		wrapper.vm.setColumns(5)
		expect(wrapper.vm.activeColumns).toBe(5)
		expect(emit).toHaveBeenCalledWith('update:columns', 5)

		// virtualScroll suppresses update:currentPage emission when page changes
		const pageEmitsBeforeVirtual = emit.mock.calls.filter(([e]) => e === 'update:currentPage').length
		await wrapper.setProps({ virtualScroll: true, currentPage: 1 })
		expect(dp.currentPage).toBe(1)
		expect(emit.mock.calls.filter(([e]) => e === 'update:currentPage')).toHaveLength(pageEmitsBeforeVirtual)
		wrapper.unmount()

		// Test page & itemsPerPage aliases + initial selectAll: true
		const dp2 = new CFlatClientDataProvider({
			data: [
				{ id: 1, name: 'A' },
				{ id: 2, name: 'B' },
				{ id: 3, name: 'C' }
			],
			idKey: 'id',
			pageSize: 2
		} as any)
		await dp2.setData([
			{ id: 1, name: 'A' },
			{ id: 2, name: 'B' },
			{ id: 3, name: 'C' }
		])
		const wrapper2 = mount(Comp, {
			props: {
				dataProvider: dp2,
				selectAll: true
			}
		})
		expect(wrapper2.vm.selectAll).toBe(true)
		await wrapper2.setProps({ itemsPerPage: 1 })
		expect(dp2.pageSize).toBe(1)
		await wrapper2.setProps({ page: 2 })
		expect(dp2.currentPage).toBe(2)
		wrapper2.unmount()
	})

	it('emits canonical update events once without legacy aliases', async () => {
		const dp = new CFlatClientDataProvider({
			data: [
				{ id: 1, name: 'A' },
				{ id: 2, name: 'B' },
				{ id: 3, name: 'C' }
			],
			idKey: 'id',
			pageSize: 1
		} as any)
		await dp.setData([
			{ id: 1, name: 'A' },
			{ id: 2, name: 'B' },
			{ id: 3, name: 'C' }
		])

		const emit = vi.fn()
		const Comp = defineComponent({
			props: {
				dataProvider: { type: Object, required: true },
				search: String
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
				search: ''
			}
		})

		dp.setPageSize(2)
		await wrapper.vm.$nextTick()
		dp.setCurrentPage(2)
		await wrapper.vm.$nextTick()
		await wrapper.setProps({ search: 'A' })

		const emittedNames = emit.mock.calls.map(([eventName]) => eventName)
		expect(emittedNames.filter(name => name === 'update:currentPage')).toHaveLength(1)
		expect(emittedNames.filter(name => name === 'update:pageSize')).toHaveLength(1)
		expect(emittedNames.filter(name => name === 'update:search')).toHaveLength(1)
		expect(emit).toHaveBeenCalledWith('update:pageSize', 2)
		expect(emit).toHaveBeenCalledWith('update:currentPage', 2)
		expect(emit).toHaveBeenCalledWith('update:search', 'A')
		expect(emittedNames).not.toContain('update:page')
		expect(emittedNames).not.toContain('page-change')
		expect(emittedNames).not.toContain('update:itemsPerPage')
		expect(emittedNames).not.toContain('search-change')

		wrapper.unmount()
	})
})

