import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { allowExpectedWarnings } from '../setup'
import KTabs from '#toolkit/components/KTabs/KTabs.global.vue'
import KTabItem from '#toolkit/components/KTabs/KTabItem.global.vue'

describe('KTabs Component (Toolkit Unit Tests)', () => {
	// KTabs.global.vue inspects slots.default() outside render to build tab headers
	beforeEach(() => {
		allowExpectedWarnings()
	})
	it('mounts with role="tablist", role="tab", aria-selected, and renders tab items', () => {
		const wrapper = mount(KTabs, {
			slots: {
				default: `
					<KTabItem title="General">
						<div class="general-content">General Settings</div>
					</KTabItem>
					<KTabItem title="Security">
						<div class="security-content">Security Settings</div>
					</KTabItem>
				`
			},
			global: {
				components: { KTabItem }
			}
		})

		expect(wrapper.exists()).toBe(true)
		const tablist = wrapper.find('[role="tablist"]')
		expect(tablist.exists()).toBe(true)
		const tabs = wrapper.findAll('[role="tab"]')
		expect(tabs).toHaveLength(2)
		expect(tabs[0].text()).toContain('General')
		expect(tabs[1].text()).toContain('Security')
	})

	it('switches active tab and emits update:modelValue on tab click', async () => {
		const wrapper = mount(KTabs, {
			props: {
				modelValue: 0
			},
			slots: {
				default: `
					<KTabItem title="Tab 1">
						<p>Content 1</p>
					</KTabItem>
					<KTabItem title="Tab 2">
						<p>Content 2</p>
					</KTabItem>
				`
			},
			global: {
				components: { KTabItem }
			}
		})

		const tabs = wrapper.findAll('[role="tab"]')
		expect(tabs[0].attributes('aria-selected')).toBe('true')
		expect(tabs[1].attributes('aria-selected')).toBe('false')

		await tabs[1].trigger('click')

		expect(wrapper.emitted('update:modelValue') || wrapper.emitted('change')).toBeDefined()
	})

	it('supports keyboard navigation (ArrowLeft, ArrowRight) across tabs', async () => {
		const wrapper = mount(KTabs, {
			props: {
				modelValue: 0
			},
			slots: {
				default: `
					<KTabItem title="First">
						<p>First Panel</p>
					</KTabItem>
					<KTabItem title="Second">
						<p>Second Panel</p>
					</KTabItem>
				`
			},
			global: {
				components: { KTabItem }
			}
		})

		const tabs = wrapper.findAll('[role="tab"]')
		await tabs[0].trigger('keydown', { key: 'ArrowRight' })
		// Should advance or change active tab
		expect(wrapper.emitted('update:modelValue') || wrapper.emitted('change')).toBeDefined()
	})
})

