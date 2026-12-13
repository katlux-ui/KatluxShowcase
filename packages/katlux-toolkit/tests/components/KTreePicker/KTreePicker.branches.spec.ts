import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { CTreeClientDataProvider } from '@katlux/providers'
import KTreePicker from '../../../src/runtime/presets/default/components/KTreePicker/KTreePicker.vue'
import { useKTreePickerLogic } from '../../../src/runtime/components/KTreePicker/KTreePicker.logic'

describe('KTreePicker.vue branch coverage', () => {
	it('renders KTreePicker, computes tree viewport height, and forwards tree events', async () => {
		const dp = new CTreeClientDataProvider({
			data: [
				{ id: 1, parentId: null, name: 'Root' },
				{ id: 2, parentId: 1, name: 'Child' }
			],
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10
		} as any)
		await dp.setData([
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child' }
		])

		const selectItem = vi.fn()
		const KComboboxStub = defineComponent({
			name: 'KCombobox',
			props: ['placeholder', 'labelField', 'maxHeight'],
			setup(_, { slots }) {
				return () => h('div', { class: 'k-combobox-stub' }, slots.default?.())
			}
		})
		const KTreeStub = defineComponent({
			name: 'KTree',
			props: ['viewportHeight', 'virtualScroll', 'searchtext'],
			emits: ['select', 'node-toggle', 'update:expandedNodes'],
			setup() {
				return () => h('div', { class: 'k-tree-stub' })
			}
		})

		const wrapper = mount(KTreePicker, {
			props: {
				dataProvider: dp,
				labelField: 'name',
				placeholder: 'Pick node',
				disabled: false,
				isOptionsOpen: true,
				searchbox: true,
				searchPlaceholder: 'Filter tree...',
				multiSelect: false,
				searchtext: '',
				filteredOptions: [],
				getSelectedContent: () => [],
				toggleDropdown: vi.fn(),
				closeDropdown: vi.fn(),
				selectItem,
				isSelected: () => false,
				loading: false,
				closeOnSelect: true,
				fullWidth: true,
				virtualScroll: true,
				itemHeight: 32,
				viewportHeight: 200
			} as any,
			global: {
				stubs: {
					KIcon: true,
					KTextbox: true,
					KCombobox: KComboboxStub,
					KTree: KTreeStub
				}
			}
		})

		// 1 visible root node * 32px itemHeight = 32px calculated height
		const treeContainer = wrapper.find('.KTreePicker__tree-container')
		expect(treeContainer.classes()).toContain('is-virtual')
		expect(wrapper.find('.KTreePicker__search').exists()).toBe(true)
		expect((wrapper.vm as any).calculatedHeight).toBe(32)
		expect((wrapper.vm as any).treeViewportHeight).toBe(32)

		// Forwarding tree select, node-toggle, and update:expandedNodes events
		const treeStub = wrapper.findComponent(KTreeStub)
		treeStub.vm.$emit('select', { id: 1, name: 'Root' })
		expect(selectItem).toHaveBeenCalledWith({ id: 1, name: 'Root' })

		dp.toggleNode(1)
		treeStub.vm.$emit('node-toggle', 1)
		expect(wrapper.emitted('node-toggle')).toEqual([[1]])
		// Expanded root exposes 2 visible rows -> 2 * 32 = 64px
		expect((wrapper.vm as any).calculatedHeight).toBe(64)

		treeStub.vm.$emit('update:expandedNodes', new Set([1]))
		expect(wrapper.emitted('update:expandedNodes')).toHaveLength(1)

		wrapper.unmount()
	})

	it('useKTreePickerLogic uses idKey fallback for valueField and emits canonical update:modelValue once', async () => {
		const dp = new CTreeClientDataProvider({
			data: [{ id: 1, parentId: null, name: 'Root', code: 'R1' }],
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10
		} as any)
		await dp.setData([{ id: 1, parentId: null, name: 'Root', code: 'R1' }])

		const emit = vi.fn()
		const logic = useKTreePickerLogic({
			dataProvider: dp,
			labelField: 'name',
			idKey: 'id',
			parentKey: 'parentId'
		} as any, emit)

		const rootNode = { id: 1, parentId: null, name: 'Root', code: 'R1' }
		logic.selectItem(rootNode)

		const emittedNames = emit.mock.calls.map(([eventName]) => eventName)
		expect(emittedNames).toEqual(['update:modelValue'])
		expect(emit).toHaveBeenCalledWith('update:modelValue', 1)
		expect(logic.selectedItems.value).toEqual([rootNode])
		expect(logic.isSelected(rootNode)).toBe(true)
		expect(emittedNames).not.toContain('change')
		expect(emittedNames).not.toContain('scroll-state-change')

		// Explicit valueField overrides idKey fallback
		const emitCustom = vi.fn()
		const customLogic = useKTreePickerLogic({
			dataProvider: dp,
			labelField: 'name',
			valueField: 'code',
			idKey: 'id',
			parentKey: 'parentId'
		} as any, emitCustom)

		customLogic.selectItem(rootNode)
		expect(emitCustom).toHaveBeenCalledWith('update:modelValue', 'R1')
	})
})
