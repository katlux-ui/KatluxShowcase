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

		await wrapper.setProps({ currentPage: 2, pageSize: 1, search: 'A', layout: 'list', columns: 2 })
		await wrapper.setProps({ selectedRows: [{ id: 2 }], selectAll: true })

		// Filter change resets selectAll
		await dp.setFilter({ name: 'A' } as any)
		expect(wrapper.vm.selectAll).toBe(false)

		wrapper.vm.selectAll = true
		await wrapper.vm.$nextTick()
		wrapper.vm.setLayout('grid')
		wrapper.vm.setLayout('list')
		wrapper.vm.setColumns(5)

		await wrapper.setProps({ virtualScroll: true, currentPage: 1 })
		wrapper.unmount()

		// Test page & itemsPerPage aliases + initial selectAll: true
		const wrapper2 = mount(Comp, {
			props: {
				dataProvider: dp,
				selectAll: true
			}
		})
		await wrapper2.setProps({ page: 2, itemsPerPage: 1 })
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
		expect(emittedNames).not.toContain('update:page')
		expect(emittedNames).not.toContain('page-change')
		expect(emittedNames).not.toContain('update:itemsPerPage')
		expect(emittedNames).not.toContain('search-change')

		wrapper.unmount()
	})
})

