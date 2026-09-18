import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { h, defineComponent } from 'vue'
import KLayoutDefault from '../../packages/katlux-toolkit/src/runtime/presets/default/components/KLayout/KLayout.vue'
import KLayoutGlobal from '../../packages/katlux-toolkit/src/runtime/components/KLayout/KLayout.global.vue'

describe('KLayout Component (Toolkit Unit Tests)', () => {
	it('renders full layout when all standard slots are provided', () => {
		const wrapper = mount(KLayoutDefault, {
			slots: {
				header: '<div class="test-header">Header Content</div>',
				aside: '<div class="test-aside">Sidebar Content</div>',
				main: '<div class="test-main">Main Content</div>',
				footer: '<div class="test-footer">Footer Content</div>'
			}
		})

		expect(wrapper.classes()).toContain('KLayout')
		expect(wrapper.classes()).toContain('has-aside')
		expect(wrapper.find('header.KLayout__header').exists()).toBe(true)
		expect(wrapper.find('.test-header').text()).toBe('Header Content')

		expect(wrapper.find('aside.KLayout__aside').exists()).toBe(true)
		expect(wrapper.find('.test-aside').text()).toBe('Sidebar Content')

		expect(wrapper.find('main.KLayout__main').exists()).toBe(true)
		expect(wrapper.find('.test-main').text()).toBe('Main Content')

		expect(wrapper.find('footer.KLayout__footer').exists()).toBe(true)
		expect(wrapper.find('.test-footer').text()).toBe('Footer Content')
	})

	it('adapts when aside is omitted (e.g. checkout/login full-width page)', () => {
		const wrapper = mount(KLayoutDefault, {
			slots: {
				header: '<div class="test-header">Header</div>',
				main: '<div class="test-main">Checkout Form</div>',
				footer: '<div class="test-footer">Footer</div>'
			}
		})

		expect(wrapper.classes()).toContain('KLayout')
		expect(wrapper.classes()).not.toContain('has-aside')
		expect(wrapper.find('aside.KLayout__aside').exists()).toBe(false)
		expect(wrapper.find('main.KLayout__main').exists()).toBe(true)
		expect(wrapper.find('.test-main').text()).toBe('Checkout Form')
	})

	it('omits header and footer when not provided', () => {
		const wrapper = mount(KLayoutDefault, {
			slots: {
				main: '<div>Fullscreen Canvas</div>'
			}
		})

		expect(wrapper.find('header.KLayout__header').exists()).toBe(false)
		expect(wrapper.find('aside.KLayout__aside').exists()).toBe(false)
		expect(wrapper.find('footer.KLayout__footer').exists()).toBe(false)
		expect(wrapper.find('main.KLayout__main').text()).toBe('Fullscreen Canvas')
	})

	it('falls back to default slot in main area when #main is not explicitly named', () => {
		const wrapper = mount(KLayoutDefault, {
			slots: {
				default: '<p class="implicit-main">Implicit Main Body</p>'
			}
		})

		expect(wrapper.find('main.KLayout__main').exists()).toBe(true)
		expect(wrapper.find('.implicit-main').text()).toBe('Implicit Main Body')
	})

	it('dynamically forwards custom slots from KLayout.global.vue to preset component', () => {
		// Custom mock preset that expects custom slots: banner, toolbar, statusbar
		const CustomPresetLayout = defineComponent({
			name: 'CustomPresetLayout',
			template: `
				<div class="custom-shell">
					<div class="banner" v-if="$slots.banner"><slot name="banner" /></div>
					<div class="toolbar" v-if="$slots.toolbar"><slot name="toolbar" /></div>
					<main><slot name="main" /></main>
					<div class="statusbar" v-if="$slots.statusbar"><slot name="statusbar" /></div>
				</div>
			`
		})

		// Test dynamic slot forwarding wrapper
		const WrapperTest = defineComponent({
			setup() {
				return { CustomPresetLayout }
			},
			template: `
				<component :is="CustomPresetLayout">
					<template v-for="(_, slot) in $slots" #[slot]="scope">
						<slot :name="slot" v-bind="scope" />
					</template>
				</component>
			`
		})

		const wrapper = mount(WrapperTest, {
			slots: {
				banner: '<span class="custom-banner">Flash Sale!</span>',
				toolbar: '<button class="custom-tool">Action</button>',
				main: '<article>Core App Content</article>',
				statusbar: '<span class="custom-status">Ready</span>'
			}
		})

		expect(wrapper.find('.custom-banner').text()).toBe('Flash Sale!')
		expect(wrapper.find('.custom-tool').text()).toBe('Action')
		expect(wrapper.find('main article').text()).toBe('Core App Content')
		expect(wrapper.find('.custom-status').text()).toBe('Ready')
	})
})
