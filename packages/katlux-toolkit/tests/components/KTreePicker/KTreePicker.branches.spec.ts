import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { CTreeClientDataProvider } from '@katlux/providers'
import KTreePicker from '../../../src/runtime/presets/default/components/KTreePicker/KTreePicker.vue'
import { useKTreePickerLogic } from '../../../src/runtime/components/KTreePicker/KTreePicker.logic'

describe('KTreePicker.vue branch coverage', () => {
	it('renders KTreePicker with dataProvider and labelField', () => {
		const dp = new CTreeClientDataProvider({
			data: [{ id: 1, parentId: null, name: 'Root' }],
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10
		} as any)

		const wrapper = mount(KTreePicker, {
			props: {
				dataProvider: dp,
				labelField: 'name',
				placeholder: 'Pick node'
			} as any,
			global: {
				stubs: { KIcon: true, KTree: true, KTextbox: true, KCombobox: true }
			}
		})

		expect(wrapper.exists()).toBe(true)
	})

	it('useKTreePickerLogic emits canonical update:modelValue once without legacy change or scroll-state-change', async () => {
		const dp = new CTreeClientDataProvider({
			data: [{ id: 1, parentId: null, name: 'Root' }],
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10
		} as any)
		await dp.setData([{ id: 1, parentId: null, name: 'Root' }])

		const emit = vi.fn()
		const logic = useKTreePickerLogic({
			dataProvider: dp,
			labelField: 'name',
			idKey: 'id',
			parentKey: 'parentId'
		} as any, emit)

		logic.selectItem({ id: 1, parentId: null, name: 'Root' })

		const emittedNames = emit.mock.calls.map(([eventName]) => eventName)
		expect(emittedNames).toEqual(['update:modelValue'])
		expect(emit).toHaveBeenCalledWith('update:modelValue', 1)
		expect(emittedNames).not.toContain('change')
		expect(emittedNames).not.toContain('scroll-state-change')
	})
})
