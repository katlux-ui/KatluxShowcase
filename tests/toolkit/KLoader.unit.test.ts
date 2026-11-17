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
		expect(loader.attributes('role')).toBe('status')
		expect(loader.attributes('aria-live')).toBe('polite')
		expect(wrapper.find('.KLoader__label').exists()).toBe(false)
	})

	it('renders label prop below the spinner and omits label container when empty', () => {
		const withLabel = mount(KLoader, {
			props: {
				loading: true,
				label: 'Fetching records...'
			}
		})

		const labelEl = withLabel.find('.KLoader__label')
		expect(labelEl.exists()).toBe(true)
		expect(labelEl.text()).toBe('Fetching records...')

		const withoutLabel = mount(KLoader, {
			props: {
				loading: false,
				label: ''
			}
		})

		const loader = withoutLabel.find('.KLoader')
		expect(loader.attributes('aria-live')).toBeUndefined()
		expect(withoutLabel.find('.KLoader__label').exists()).toBe(false)
	})

	it('allows default slot content to override the label prop', () => {
		const wrapper = mount(KLoader, {
			props: {
				loading: true,
				label: 'Fallback label'
			},
			slots: {
				default: '<span class="custom-status">Custom loading...</span>'
			}
		})

		const labelEl = wrapper.find('.KLoader__label')
		expect(labelEl.exists()).toBe(true)
		expect(labelEl.text()).toContain('Custom loading...')
		expect(labelEl.text()).not.toContain('Fallback label')
	})
})

