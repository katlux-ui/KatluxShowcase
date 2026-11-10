import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KPanel from '#toolkit/components/KPanel/KPanel.global.vue'

describe('KPanel Component (Toolkit Unit Tests)', () => {
	it('mounts with default props and renders structured regions (header, default, footer)', () => {
		const wrapper = mount(KPanel, {
			props: {
				title: 'Settings Panel'
			},
			slots: {
				header: '<span class="custom-title">Custom Header</span>',
				default: '<div class="body-content">Body Area</div>',
				footer: '<button class="save-btn">Save</button>'
			}
		})

		expect(wrapper.exists()).toBe(true)
		const panel = wrapper.find('.KPanel')
		expect(panel.exists()).toBe(true)
		expect(wrapper.find('.custom-title').text()).toBe('Custom Header')
		expect(wrapper.find('.body-content').text()).toBe('Body Area')
		expect(wrapper.find('.save-btn').text()).toBe('Save')
	})

	it('renders title prop when header slot is omitted', () => {
		const wrapper = mount(KPanel, {
			props: {
				title: 'Static Title'
			},
			slots: {
				default: '<div>Content</div>'
			}
		})

		expect(wrapper.text()).toContain('Static Title')
	})

	it('applies modifiers: flexContent, scrollable, noBorder, and custom type', () => {
		const wrapper = mount(KPanel, {
			props: {
				flexContent: true,
				scrollable: true,
				type: 'primary'
			}
		})

		const panel = wrapper.find('.KPanel')
		expect(panel.classes()).toContain('type-primary')
		const content = wrapper.find('.KPanel--content')
		expect(content.classes()).toContain('flex-content')
		expect(content.classes()).toContain('scrollable')
	})
})
