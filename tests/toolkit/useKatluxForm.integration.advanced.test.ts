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
	KDatePicker,
	KSlider
} from './useKatluxForm.integration.fixtures'

describe('TASK-026-3: useKatluxForm ↔ Real K* Components Integration (Advanced)', () => {
	beforeEach(setupFormIntegrationEnv)
	afterEach(teardownFormIntegrationEnv)

	describe('7. Nested path: register("address.city") writes to values.address.city', () => {
		it('supports nested dot-notation paths on KTextbox and writes deeply to form state', async () => {
			let formInstance!: ReturnType<typeof useKatluxForm<{ user: { address: { city: string; zip: string } } }>>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						initialValues: {
							user: {
								address: {
									city: 'Izmir',
									zip: '35000'
								}
							}
						}
					})
					return { form: formInstance }
				},
				template: `
					<div class="test-form">
						<KTextbox v-bind="form.register('user.address.city')" label="City" />
						<KTextbox v-bind="form.register('user.address.zip')" label="Zip" />
					</div>
				`
			})

			const wrapper = mount(TestComponent, {
				global: { components: integrationGlobalComponents }
			})

			const cityInput = wrapper.find('input[name="user.address.city"]')
			expect(cityInput.exists()).toBe(true)
			expect((cityInput.element as HTMLInputElement).value).toBe('Izmir')

			await cityInput.setValue('Istanbul')
			await nextTick()

			expect(formInstance.values.user.address.city).toBe('Istanbul')
			expect(formInstance.getValue('user.address.city')).toBe('Istanbul')

			const zipInput = wrapper.find('input[name="user.address.zip"]')
			await zipInput.setValue('34000')
			await nextTick()

			expect(formInstance.values.user.address.zip).toBe('34000')
		})
	})

	describe('8. transform option: Applies correctly to real component emitted value', () => {
		it('transforms component emitted value before saving into form state (e.g. uppercase and Number)', async () => {
			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						initialValues: {
							voucherCode: '',
							itemCount: 0
						}
					})
					return { form: formInstance }
				},
				template: `
					<div class="test-form">
						<KTextbox
							v-bind="form.register('voucherCode', { transform: (v) => String(v).toUpperCase().trim() })"
							label="Voucher"
						/>
						<KTextbox
							v-bind="form.register('itemCount', { transform: Number })"
							label="Count"
						/>
					</div>
				`
			})

			const wrapper = mount(TestComponent, {
				global: { components: integrationGlobalComponents }
			})

			const voucherInput = wrapper.find('input[name="voucherCode"]')
			await voucherInput.setValue('  summer-sale  ')
			await nextTick()

			expect(formInstance.values.voucherCode).toBe('SUMMER-SALE')

			const countInput = wrapper.find('input[name="itemCount"]')
			await countInput.setValue('42')
			await nextTick()

			expect(formInstance.values.itemCount).toBe(42)
			expect(typeof formInstance.values.itemCount).toBe('number')
		})
	})

	describe('9. Focus on error: document.activeElement is the inner native input of the first invalid component', () => {
		it('focuses inner native input of KTextbox on failed submit, not the wrapper div', async () => {
			const schema = z.object({
				fullName: z.string().min(1, 'Full name is required')
			})

			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						schema,
						initialValues: { fullName: '' },
						focusOnError: true
					})
					const onSubmit = formInstance.handleSubmit(() => {})
					return { form: formInstance, onSubmit }
				},
				template: `
					<form @submit.prevent="onSubmit">
						<KTextbox v-bind="form.register('fullName')" label="Full Name" />
						<button type="submit" id="submit-btn">Submit</button>
					</form>
				`
			})

			const wrapper = mount(TestComponent, {
				attachTo: document.body,
				global: { components: integrationGlobalComponents }
			})

			const submitBtn = wrapper.find('#submit-btn')
			await submitBtn.trigger('submit')

			await nextTick()
			await new Promise((r) => setTimeout(r, 20))

			const active = document.activeElement as HTMLElement
			expect(active).not.toBeNull()
			expect(active.tagName).toBe('INPUT')
			expect((active as HTMLInputElement).name).toBe('fullName')
			expect(active.classList.contains('KTextbox-wrapper')).toBe(false)

			wrapper.unmount()
		})

		it('focuses inner combobox trigger element of KCombobox on failed submit when it is the first invalid component', async () => {
			const deptProvider = new CFlatClientDataProvider()
			deptProvider.setData([{ id: 'eng', label: 'Engineering' }])

			const schema = z.object({
				department: z.string().min(1, 'Department is required')
			})

			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						schema,
						initialValues: { department: '' },
						focusOnError: true
					})
					const onSubmit = formInstance.handleSubmit(() => {})
					return { form: formInstance, onSubmit, deptProvider }
				},
				template: `
					<form @submit.prevent="onSubmit">
						<KCombobox
							v-bind="form.register('department')"
							:dataProvider="deptProvider"
							labelField="label"
							valueField="id"
						/>
						<button type="submit" id="submit-btn">Submit</button>
					</form>
				`
			})

			const wrapper = mount(TestComponent, {
				attachTo: document.body,
				global: { components: integrationGlobalComponents }
			})

			const submitBtn = wrapper.find('#submit-btn')
			await submitBtn.trigger('submit')

			await nextTick()
			await new Promise((r) => setTimeout(r, 20))

			const active = document.activeElement as HTMLElement
			expect(active).not.toBeNull()
			// Focus must be on inner focusable element (role="combobox" with tabindex="0"), NOT the outer wrapper div
			expect(active.getAttribute('role')).toBe('combobox')
			expect(active.getAttribute('tabindex')).toBe('0')
			expect(active.classList.contains('KCombobox-wrapper')).toBe(false)

			wrapper.unmount()
		})
	})

	describe('10. v-validation coexistence: Document precedence and verify no duplicate error messages', () => {
		/**
		 * Precedence Specification:
		 * 1. Direct component template props (`:validation`, `:validationText`) have highest precedence.
		 * 2. Field register options (`register('field', { validation, validationText })`) override schema errors.
		 * 3. Default: Form schema validation issues populate `form.errors.value[path]`.
		 *
		 * In all cases, the component renders at most one `.validation-text` element.
		 */
		it('direct component props override register-derived errors without rendering duplicate messages', async () => {
			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						initialValues: { email: 'bad' }
					})
					// Form sets an active error
					formInstance.setError('email', 'Schema invalid email')
					return { form: formInstance }
				},
				template: `
					<div class="test-form">
						<KTextbox
							v-bind="form.register('email')"
							validation="warning"
							validationText="Explicit warning override"
							label="Email"
						/>
					</div>
				`
			})

			const wrapper = mount(TestComponent, {
				global: { components: integrationGlobalComponents }
			})

			// Only ONE validation text element exists
			const valElements = wrapper.findAll('.validation-text')
			expect(valElements).toHaveLength(1)

			// Direct prop wins over form error
			expect(valElements[0].classes()).toContain('is-warning')
			expect(valElements[0].text()).toBe('Explicit warning override')
		})

		it('register options validation and validationText override form schema errors cleanly', async () => {
			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						initialValues: { code: '' }
					})
					formInstance.setError('code', 'Default schema error')
					return { form: formInstance }
				},
				template: `
					<div class="test-form">
						<KTextbox
							v-bind="form.register('code', { validation: 'warning', validationText: 'Scoped warning text' })"
							label="Code"
						/>
					</div>
				`
			})

			const wrapper = mount(TestComponent, {
				global: { components: integrationGlobalComponents }
			})

			const valElements = wrapper.findAll('.validation-text')
			expect(valElements).toHaveLength(1)
			expect(valElements[0].classes()).toContain('is-warning')
			expect(valElements[0].text()).toBe('Scoped warning text')
		})
	})

	describe('11. Reset: form.reset() visually clears every real component', () => {
		it('resets all real components (textbox, textarea, mask, combobox, checkbox, datepicker, slider) back to initial visual and reactive state', async () => {
			const categoryProvider = new CFlatClientDataProvider()
			categoryProvider.setData([
				{ id: 'tech', label: 'Technology' },
				{ id: 'design', label: 'Design' }
			])

			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: integrationGlobalComponents,
				setup() {
					formInstance = useKatluxForm({
						initialValues: {
							title: '',
							details: '',
							phone: '',
							category: '',
							isFeatured: false,
							publishDate: '',
							rating: 0
						}
					})
					return { form: formInstance, categoryProvider }
				},
				template: `
					<div class="test-form">
						<KTextbox v-bind="form.register('title')" label="Title" />
						<KTextarea v-bind="form.register('details')" label="Details" />
						<KMaskTextbox v-bind="form.register('phone')" mask="(###) ###-####" label="Phone" />
						<KCombobox
							v-bind="form.register('category')"
							:dataProvider="categoryProvider"
							labelField="label"
							valueField="id"
							placeholder="Select category..."
						/>
						<KCheckbox v-bind="form.register('isFeatured')" label="Featured" />
						<KDatePicker v-bind="form.register('publishDate')" format="YYYY-MM-DD" label="Publish Date" placeholder="YYYY-MM-DD" />
						<KSlider v-bind="form.register('rating')" :min="0" :max="10" label="Rating" />
					</div>
				`
			})

			const wrapper = mount(TestComponent, {
				global: { components: integrationGlobalComponents }
			})

			// --- 1. Populate all components with dirty user input ---
			const titleInput = wrapper.find('input[name="title"]')
			await titleInput.setValue('Amazing Product')

			const detailsTextarea = wrapper.find('textarea[name="details"]')
			await detailsTextarea.setValue('Multi-line description')

			const maskInput = wrapper.findComponent(KMaskTextbox).find('input')
			await maskInput.setValue('5551239876')

			const combo = wrapper.findComponent(KCombobox)
			combo.vm.selectItem({ id: 'tech', label: 'Technology' })

			const cbInput = wrapper.findComponent(KCheckbox).find('input[type="checkbox"]')
			await cbInput.setValue(true)

			const datePicker = wrapper.findComponent(KDatePicker)
			datePicker.vm.$emit('update:modelValue', new Date(2025, 11, 25))

			const slider = wrapper.findComponent(KSlider)
			slider.vm.$emit('update:value', 8)

			formInstance.setError('title', 'Temporary error before reset')
			await nextTick()

			// Verify form is dirty and inputs reflect new values
			expect(formInstance.isDirty.value).toBe(true)
			expect(formInstance.errors.value.title).toBe('Temporary error before reset')
			expect(wrapper.find('.KCombobox__selected-content-item').text()).toBe('Technology')
			expect((titleInput.element as HTMLInputElement).value).toBe('Amazing Product')
			expect((cbInput.element as HTMLInputElement).checked).toBe(true)

			// --- 2. Call form.reset() ---
			formInstance.reset()
			await nextTick()

			// --- 3. Verify reactive state reset ---
			expect(formInstance.isDirty.value).toBe(false)
			expect(formInstance.submitCount.value).toBe(0)
			expect(Object.keys(formInstance.errors.value).length).toBe(0)
			expect(formInstance.values.title).toBe('')
			expect(formInstance.values.details).toBe('')
			expect(formInstance.values.phone).toBe('')
			expect(formInstance.values.category).toBe('')
			expect(formInstance.values.isFeatured).toBe(false)
			expect(formInstance.values.publishDate).toBe('')
			expect(formInstance.values.rating).toBe(0)

			// --- 4. Verify concrete visual DOM reset ---
			expect((titleInput.element as HTMLInputElement).value).toBe('')
			expect((detailsTextarea.element as HTMLTextAreaElement).value).toBe('')
			expect((maskInput.element as HTMLInputElement).value).toBe('')

			// Combobox visually cleared: placeholder displayed, no selected-content-item
			expect(wrapper.find('.KCombobox__selected-content-item').exists()).toBe(false)
			expect(wrapper.find('.KCombobox__selected-content-placeholder').text()).toBe('Select category...')

			// Checkbox unchecked
			expect((cbInput.element as HTMLInputElement).checked).toBe(false)

			// DatePicker input text visually cleared
			const dateInput = wrapper.findComponent(KDatePicker).find('input')
			expect((dateInput.element as HTMLInputElement).value).toBe('')

			// All error message elements cleared from DOM
			expect(wrapper.findAll('.validation-text.is-error')).toHaveLength(0)
		})
	})
})

