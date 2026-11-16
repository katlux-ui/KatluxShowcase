import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick } from 'vue'
import { z } from 'zod'
import { useKatluxForm } from '../../packages/katlux-toolkit/src/runtime/composables/useKatluxForm'
import { CFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'
import {
	integrationGlobalComponents,
	setupFormIntegrationEnv,
	teardownFormIntegrationEnv,
	KMaskTextbox,
	KCombobox,
	KCheckbox,
	KRadiobox,
	KDatePicker,
	KSlider,
	KRangeSlider
} from './useKatluxForm.integration.fixtures'

describe('TASK-026-3: useKatluxForm ↔ Real K* Components Integration', () => {
	beforeEach(setupFormIntegrationEnv)
	afterEach(teardownFormIntegrationEnv)

	describe('1. KTextbox: Value binding, validation triggers, error rendering & ARIA attributes', () => {
		it('updates form.values on input, validates on blur, renders error message in component, and sets aria-invalid', async () => {
			const schema = z.object({
				username: z.string().min(5, 'Username must be at least 5 characters')
			})

			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						schema,
						initialValues: { username: '' },
						mode: 'onBlur',
						reValidateMode: 'onChange'
					})
					return { form: formInstance }
				},
				template: `
					<div class="test-form">
						<KTextbox v-bind="form.register('username')" label="User Name" />
					</div>
				`
			})

			const wrapper = mount(TestComponent, {
				global: { components: integrationGlobalComponents }
			})

			const input = wrapper.find('input[name="username"]')
			expect(input.exists()).toBe(true)

			// Step 1: Type short text into input (mode is 'onBlur', so no validation error yet)
			await input.setValue('abc')
			expect(formInstance.values.username).toBe('abc')
			expect(formInstance.isDirty.value).toBe(true)
			expect(wrapper.find('.validation-text.is-error').exists()).toBe(false)
			expect(input.attributes('aria-invalid')).toBe('false')

			// Step 2: Trigger blur event on input
			await input.trigger('blur')
			await nextTick()

			expect(formInstance.touched.value.username).toBe(true)
			expect(formInstance.errors.value.username).toBe('Username must be at least 5 characters')

			// Concrete DOM error rendering assertion
			const errorEl = wrapper.find('.validation-text.is-error')
			expect(errorEl.exists()).toBe(true)
			expect(errorEl.text()).toBe('Username must be at least 5 characters')
			expect(input.attributes('aria-invalid')).toBe('true')

			// Step 3: Fix input value — reValidateMode 'onChange' clears error immediately on keystroke
			await input.setValue('cagatay')
			await nextTick()

			expect(formInstance.values.username).toBe('cagatay')
			expect(formInstance.errors.value.username).toBeUndefined()
			expect(wrapper.find('.validation-text.is-error').exists()).toBe(false)
			expect(input.attributes('aria-invalid')).toBe('false')
		})
	})

	describe('2. KTextarea & KMaskTextbox: Masked vs raw value behavior in values', () => {
		it('KTextarea updates raw multiline text, while KMaskTextbox displays formatted string in DOM and writes raw value to form.values', async () => {
			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						initialValues: {
							bio: '',
							phone: ''
						}
					})
					return { form: formInstance }
				},
				template: `
					<div class="test-form">
						<KTextarea v-bind="form.register('bio')" label="Biography" />
						<KMaskTextbox v-bind="form.register('phone')" mask="(###) ###-####" label="Phone Number" />
					</div>
				`
			})

			const wrapper = mount(TestComponent, {
				global: { components: integrationGlobalComponents }
			})

			// 2a: KTextarea updates raw multiline text
			const textarea = wrapper.find('textarea[name="bio"]')
			expect(textarea.exists()).toBe(true)

			const multilineText = 'First line of bio\nSecond line of bio'
			await textarea.setValue(multilineText)
			expect(formInstance.values.bio).toBe(multilineText)

			// 2b: KMaskTextbox masked vs raw value
			const maskInput = wrapper.findComponent(KMaskTextbox).find('input')
			expect(maskInput.exists()).toBe(true)

			// Type 10 digits
			await maskInput.setValue('5551234567')
			await nextTick()

			// DOM displays formatted mask string
			expect((maskInput.element as HTMLInputElement).value).toBe('(555) 123-4567')

			// form.values contains ONLY raw digits without mask literals ()- and spaces
			expect(formInstance.values.phone).toBe('5551234567')
		})
	})

	describe('3. KCombobox: Value selection writes option valueField, not whole object', () => {
		it('selecting an option writes the option valueField (id) into form.values rather than the full item object', async () => {
			const roleProvider = new CFlatClientDataProvider()
			roleProvider.setData([
				{ id: 'admin', label: 'Administrator' },
				{ id: 'editor', label: 'Content Editor' },
				{ id: 'viewer', label: 'Read-Only Viewer' }
			])

			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						initialValues: { roleId: null }
					})
					return { form: formInstance, roleProvider }
				},
				template: `
					<div class="test-form">
						<KCombobox
							v-bind="form.register('roleId')"
							:dataProvider="roleProvider"
							labelField="label"
							valueField="id"
							placeholder="Select a role..."
						/>
					</div>
				`
			})

			const wrapper = mount(TestComponent, {
				global: { components: integrationGlobalComponents }
			})

			const combo = wrapper.findComponent(KCombobox)
			expect(combo.exists()).toBe(true)

			// Select 'editor' item via combobox logic method
			combo.vm.selectItem({ id: 'editor', label: 'Content Editor' })
			await nextTick()

			// Form value must be the scalar id ('editor'), NOT { id: 'editor', label: 'Content Editor' }
			expect(formInstance.values.roleId).toBe('editor')

			// DOM display must show label 'Content Editor'
			const selectedItem = wrapper.find('.KCombobox__selected-content-item')
			expect(selectedItem.exists()).toBe(true)
			expect(selectedItem.text()).toBe('Content Editor')
		})
	})

	describe('4. KCheckbox & KRadiobox: Boolean and enum values', () => {
		it('KCheckbox updates boolean value and KRadiobox updates enum value in form.values', async () => {
			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						initialValues: {
							agreeTerms: false,
							subscriptionPlan: 'free'
						}
					})
					return { form: formInstance }
				},
				template: `
					<div class="test-form">
						<KCheckbox v-bind="form.register('agreeTerms')" label="Accept Terms" />
						<KRadiobox v-bind="form.register('subscriptionPlan')" value="free" label="Free Plan" />
						<KRadiobox v-bind="form.register('subscriptionPlan')" value="pro" label="Pro Plan" />
						<KRadiobox v-bind="form.register('subscriptionPlan')" value="enterprise" label="Enterprise Plan" />
					</div>
				`
			})

			const wrapper = mount(TestComponent, {
				global: { components: integrationGlobalComponents }
			})

			// 4a: Checkbox toggle
			const checkboxInput = wrapper.findComponent(KCheckbox).find('input[type="checkbox"]')
			await checkboxInput.setValue(true)
			await nextTick()
			expect(formInstance.values.agreeTerms).toBe(true)

			await checkboxInput.setValue(false)
			await nextTick()
			expect(formInstance.values.agreeTerms).toBe(false)

			// 4b: Radiobox selection
			const radios = wrapper.findAllComponents(KRadiobox)
			expect(radios.length).toBe(3)

			const proRadio = radios.find((r) => r.props('value') === 'pro')!
			await proRadio.find('label.KRadiobox').trigger('click')
			await nextTick()

			expect(formInstance.values.subscriptionPlan).toBe('pro')

			const enterpriseRadio = radios.find((r) => r.props('value') === 'enterprise')!
			await enterpriseRadio.find('label.KRadiobox').trigger('click')
			await nextTick()

			expect(formInstance.values.subscriptionPlan).toBe('enterprise')
		})
	})

	describe('5. KDatePicker: Value type matches schema and passes Zod z.date()', () => {
		it('date selection writes Date instance to form.values and passes Zod z.date() schema validation', async () => {
			const schema = z.object({
				eventDate: z.date({
					invalid_type_error: 'Event date must be a valid Date object'
				})
			})

			let formInstance!: ReturnType<typeof useKatluxForm<any>>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						schema,
						initialValues: { eventDate: null }
					})
					return { form: formInstance }
				},
				template: `
					<div class="test-form">
						<KDatePicker v-bind="form.register('eventDate')" format="YYYY-MM-DD" label="Event Date" />
					</div>
				`
			})

			const wrapper = mount(TestComponent, {
				global: { components: integrationGlobalComponents }
			})

			// Initially invalid because initial value is null
			const isInitialValid = await formInstance.validate()
			expect(isInitialValid).toBe(false)
			expect(formInstance.errors.value.eventDate).toBe('Event date must be a valid Date object')

			// Select a real date
			const datePicker = wrapper.findComponent(KDatePicker)
			const targetDate = new Date(2026, 4, 20) // May 20, 2026
			datePicker.vm.$emit('update:modelValue', targetDate)
			await nextTick()

			// Value in form state is a Date instance
			expect(formInstance.values.eventDate).toBeInstanceOf(Date)
			expect(formInstance.values.eventDate!.getFullYear()).toBe(2026)
			expect(formInstance.values.eventDate!.getMonth()).toBe(4)
			expect(formInstance.values.eventDate!.getDate()).toBe(20)

			// Passes Zod validation cleanly
			const isValid = await formInstance.validate()
			expect(isValid).toBe(true)
			expect(formInstance.errors.value.eventDate).toBeUndefined()
		})

		it('preserves Date instances and Date arrays in initialValues, reset(), and handleSubmit() without erasing them to {}', async () => {
			const schema = z.object({
				date: z.date(),
				period: z.tuple([z.date(), z.date()])
			})

			const start = new Date(2026, 2, 1)
			const end = new Date(2026, 2, 15)
			const single = new Date(2026, 5, 10)
			const initial = { date: single, period: [start, end] as [Date, Date] }

			const form = useKatluxForm({
				schema,
				initialValues: initial
			})

			// Preserves Date instances in form.values (not {})
			expect(form.values.date).toBeInstanceOf(Date)
			expect(form.values.date.getTime()).toBe(single.getTime())
			expect(form.values.period[0]).toBeInstanceOf(Date)
			expect(form.values.period[1]).toBeInstanceOf(Date)
			expect(form.values.period[0].getTime()).toBe(start.getTime())
			expect(form.values.period[1].getTime()).toBe(end.getTime())

			// Deep-cloned: mutating source initialValues object does not mutate form.values
			single.setFullYear(2035)
			expect(form.values.date.getFullYear()).toBe(2026)

			// handleSubmit() clones values for validation snapshot and preserves Date instances for Zod
			let submittedValues: any = null
			const onSubmit = form.handleSubmit((vals) => {
				submittedValues = vals
			})
			await onSubmit()
			expect(submittedValues).not.toBeNull()
			expect(submittedValues.date).toBeInstanceOf(Date)
			expect(submittedValues.period[0]).toBeInstanceOf(Date)
			expect(submittedValues.period[1]).toBeInstanceOf(Date)

			// Mutate value, then reset() restores cloned Date instances
			form.setValue('date', new Date(2027, 0, 1))
			expect(form.values.date.getFullYear()).toBe(2027)
			form.reset()
			expect(form.values.date).toBeInstanceOf(Date)
			expect(form.values.date.getFullYear()).toBe(2026)
			expect(form.values.period[0]).toBeInstanceOf(Date)
		})
	})

	describe('6. KSlider & KRangeSlider: Numeric value and tuple for range', () => {
		it('KSlider writes single number, and KRangeSlider writes [min, max] numeric tuple', async () => {
			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						initialValues: {
							volume: 25,
							priceRange: [100, 500] as [number, number]
						}
					})
					return { form: formInstance }
				},
				template: `
					<div class="test-form">
						<KSlider v-bind="form.register('volume')" :min="0" :max="100" label="Volume" />
						<KRangeSlider v-bind="form.register('priceRange')" :min="0" :max="1000" label="Price Range" />
					</div>
				`
			})

			const wrapper = mount(TestComponent, {
				global: { components: integrationGlobalComponents }
			})

			// 6a: KSlider - interact via native range input element
			const sliderInput = wrapper.findComponent(KSlider).find('input.slider-input')
			await sliderInput.setValue(80)
			await nextTick()

			expect(formInstance.values.volume).toBe(80)
			expect(typeof formInstance.values.volume).toBe('number')

			// 6b: KRangeSlider - interact via native min/max range inputs
			const minInput = wrapper.findComponent(KRangeSlider).find('input.slider-min')
			await minInput.setValue(150)
			await nextTick()

			const maxInput = wrapper.findComponent(KRangeSlider).find('input.slider-max')
			await maxInput.setValue(850)
			await nextTick()

			expect(formInstance.values.priceRange).toEqual([150, 850])
			expect(Array.isArray(formInstance.values.priceRange)).toBe(true)
		})
	})
})
