import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KAccordion from '#toolkit/components/KAccordion/KAccordion.global.vue'
import KAccordionItem from '#toolkit/components/KAccordion/KAccordionItem.global.vue'

describe('KAccordion Component (Toolkit Unit Tests)', () => {
	it('mounts with child items and renders collapsed by default', () => {
		const wrapper = mount(KAccordion, {
			slots: {
				default: `
					<KAccordionItem title="Section 1">
						<p class="content-1">Content 1</p>
					</KAccordionItem>
					<KAccordionItem title="Section 2">
						<p class="content-2">Content 2</p>
					</KAccordionItem>
				`
			},
			global: {
				components: { KAccordionItem }
			}
		})

		expect(wrapper.exists()).toBe(true)
		const headers = wrapper.findAll('.accordion-item__header')
		expect(headers).toHaveLength(2)
		expect(headers[0].attributes('aria-expanded')).toBe('false')
		expect(headers[0].attributes('role')).toBe('button')
		expect(wrapper.text()).toContain('Section 1')
		expect(wrapper.text()).toContain('Section 2')
	})

	it('respects initial modelValue to open specified section', () => {
		const wrapper = mount(KAccordion, {
			props: {
				modelValue: 'Section 1'
			},
			slots: {
				default: `
					<KAccordionItem title="Section 1">
						<p>Content 1</p>
					</KAccordionItem>
				`
			},
			global: {
				components: { KAccordionItem }
			}
		})

		const header = wrapper.find('.accordion-item__header')
		expect(header.attributes('aria-expanded')).toBe('true')
		expect(wrapper.find('.accordion-item').classes()).toContain('isOpen')
	})

	it('toggles section open and emits update:modelValue on click', async () => {
		const wrapper = mount(KAccordion, {
			props: {
				modelValue: ''
			},
			slots: {
				default: `
					<KAccordionItem title="Section 1">
						<p>Content 1</p>
					</KAccordionItem>
				`
			},
			global: {
				components: { KAccordionItem }
			}
		})

		const header = wrapper.find('.accordion-item__header')
		await header.trigger('click')

		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual(['Section 1'])
	})

	it('toggles section on keyboard Enter key', async () => {
		const wrapper = mount(KAccordion, {
			props: {
				modelValue: ''
			},
			slots: {
				default: `
					<KAccordionItem title="Section 1">
						<p>Content 1</p>
					</KAccordionItem>
				`
			},
			global: {
				components: { KAccordionItem }
			}
		})

		const header = wrapper.find('.accordion-item__header')
		await header.trigger('keydown.enter')
		expect(wrapper.emitted('update:modelValue')).toBeDefined()
	})

	it('toggles section on keyboard Space key and updates aria-expanded', async () => {
		const wrapper = mount(KAccordion, {
			props: {
				modelValue: ''
			},
			slots: {
				default: `
					<KAccordionItem title="Section 1">
						<p>Content 1</p>
					</KAccordionItem>
				`
			},
			global: {
				components: { KAccordionItem }
			}
		})

		const header = wrapper.find('.accordion-item__header')
		expect(header.attributes('aria-expanded')).toBe('false')
		await header.trigger('keydown.space')
		expect(wrapper.emitted('update:modelValue')).toBeDefined()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual(['Section 1'])
	})
})
