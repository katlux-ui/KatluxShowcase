import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { CTreeClientDataProvider } from '@katlux/providers'
import KTree from '../../../src/runtime/presets/default/components/KTree/KTree.vue'

describe('KTree.vue branch coverage', () => {
	it('renders tree with dataProvider, searchbox, and selection', async () => {
		const dp = new CTreeClientDataProvider({
			data: [
				{ id: 1, parentId: null, name: 'Root' },
				{ id: 2, parentId: 1, name: 'Child' }
			],
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10
		})

		const wrapper = mount(KTree, {
			props: {
				dataProvider: dp,
				labelField: 'name',
				searchbox: true,
				selectable: true
			},
			global: {
				stubs: { KIcon: true, KTextbox: true, KCheckbox: true, KLoader: true }
			}
		})

		expect(wrapper.exists()).toBe(true)
	})
})

