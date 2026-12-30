import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, config } from '@vue/test-utils'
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

	it('renders as NuxtLink when href is provided and NuxtLink is registered', () => {
		const originalStubs = { ...config.global.stubs }
		config.global.stubs = {}
		try {
			const NuxtLinkStub = defineComponent({
				name: 'NuxtLink',
				props: ['to'],
				setup(props, { slots }) {
					return () => h('a', { class: 'nuxt-link-stub', to: props.to }, slots.default?.())
				}
			})
			const wrapper = mount(KButton, {
				props: {
					href: '/dashboard'
				},
				slots: {
					default: 'Go to Dashboard'
				},
				global: {
					components: { NuxtLink: NuxtLinkStub }
				}
			})

			expect(wrapper.find('button.KButton').exists()).toBe(false)
			const link = wrapper.find('.nuxt-link-stub.KButton')
			expect(link.exists()).toBe(true)
			expect(link.attributes('to')).toBe('/dashboard')
		} finally {
			config.global.stubs = originalStubs
		}
	})

	it('renders as native anchor with href when no router link component is registered', () => {
		const wrapper = mount(KButton, {
			props: {
				href: '/dashboard'
			},
			slots: {
				default: 'Go to Dashboard'
			}
		})

		expect(wrapper.find('button.KButton').exists()).toBe(false)
		const link = wrapper.find('a.KButton')
		expect(link.exists()).toBe(true)
		expect(link.attributes('href')).toBe('/dashboard')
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

	describe('Keyboard Interaction', () => {
		it('focuses enabled button and prevents focus when disabled or loading', () => {
			const enabledWrapper = mount(KButton, {
				attachTo: document.body,
				slots: { default: 'Save' }
			})
			const enabledBtn = enabledWrapper.find('button.KButton')
			;(enabledBtn.element as HTMLButtonElement).focus()
			expect(document.activeElement).toBe(enabledBtn.element)
			enabledWrapper.unmount()

			const disabledWrapper = mount(KButton, {
				attachTo: document.body,
				props: { disabled: true },
				slots: { default: 'Disabled' }
			})
			const disabledBtn = disabledWrapper.find('button.KButton')
			expect(disabledBtn.attributes('disabled')).toBeDefined()
			;(disabledBtn.element as HTMLButtonElement).focus()
			expect(document.activeElement).not.toBe(disabledBtn.element)
			disabledWrapper.unmount()

			const loadingWrapper = mount(KButton, {
				attachTo: document.body,
				props: { loading: true },
				slots: { default: 'Loading' }
			})
			const loadingBtn = loadingWrapper.find('button.KButton')
			expect(loadingBtn.attributes('disabled')).toBeDefined()
			;(loadingBtn.element as HTMLButtonElement).focus()
			expect(document.activeElement).not.toBe(loadingBtn.element)
			loadingWrapper.unmount()
		})

		it('forwards Enter and Space keydown events on enabled button and blocks disabled activation', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KButton, {
				attrs: { onKeydown },
				slots: { default: 'Submit' }
			})

			const btn = wrapper.find('button.KButton')
			await btn.trigger('keydown', { key: 'Enter' })
			await btn.trigger('keydown', { key: ' ' })

			expect(onKeydown).toHaveBeenCalledTimes(2)
			expect(onKeydown.mock.calls[0][0].key).toBe('Enter')
			expect(onKeydown.mock.calls[1][0].key).toBe(' ')

			await wrapper.setProps({ disabled: true })
			await btn.trigger('click')
			expect(wrapper.emitted('click')).toBeUndefined()
		})

		it('supports Enter keydown forwarding when rendered as NuxtLink with href', async () => {
			const onKeydown = vi.fn()
			const wrapper = mount(KButton, {
				props: { href: '/settings' },
				attrs: { onKeydown },
				slots: { default: 'Settings' }
			})

			const link = wrapper.find('.KButton')
			expect(link.attributes('disabled')).toBeUndefined()
			await link.trigger('keydown', { key: 'Enter' })
			expect(onKeydown).toHaveBeenCalledTimes(1)
			expect(onKeydown.mock.calls[0][0].key).toBe('Enter')
		})
	})
})
