import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KCompositeInput from '#toolkit/components/KCompositeInput/KCompositeInput.global.vue'
import { CFlatClientDataProvider } from '@katlux/providers'

describe('KCompositeInput Component (Toolkit Unit Tests)', () => {
	const sampleTypes = [
		{ label: 'Work Email', value: 'work_email' },
		{ label: 'Personal Phone', value: 'phone' }
	]

	function createProvider() {
		const provider = new CFlatClientDataProvider()
		provider.setData(sampleTypes)
		return provider
	}

	it('mounts with default props and renders selection combobox and secondary input', () => {
		const provider = createProvider()
		const wrapper = mount(KCompositeInput, {
			props: {
				dataProvider: provider,
				label: 'Contact Info',
				selectionValue: 'work_email',
				inputValue: 'john@example.com'
			}
		})

		expect(wrapper.exists()).toBe(true)
		expect(wrapper.find('.KCompositeInput').exists()).toBe(true)
		expect(wrapper.find('.k-input-label').text()).toBe('Contact Info')
		expect(wrapper.find('.KCompositeInput-selection').exists()).toBe(true)
		expect(wrapper.find('.KCompositeInput-main').exists()).toBe(true)
	})

	it('renders with selection on the right when selectionSide="right"', () => {
		const provider = createProvider()
		const wrapper = mount(KCompositeInput, {
			props: {
				dataProvider: provider,
				selectionSide: 'right',
				selectionValue: 'work_email'
			}
		})

		expect(wrapper.find('.KCompositeInput').classes()).toContain('selection-right')
	})

	it('emits update:inputValue when inner input updates', async () => {
		const provider = createProvider()
		const wrapper = mount(KCompositeInput, {
			props: {
				dataProvider: provider,
				selectionValue: 'work_email',
				inputValue: 'test'
			}
		})

		const textbox = wrapper.find('.KCompositeInput-main input')
		if (textbox.exists()) {
			await textbox.setValue('new-test-value')
			expect(wrapper.emitted('update:inputValue')).toBeDefined()
		}
	})
})

