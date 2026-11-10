import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KIcon from '#toolkit/components/KIcon/KIcon.global.vue'

describe('KIcon Component (Toolkit Unit Tests)', () => {
	it('mounts and renders SVG icon by iconname', () => {
		const wrapper = mount(KIcon, {
			props: {
				iconname: 'check',
				width: 24,
				height: 24
			}
		})

		expect(wrapper.exists()).toBe(true)
		const icon = wrapper.find('span.KIcon')
		expect(icon.exists()).toBe(true)
		expect(icon.find('svg').exists()).toBe(true)
		expect(icon.attributes('style')).toContain('width: 24px')
		expect(icon.attributes('style')).toContain('height: 24px')
	})

	it('applies rotation transform when rotate prop is specified', () => {
		const wrapper = mount(KIcon, {
			props: {
				iconname: 'chevron',
				rotate: 90
			}
		})

		const icon = wrapper.find('span.KIcon')
		expect(icon.attributes('style')).toContain('rotate(90deg)')
	})
})

