import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KMultiTabs from '#toolkit/components/KMultiTabs/KMultiTabs.global.vue'
import KTabs from '#toolkit/components/KTabs/KTabs.global.vue'
import KTabItem from '#toolkit/components/KTabs/KTabItem.global.vue'

describe('KMultiTabs Component (Toolkit Unit Tests)', () => {
	it('renders empty fallback state when no tabs are present in a group', () => {
		const wrapper = mount(KMultiTabs, {
			props: {
				modelValue: [
					{ id: 'group-1', tabs: [] }
				]
			},
			slots: {
				empty: '<div class="custom-empty">No active editor panes</div>'
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.custom-empty').text()).toBe('No active editor panes')
	})

	it('renders multiple split tab groups and tab contents', () => {
		const sampleGroups = [
			{
				id: 'left-pane',
				tabs: [
					{ id: 'doc-1', title: 'Document 1.md', isOpen: true },
					{ id: 'doc-2', title: 'Document 2.md', isOpen: false }
				]
			},
			{
				id: 'right-pane',
				tabs: [
					{ id: 'preview-1', title: 'Preview Pane', isOpen: true }
				]
			}
		]

		const wrapper = mount(KMultiTabs, {
			props: {
				modelValue: sampleGroups
			},
			slots: {
				'doc-1': '<div class="doc-1-body">Doc 1 content</div>',
				'preview-1': '<div class="preview-1-body">Preview content</div>'
			},
			global: {
				components: { KTabs, KTabItem }
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.text()).toContain('Document 1.md')
		expect(wrapper.text()).toContain('Preview Pane')
	})
})

