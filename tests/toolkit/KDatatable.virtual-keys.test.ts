import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, ref, h, markRaw } from 'vue'
import KDatatableModern from '#preset-modern/components/KDatatable/KDatatable.vue'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'
import { registerPresetComponents, clearPresetComponentCache } from '#toolkit/composables/usePresetComponent'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'

describe('KDatatable Virtual Mode Row Keys & Local State (TASK-026-1-2 / BUG-005)', () => {
	let consoleErrorSpy: any
	let consoleWarnSpy: any
	const origUseAppConfig = (globalThis as any).useAppConfig

	beforeEach(() => {
		consoleErrorSpy = vi.spyOn(console, 'error')
		consoleWarnSpy = vi.spyOn(console, 'warn')
	})

	afterEach(() => {
		;(globalThis as any).useAppConfig = origUseAppConfig
		clearPresetComponentCache()
		expect(consoleErrorSpy).not.toHaveBeenCalled()
		expect(consoleWarnSpy).not.toHaveBeenCalled()
		consoleErrorSpy.mockRestore()
		consoleWarnSpy.mockRestore()
	})

	// Stateful cell component to test local component state persistence across sorts and re-renders
	const RawStatefulCell = defineComponent({
		name: 'StatefulCell',
		props: {
			row: { type: Object, required: true },
			field: { type: String, required: true },
			value: { type: [String, Number], default: '' }
		},
		setup(props) {
			const isExpanded = ref(false)
			return () => h('div', { class: 'stateful-cell', 'data-row-id': props.row.id }, [
				h('span', { class: 'cell-name' }, props.row.name),
				h('button', {
					class: 'toggle-btn',
					onClick: () => { isExpanded.value = !isExpanded.value }
				}, isExpanded.value ? 'Collapse' : 'Expand'),
				isExpanded.value ? h('div', { class: 'expanded-detail' }, `Detail for ${props.row.id}`) : null
			])
		}
	})
	const StatefulCell = markRaw(RawStatefulCell)

	const defaultStubs = {
		KGrid: { template: '<div class="k-grid"><slot /></div>' },
		KLoader: { template: '<div class="k-loader" />' },
		KCheckbox: { template: '<input type="checkbox" />' },
		KTooltip: { template: '<div><slot /></div>' },
		KButton: { template: '<button><slot /></button>' },
		KIcon: { template: '<i />' },
		KBulkActions: { template: '<div class="k-bulk-actions" />' },
		KPagination: { template: '<div class="k-pagination" />' }
	}

	const baseProps = (dp: any, overrides = {}) => ({
		dataProvider: dp,
		visibleFields: ['id', 'name'],
		rowActions: [],
		bulkActions: [],
		selectedRows: [],
		selectAll: false,
		virtualScroll: true,
		itemHeight: 40,
		viewportHeight: 400,
		buffer: 5,
		...overrides
	})

	const getVNodeKey = (rowWrapper: any) => {
		return (rowWrapper.element as any)?.__vnode?.key ?? rowWrapper.vnode?.key
	}

	it('assigns Vue VNode keys from record id (not viewport slot index), and updates keys across sorts', async () => {
		const items = [
			{ id: 101, name: 'Alice' },
			{ id: 102, name: 'Bob' },
			{ id: 103, name: 'Charlie' },
			{ id: 104, name: 'David' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: baseProps(dp),
			global: { stubs: defaultStubs }
		})
		await wrapper.vm.$nextTick()

		// Initial keys must match record IDs
		let trs = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(trs.length).toBe(4)
		expect(trs.map(r => getVNodeKey(r))).toEqual([101, 102, 103, 104])

		// Sort descending
		dp.setSortList([{ field: 'id', direction: 'desc' }], true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		trs = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(trs.length).toBe(4)
		// Keys must follow the new record order, NOT remaining [101, 102, 103, 104] or [0, 1, 2, 3]
		expect(trs.map(r => getVNodeKey(r))).toEqual([104, 103, 102, 101])
	})

	it('respects custom idKey and _id when id is absent', async () => {
		const items = [
			{ uuid: 'usr_alpha', name: 'Alpha' },
			{ uuid: 'usr_beta', name: 'Beta' },
			{ uuid: 'usr_gamma', name: 'Gamma' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 10, idKey: 'uuid' } as any)
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: baseProps(dp, { visibleFields: ['name'] }),
			global: { stubs: defaultStubs }
		})
		await wrapper.vm.$nextTick()

		const trs = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(trs.map(r => getVNodeKey(r))).toEqual(['usr_alpha', 'usr_beta', 'usr_gamma'])
	})

	it('falls back to global virtual index (startIndex + index) when rows have no ID, avoiding key=0 recycling', async () => {
		// Dataset without IDs
		const items = Array.from({ length: 100 }, (_, i) => ({
			name: `Item ${i + 1}`
		}))
		const dp = new CFlatClientDataProvider({ pageSize: 100 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: baseProps(dp, { visibleFields: ['name'], buffer: 2 }),
			global: { stubs: defaultStubs }
		})
		await wrapper.vm.$nextTick()

		// Top of list: keys start at startIndex (0)
		let trs = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(getVNodeKey(trs[0])).toBe(0)

		// Scroll deep to row 50 (scrollTop = 50 * 40 = 2000)
		const container = wrapper.find('.datatable-container')
		container.element.scrollTop = 2000
		await container.trigger('scroll')
		await wrapper.vm.$nextTick()

		trs = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		// rawRow = 2000 / 40 = 50; buffer = 2 -> startIndex = 48
		// In BUG-005, the key was 0, 1, 2... which caused Vue to recycle slot 0 DOM
		// Now keys must be the global virtual indices: 48, 49, 50...
		expect(getVNodeKey(trs[0])).toBe(48)
		expect(getVNodeKey(trs[1])).toBe(49)
		expect(getVNodeKey(trs[2])).toBe(50)
		expect(trs.every(r => (getVNodeKey(r) as number) >= 48)).toBe(true)
	})

	it('preserves row-level local state on the record across sort mutations instead of retaining slot position', async () => {
		const items = [
			{ id: 1, name: 'Alice' },
			{ id: 2, name: 'Bob' },
			{ id: 3, name: 'Charlie' },
			{ id: 4, name: 'David' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: baseProps(dp, {
				cellSlots: {
					'cell-name': StatefulCell
				}
			}),
			global: { stubs: defaultStubs }
		})
		await wrapper.vm.$nextTick()

		// Row 2 (Bob, id 2) is at slot index 1
		let rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows[1].find('.cell-name').text()).toBe('Bob')

		// Expand detail on Bob (id 2)
		const bobToggle = rows[1].find('.toggle-btn')
		await bobToggle.trigger('click')

		// Bob now has local state: .expanded-detail
		expect(rows[1].find('.expanded-detail').exists()).toBe(true)
		expect(rows[1].find('.expanded-detail').text()).toBe('Detail for 2')

		// Other rows do NOT have expanded detail
		expect(rows[0].find('.expanded-detail').exists()).toBe(false)
		expect(rows[2].find('.expanded-detail').exists()).toBe(false)
		expect(rows[3].find('.expanded-detail').exists()).toBe(false)

		// Now sort descending by id: new order is David(4), Charlie(3), Bob(2), Alice(1)
		// Bob (id 2) now moves from slot index 1 to slot index 2!
		dp.setSortList([{ field: 'id', direction: 'desc' }], true)
		await wrapper.vm.$nextTick()
		await wrapper.vm.$nextTick()

		rows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(rows.length).toBe(4)

		// Slot index 0 is David (id 4)
		expect(rows[0].find('.cell-name').text()).toBe('David')
		expect(rows[0].find('.expanded-detail').exists()).toBe(false)

		// Slot index 1 is Charlie (id 3)
		expect(rows[1].find('.cell-name').text()).toBe('Charlie')
		expect(rows[1].find('.expanded-detail').exists()).toBe(false)

		// Slot index 2 is now Bob (id 2)!
		expect(rows[2].find('.cell-name').text()).toBe('Bob')
		// CRITICAL: Local state MUST follow Bob to slot index 2, not stay at slot index 1!
		expect(rows[2].find('.expanded-detail').exists()).toBe(true)
		expect(rows[2].find('.expanded-detail').text()).toBe('Detail for 2')

		// Slot index 3 is Alice (id 1)
		expect(rows[3].find('.cell-name').text()).toBe('Alice')
		expect(rows[3].find('.expanded-detail').exists()).toBe(false)
	})

	it('verifies modern preset parity for row keys and fallback virtual index keys', async () => {
		const items = Array.from({ length: 50 }, (_, i) => ({
			name: `Modern Item ${i + 1}`
		}))
		const dp = new CFlatClientDataProvider({ pageSize: 50 })
		dp.setData(items)

		registerPresetComponents('modern', {
			'./components/KDatatable/KDatatable.vue': KDatatableModern
		})
		;(globalThis as any).useAppConfig = () => ({ katluxToolkit: { activePreset: 'modern' } })

		const wrapper = mount(KDatatableGlobal, {
			props: baseProps(dp, {
				visibleFields: ['name'],
				itemHeight: 50,
				viewportHeight: 500,
				buffer: 2
			}),
			global: { stubs: defaultStubs }
		})
		await wrapper.vm.$nextTick()

		const container = wrapper.find('.k-datatable-wrapper')
		container.element.scrollTop = 1000 // 1000 / 50 = row 20; buffer 2 -> startIndex 18
		await container.trigger('scroll')
		await wrapper.vm.$nextTick()

		const trs = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(getVNodeKey(trs[0])).toBe(18)
		expect(getVNodeKey(trs[1])).toBe(19)
	})

	it('works consistently through KDatatableGlobal wrapper', async () => {
		const items = [
			{ id: 'usr_1', name: 'User One' },
			{ id: 'usr_2', name: 'User Two' }
		]
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)

		const wrapper = mount(KDatatableGlobal, {
			props: {
				dataProvider: dp,
				visibleFields: ['name'],
				virtualScroll: true,
				itemHeight: 40,
				viewportHeight: 400
			},
			global: { stubs: defaultStubs }
		})
		await wrapper.vm.$nextTick()

		const trs = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
		expect(trs.map(r => getVNodeKey(r))).toEqual(['usr_1', 'usr_2'])
	})
})
