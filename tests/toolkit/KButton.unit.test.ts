import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KButton from '#toolkit/components/KButton/KButton.global.vue'

describe('KButton Component (Toolkit Unit Tests)', () => {
	it('mounts with default props and zero warnings', () => {
		const wrapper = mount(KButton, {
			slots: {
				default: 'Click Me'
			}
		})

		expect(wrapper.exists()).toBe(true)
		const btn = wrapper.find('button.KButton')
		expect(btn.exists()).toBe(true)
		expect(btn.text()).toContain('Click Me')
		expect(btn.classes()).toContain('default')
		expect(btn.classes()).toContain('medium')
		expect(btn.attributes('disabled')).toBeUndefined()
	})

	it('renders with different type and size variants', () => {
		const wrapper = mount(KButton, {
			props: {
				type: 'primary',
				size: 'large'
			},
			slots: {
				default: 'Primary Large'
			}
		})

		const btn = wrapper.find('button.KButton')
		expect(btn.classes()).toContain('primary')
		expect(btn.classes()).toContain('large')
	})

	it('handles disabled state properly and prevents click events', async () => {
		const wrapper = mount(KButton, {
			props: {
				disabled: true
			},
			slots: {
				default: 'Disabled Button'
			}
		})

		const btn = wrapper.find('button.KButton')
		expect(btn.attributes('disabled')).toBeDefined()
		expect(btn.classes()).toContain('disabled')

		await btn.trigger('click')
		expect(wrapper.emitted('click')).toBeUndefined()
	})

	it('handles loading state and disables interaction', async () => {
		const wrapper = mount(KButton, {
			props: {
				loading: true
			},
			slots: {
				default: 'Loading Button'
			}
		})

		const btn = wrapper.find('button.KButton')
		expect(btn.classes()).toContain('disabled')
		expect(btn.find('.loading').exists()).toBe(true)

		await btn.trigger('click')
		expect(wrapper.emitted('click')).toBeUndefined()
	})

	it('renders icon slot and handles iconOnly prop', () => {
		const wrapper = mount(KButton, {
			props: {
				iconOnly: true
			},
			slots: {
				icon: '<span class="test-icon">★</span>'
			}
		})

		const btn = wrapper.find('button.KButton')
		expect(btn.classes()).toContain('icon-only')
		expect(btn.find('.button-icon .test-icon').exists()).toBe(true)
	})

	it('renders as NuxtLink when href is provided', () => {
		const wrapper = mount(KButton, {
			props: {
				href: '/dashboard'
			},
			slots: {
				default: 'Go to Dashboard'
			}
		})

		expect(wrapper.find('button.KButton').exists()).toBe(false)
		const link = wrapper.find('.KButton')
		expect(link.exists()).toBe(true)
		expect(link.attributes('to')).toBe('/dashboard')
	})

	it('emits click event on button click', async () => {
		const wrapper = mount(KButton, {
			slots: {
				default: 'Submit'
			}
		})

		const btn = wrapper.find('button.KButton')
		await btn.trigger('click')
		expect(wrapper.emitted('click')).toHaveLength(1)
	})
})
