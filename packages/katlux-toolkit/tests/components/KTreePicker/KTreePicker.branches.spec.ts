import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { CTreeClientDataProvider } from '@katlux/providers'
import KTreePicker from '../../../src/runtime/presets/default/components/KTreePicker/KTreePicker.vue'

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
})
