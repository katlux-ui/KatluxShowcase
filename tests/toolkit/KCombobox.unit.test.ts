import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import KCombobox from '#toolkit/components/KCombobox/KCombobox.global.vue'
import { CFlatClientDataProvider } from '@katlux/providers'

describe('KCombobox Component (Toolkit Unit Tests)', () => {
	const sampleData = [
		{ id: 1, name: 'Apple', category: 'Fruit' },
		{ id: 2, name: 'Banana', category: 'Fruit' },
		{ id: 3, name: 'Carrot', category: 'Vegetable' }
	]

	function createProvider() {
		const provider = new CFlatClientDataProvider()
		provider.setData(sampleData)
		return provider
	}

	it('mounts with role="combobox" and displays placeholder', () => {
		const provider = createProvider()
		const wrapper = mount(KCombobox, {
			props: {
				dataProvider: provider,
				labelField: 'name',
				placeholder: 'Choose item...'
			}
		})

		expect(wrapper.exists()).toBe(true)
		const combobox = wrapper.find('[role="combobox"]')
		expect(combobox.exists()).toBe(true)
		expect(combobox.attributes('role')).toBe('combobox')
		expect(wrapper.text()).toContain('Choose item...')
	})

	it('displays bound single selected value', () => {
		const provider = createProvider()
		const wrapper = mount(KCombobox, {
			props: {
				dataProvider: provider,
				labelField: 'name',
				modelValue: sampleData[0]
			}
		})

		expect(wrapper.text()).toContain('Apple')
	})

	it('supports primitive value binding when valueField is specified', () => {
		const provider = createProvider()
		const wrapper = mount(KCombobox, {
			props: {
				dataProvider: provider,
				labelField: 'name',
				valueField: 'id',
				modelValue: 2
			}
		})

		expect(wrapper.text()).toContain('Banana')
	})

	it('supports multiSelect mode and renders multiple items', () => {
		const provider = createProvider()
		const wrapper = mount(KCombobox, {
			props: {
				dataProvider: provider,
				labelField: 'name',
				multiSelect: true,
				modelValue: [sampleData[0], sampleData[1]]
			}
		})

		expect(wrapper.text()).toContain('Apple')
		expect(wrapper.text()).toContain('Banana')
	})

	it('respects disabled prop and prevents interaction', () => {
		const provider = createProvider()
		const wrapper = mount(KCombobox, {
			props: {
				dataProvider: provider,
				labelField: 'name',
				disabled: true
			}
		})

		const combobox = wrapper.find('[role="combobox"]')
		expect(combobox.attributes('aria-disabled')).toBe('true')
		expect(wrapper.find('.KCombobox').classes()).toContain('disabled')
	})

	it('renders validation text when validation state is set', () => {
		const provider = createProvider()
		const wrapper = mount(KCombobox, {
			props: {
				dataProvider: provider,
				labelField: 'name',
				validation: 'error',
				validationText: 'Please select an item'
			}
		})

		const valText = wrapper.find('.validation-text')
		expect(valText.exists()).toBe(true)
		expect(valText.text()).toBe('Please select an item')
	})
})
