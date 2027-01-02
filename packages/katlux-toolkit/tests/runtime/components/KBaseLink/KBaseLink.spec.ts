import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { mount, config } from '@vue/test-utils'
import KBaseLink from '#toolkit/components/KBaseLink/KBaseLink.global.vue'
import KButtonDefault from '#toolkit/presets/default/components/KButton/KButton.vue'
import KButtonModern from '../../../../../katlux-preset-modern/src/runtime/components/KButton/KButton.vue'
import { KATLUX_CONTEXT_KEY, setKatluxBridge, resetStandaloneKatluxState } from '#toolkit/composables/useKatluxContext'
import { isExternalUrl, resolveLinkComponent } from '#toolkit/utils/link'

describe('KBaseLink & resolveLinkComponent', () => {
	const NuxtLinkStub = defineComponent({
		name: 'NuxtLink',
		props: ['to', 'target', 'rel'],
		setup(props, { slots }) {
			return () => h('a', { class: 'nuxt-link-stub', 'data-to': JSON.stringify(props.to), target: props.target, rel: props.rel }, slots.default?.())
		}
	})

	const RouterLinkStub = defineComponent({
		name: 'RouterLink',
		props: ['to', 'target', 'rel'],
		setup(props, { slots }) {
			return () => h('a', { class: 'router-link-stub', 'data-to': JSON.stringify(props.to), target: props.target, rel: props.rel }, slots.default?.())
		}
	})

	const CustomInertiaLink = defineComponent({
		name: 'CustomInertiaLink',
		props: ['to'],
		setup(props, { slots }) {
			return () => h('a', { class: 'custom-link-override', 'data-to': String(props.to) }, slots.default?.())
		}
	})

	const originalStubs = { ...config.global.stubs }

	beforeEach(() => {
		setKatluxBridge(null)
		resetStandaloneKatluxState()
		// Disable global NuxtLink stub so tests exercise real NuxtLink / RouterLink / router-less resolution
		config.global.stubs = {}
	})

	afterEach(() => {
		config.global.stubs = { ...originalStubs }
		setKatluxBridge(null)
		resetStandaloneKatluxState()
	})

	describe('isExternalUrl', () => {
		it('classifies external origins and non-route protocols as external', () => {
			expect(isExternalUrl('https://katlux.dev')).toBe(true)
			expect(isExternalUrl('http://example.com/path')).toBe(true)
			expect(isExternalUrl('//cdn.example.com/asset.js')).toBe(true)
			expect(isExternalUrl('mailto:hello@katlux.dev')).toBe(true)
			expect(isExternalUrl('tel:+15551234567')).toBe(true)
		})

		it('classifies internal routes and empty inputs as non-external', () => {
			expect(isExternalUrl('/components/button')).toBe(false)
			expect(isExternalUrl('./relative')).toBe(false)
			expect(isExternalUrl('')).toBe(false)
			expect(isExternalUrl(undefined)).toBe(false)
			expect(isExternalUrl(null)).toBe(false)
		})
	})

	describe('resolveLinkComponent & KBaseLink rendering', () => {
		it('renders NuxtLink with :to for internal routes when NuxtLink is registered', () => {
			const wrapper = mount(KBaseLink, {
				props: { to: '/dashboard' },
				slots: { default: 'Dashboard' },
				global: { components: { NuxtLink: NuxtLinkStub } }
			})
			expect(wrapper.find('.nuxt-link-stub').exists()).toBe(true)
			expect(wrapper.find('.nuxt-link-stub').attributes('data-to')).toBe('"/dashboard"')
			expect(wrapper.text()).toBe('Dashboard')
		})

		it('renders RouterLink with :to for internal routes in standalone Vue Router apps', () => {
			const wrapper = mount(KBaseLink, {
				props: { href: '/settings' },
				slots: { default: 'Settings' },
				global: { components: { RouterLink: RouterLinkStub }, stubs: { NuxtLink: false } }
			})
			expect(wrapper.find('.router-link-stub').exists()).toBe(true)
			expect(wrapper.find('.router-link-stub').attributes('data-to')).toBe('"/settings"')
			expect(wrapper.find('.router-link-stub').attributes('href')).toBeUndefined()
		})

		it('renders native <a> with :href in router-less Vue 3 apps', () => {
			const wrapper = mount(KBaseLink, {
				props: { to: '/profile' },
				slots: { default: 'Profile' },
				global: { stubs: { NuxtLink: false } }
			})
			const anchor = wrapper.find('a')
			expect(anchor.exists()).toBe(true)
			expect(anchor.attributes('href')).toBe('/profile')
			expect(anchor.attributes('to')).toBeUndefined()
		})

		it('renders native <a> with :href for external URLs even when NuxtLink or RouterLink is registered', () => {
			const wrapper = mount(KBaseLink, {
				props: { href: 'https://katlux.dev/docs', target: '_blank', rel: 'noopener' },
				slots: { default: 'Docs' },
				global: { components: { NuxtLink: NuxtLinkStub, RouterLink: RouterLinkStub }, stubs: { NuxtLink: false } }
			})
			const anchor = wrapper.find('a')
			expect(anchor.classes()).not.toContain('nuxt-link-stub')
			expect(anchor.classes()).not.toContain('router-link-stub')
			expect(anchor.attributes('href')).toBe('https://katlux.dev/docs')
			expect(anchor.attributes('target')).toBe('_blank')
			expect(anchor.attributes('rel')).toBe('noopener')
		})

		it('respects explicit context linkComponent override for internal routes', () => {
			const wrapper = mount(KBaseLink, {
				props: { href: '/inertia-page' },
				slots: { default: 'Inertia' },
				global: {
					stubs: { NuxtLink: false },
					provide: {
						[KATLUX_CONTEXT_KEY as symbol]: {
							config: {},
							activePreset: ref('default'),
							presetList: ref([]),
							setPreset: () => {},
							linkComponent: CustomInertiaLink
						}
					}
				}
			})
			expect(wrapper.find('.custom-link-override').exists()).toBe(true)
			expect(wrapper.find('.custom-link-override').attributes('data-to')).toBe('/inertia-page')
		})

		it('forces native <a> when external prop is true', () => {
			expect(resolveLinkComponent({ to: '/internal', external: true, override: CustomInertiaLink })).toBe('a')
		})
	})

	describe('KButton integration (default and modern presets)', () => {
		it('renders default KButton link via KBaseLink for RouterLink and external <a>', () => {
			const internal = mount(KButtonDefault, {
				props: { isLink: true, isDisabled: false, buttonClasses: ['primary'], href: '/about', onClick: () => {} },
				slots: { default: 'About' },
				global: { components: { KBaseLink, RouterLink: RouterLinkStub }, stubs: { NuxtLink: false } }
			})
			expect(internal.find('.router-link-stub').exists()).toBe(true)
			expect(internal.find('.router-link-stub').classes()).toContain('KButton')

			const external = mount(KButtonDefault, {
				props: { isLink: true, isDisabled: false, buttonClasses: ['primary'], href: 'https://example.com', onClick: () => {} },
				slots: { default: 'External' },
				global: { components: { KBaseLink, RouterLink: RouterLinkStub }, stubs: { NuxtLink: false } }
			})
			const a = external.find('a')
			expect(a.classes()).not.toContain('router-link-stub')
			expect(a.attributes('href')).toBe('https://example.com')
		})

		it('renders modern KButton link via KBaseLink for NuxtLink and router-less <a>', () => {
			const nuxt = mount(KButtonModern, {
				props: { isLink: true, isDisabled: false, buttonClasses: ['primary'], href: '/modern', onClick: () => {} },
				slots: { default: 'Modern' },
				global: { components: { KBaseLink, NuxtLink: NuxtLinkStub } }
			})
			expect(nuxt.find('.nuxt-link-stub').exists()).toBe(true)
			expect(nuxt.find('.nuxt-link-stub').classes()).toContain('modern-button')

			const bare = mount(KButtonModern, {
				props: { isLink: true, isDisabled: false, buttonClasses: ['primary'], href: '/bare', onClick: () => {} },
				slots: { default: 'Bare' },
				global: { components: { KBaseLink }, stubs: { NuxtLink: false } }
			})
			expect(bare.find('a').attributes('href')).toBe('/bare')
			expect(bare.find('a').classes()).toContain('modern-button')
		})
	})
})
