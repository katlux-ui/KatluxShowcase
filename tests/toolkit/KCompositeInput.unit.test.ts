import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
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

	describe('Keyboard Interaction', () => {
		const multiConfigTypes = [
			{ label: 'Work Email', value: 'work_email', inputConfig: { type: 'textbox', placeholder: 'Enter email' } },
			{ label: 'Bio Notes', value: 'bio', inputConfig: { type: 'textarea', placeholder: 'Enter bio' } },
			{ label: 'Phone', value: 'phone', inputConfig: { type: 'maskedtextbox', mask: '(999) 999-9999', placeholder: 'Phone' } }
		]

		async function createMultiConfigProvider() {
			const provider = new CFlatClientDataProvider()
			await provider.setData(multiConfigTypes)
			return provider
		}

		it('opens selection combobox on ArrowDown and navigates options with ArrowDown, ArrowUp, Home, and End', async () => {
			const provider = await createMultiConfigProvider()
			const wrapper = mount(KCompositeInput, {
				attachTo: document.body,
				props: {
					dataProvider: provider,
					selectionValue: 'work_email',
					inputValue: ''
				}
			})
			await flushPromises()

			const combobox = wrapper.find('[role="combobox"]')
			expect(combobox.attributes('tabindex')).toBe('0')
			expect(combobox.attributes('aria-expanded')).toBe('false')

			;(combobox.element as HTMLElement).focus()
			expect(document.activeElement).toBe(combobox.element)

			await combobox.trigger('keydown', { key: 'ArrowDown' })
			expect(combobox.attributes('aria-expanded')).toBe('true')
			expect(combobox.attributes('aria-activedescendant')).toMatch(/-opt-0$/)

			await combobox.trigger('keydown', { key: 'ArrowDown' })
			expect(combobox.attributes('aria-activedescendant')).toMatch(/-opt-1$/)

			await combobox.trigger('keydown', { key: 'End' })
			expect(combobox.attributes('aria-activedescendant')).toMatch(/-opt-2$/)

			await combobox.trigger('keydown', { key: 'ArrowUp' })
			expect(combobox.attributes('aria-activedescendant')).toMatch(/-opt-1$/)

			await combobox.trigger('keydown', { key: 'Home' })
			expect(combobox.attributes('aria-activedescendant')).toMatch(/-opt-0$/)

			wrapper.unmount()
		})

		it('selects highlighted option on Enter and dynamically switches secondary input type', async () => {
			const provider = await createMultiConfigProvider()
			const wrapper = mount(KCompositeInput, {
				props: {
					dataProvider: provider,
					selectionValue: 'work_email',
					inputValue: ''
				}
			})
			await flushPromises()

			expect(wrapper.find('.KCompositeInput-main input').exists()).toBe(true)
			expect(wrapper.find('.KCompositeInput-main textarea').exists()).toBe(false)

			const combobox = wrapper.find('[role="combobox"]')
			await combobox.trigger('keydown', { key: 'ArrowDown' }) // opt-0 (work_email)
			await combobox.trigger('keydown', { key: 'ArrowDown' }) // opt-1 (bio -> textarea)
			await combobox.trigger('keydown', { key: 'Enter' })

			expect(wrapper.emitted('update:selectionValue')?.at(-1)).toEqual(['bio'])
			expect(combobox.attributes('aria-expanded')).toBe('false')

			await wrapper.setProps({ selectionValue: 'bio' })
			expect(wrapper.find('.KCompositeInput-main textarea').exists()).toBe(true)

			wrapper.unmount()
		})

		it('closes selection dropdown on Escape without changing selectionValue', async () => {
			const provider = await createMultiConfigProvider()
			const wrapper = mount(KCompositeInput, {
				props: {
					dataProvider: provider,
					selectionValue: 'work_email',
					inputValue: ''
				}
			})
			await flushPromises()

			const combobox = wrapper.find('[role="combobox"]')
			await combobox.trigger('keydown', { key: 'ArrowDown' })
			expect(combobox.attributes('aria-expanded')).toBe('true')

			await combobox.trigger('keydown', { key: 'Escape' })
			expect(combobox.attributes('aria-expanded')).toBe('false')
			expect(wrapper.emitted('update:selectionValue')).toBeUndefined()

			wrapper.unmount()
		})

		it('updates inputValue and modelValue on secondary input keyboard interaction', async () => {
			const provider = await createMultiConfigProvider()
			const onKeydown = vi.fn()
			const wrapper = mount(KCompositeInput, {
				props: {
					dataProvider: provider,
					selectionValue: 'work_email',
					inputValue: ''
				},
				attrs: {
					onKeydown
				}
			})
			await flushPromises()

			const mainInput = wrapper.find('.KCompositeInput-main input')
			await mainInput.trigger('keydown', { key: 'Enter' })
			await mainInput.setValue('dev@katlux.io')

			expect(onKeydown).toHaveBeenCalledTimes(1)
			expect(onKeydown.mock.calls[0][0].key).toBe('Enter')
			expect(wrapper.emitted('update:inputValue')?.at(-1)).toEqual(['dev@katlux.io'])
			expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([
				[{ selection: 'work_email', value: 'dev@katlux.io' }]
			])

			wrapper.unmount()
		})
	})
})

