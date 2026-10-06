import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KCheckboxDefault from '../../presets/default/components/KCheckbox/KCheckbox.vue'
import KCheckboxModern from '../../../../../katlux-preset-modern/src/runtime/components/KCheckbox/KCheckbox.vue'

describe('KCheckbox Indeterminate State', () => {
	it('default preset: renders minus icon and drops indeterminate on click', async () => {
		const wrapper = mount(KCheckboxDefault, {
			props: {
				modelValue: false,
				indeterminate: true,
				label: 'Tri-state Item'
			},
			global: {
				stubs: {
					KIcon: {
						props: ['iconname'],
						template: '<span class="icon-stub" :data-icon="iconname" />'
					}
				}
			}
		})

		const icon = wrapper.find('.icon-stub')
		expect(icon.exists()).toBe(true)
		expect(icon.attributes('data-icon')).toBe('minus')
		expect(wrapper.find('.icon-container').classes()).toContain('is-indeterminate')

		// Simulate user clicking checkbox
		await wrapper.find('input[type="checkbox"]').trigger('change')

		expect(wrapper.emitted('update:indeterminate')).toBeTruthy()
		expect(wrapper.emitted('update:indeterminate')![0]).toEqual([false])
		expect(wrapper.emitted('update:modelValue')).toBeTruthy()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual([true])
	})

	it('modern preset: renders minus icon and drops indeterminate on click', async () => {
		const wrapper = mount(KCheckboxModern, {
			props: {
				modelValue: false,
				indeterminate: true,
				label: 'Tri-state Item'
			},
			global: {
				stubs: {
					KIcon: {
						props: ['iconname'],
						template: '<span class="icon-stub" :data-icon="iconname" />'
					}
				}
			}
		})

		const icon = wrapper.find('.icon-stub')
		expect(icon.exists()).toBe(true)
		expect(icon.attributes('data-icon')).toBe('minus')
		expect(wrapper.find('.checkbox-box').classes()).toContain('is-indeterminate')

		// Simulate user clicking checkbox
		await wrapper.find('input[type="checkbox"]').trigger('change')

		expect(wrapper.emitted('update:indeterminate')).toBeTruthy()
		expect(wrapper.emitted('update:indeterminate')![0]).toEqual([false])
		expect(wrapper.emitted('update:modelValue')).toBeTruthy()
		expect(wrapper.emitted('update:modelValue')![0]).toEqual([true])
	})
})
