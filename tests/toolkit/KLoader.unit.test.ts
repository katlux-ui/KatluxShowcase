import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KLoader from '#toolkit/components/KLoader/KLoader.global.vue'

describe('KLoader Component (Toolkit Unit Tests)', () => {
	it('mounts with default props and renders loading spinner when loading is true', () => {
		const wrapper = mount(KLoader, {
			props: {
				loading: true
			},
			slots: {
				default: '<span class="loading-label">Please wait...</span>'
			}
		})

		expect(wrapper.exists()).toBe(true)
		const loader = wrapper.find('.KLoader')
		expect(loader.exists()).toBe(true)
		expect(loader.classes()).toContain('is-loading')
		expect(loader.classes()).toContain('is-medium')
		expect(wrapper.find('.KLoader__spinner').exists()).toBe(true)
		expect(wrapper.text()).toContain('Please wait...')
	})

	it('supports size variants and overlay mode', () => {
		const wrapper = mount(KLoader, {
			props: {
				loading: true,
				size: 'large',
				overlay: true
			}
		})

		const loader = wrapper.find('.KLoader')
		expect(loader.classes()).toContain('is-large')
		expect(loader.classes()).toContain('is-overlay')
	})
})

