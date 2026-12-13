import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KLayout from '#toolkit/presets/default/components/KLayout/KLayout.vue'

describe('KLayout', () => {
	it('defaults to scrollMode="window"', () => {
		const wrapper = mount(KLayout, {
			slots: { main: '<div>Content</div>' }
		})
		expect(wrapper.classes()).toContain('is-scroll-window')
		expect(wrapper.classes()).not.toContain('is-scroll-container')
	})

	it('applies is-scroll-container when scrollMode="container" is passed', () => {
		const wrapper = mount(KLayout, {
			props: { scrollMode: 'container' },
			slots: { main: '<div>Content</div>' }
		})
		expect(wrapper.classes()).toContain('is-scroll-container')
		expect(wrapper.classes()).not.toContain('is-scroll-window')
	})
})

