import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { z } from 'zod'
import { useKatluxForm } from '../../packages/katlux-toolkit/src/runtime/composables/useKatluxForm'
import { CFlatClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'
import { clearPresetComponentCache } from '../../packages/katlux-toolkit/src/runtime/composables/usePresetComponent'

// Import real K* global components (which dynamically bind and render their real default presets)
import KTextbox from '../../packages/katlux-toolkit/src/runtime/components/KTextbox/KTextbox.global.vue'
import KTextarea from '../../packages/katlux-toolkit/src/runtime/components/KTextarea/KTextarea.global.vue'
import KMaskTextbox from '../../packages/katlux-toolkit/src/runtime/components/KMaskTextbox/KMaskTextbox.global.vue'
import KCombobox from '../../packages/katlux-toolkit/src/runtime/components/KCombobox/KCombobox.global.vue'
import KCheckbox from '../../packages/katlux-toolkit/src/runtime/components/KCheckbox/KCheckbox.global.vue'
import KRadiobox from '../../packages/katlux-toolkit/src/runtime/components/KRadiobox/KRadiobox.global.vue'
import KDatePicker from '../../packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.global.vue'
import KSlider from '../../packages/katlux-toolkit/src/runtime/components/KSlider/KSlider.global.vue'
import KRangeSlider from '../../packages/katlux-toolkit/src/runtime/components/KRangeSlider/KRangeSlider.global.vue'

// Real helper & layout components used by presets
import KDropdown from '../../packages/katlux-toolkit/src/runtime/components/KDropdown/KDropdown.global.vue'
import KGrid from '../../packages/katlux-toolkit/src/runtime/components/KGrid/KGrid.global.vue'
import KCalendar from '../../packages/katlux-toolkit/src/runtime/components/KCalendar/KCalendar.global.vue'
import KIcon from '../../packages/katlux-toolkit/src/runtime/components/KIcon/KIcon.global.vue'

const globalComponents = {
	KTextbox,
	KTextarea,
	KMaskTextbox,
	KCombobox,
	KCheckbox,
	KRadiobox,
	KDatePicker,
	KSlider,
	KRangeSlider,
	KDropdown,
	KGrid,
	KCalendar,
	KIcon
}

describe('TASK-026-3: useKatluxForm ↔ Real K* Components Integration', () => {
	beforeEach(() => {
		clearPresetComponentCache()
		document.body.innerHTML = ''
	})

	afterEach(() => {
		clearPresetComponentCache()
		document.body.innerHTML = ''
		vi.restoreAllMocks()
	})

	describe('1. KTextbox: Value binding, validation triggers, error rendering & ARIA attributes', () => {
		it('updates form.values on input, validates on blur, renders error message in component, and sets aria-invalid', async () => {
			const schema = z.object({
				username: z.string().min(5, 'Username must be at least 5 characters')
			})

			let formInstance!: ReturnType<typeof useKatluxForm>

			const TestComponent = defineComponent({
				components: globalComponents,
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
				global: { components: globalComponents }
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
				components: globalComponents,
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
				global: { components: globalComponents }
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
				components: globalComponents,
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
				global: { components: globalComponents }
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
				components: globalComponents,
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
				global: { components: globalComponents }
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
				components: globalComponents,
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
				global: { components: globalComponents }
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
				components: globalComponents,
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
				global: { components: globalComponents }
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

	describe('7. Nested path: register("address.city") writes to values.address.city', () => {
		it('supports nested dot-notation paths on KTextbox and writes deeply to form state', async () => {
			let formInstance!: ReturnType<typeof useKatluxForm<{ user: { address: { city: string; zip: string } } }>>

			const TestComponent = defineComponent({
				components: globalComponents,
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
				global: { components: globalComponents }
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
				components: globalComponents,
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
				global: { components: globalComponents }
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
				components: globalComponents,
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
				global: { components: globalComponents }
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
				components: globalComponents,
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
				global: { components: globalComponents }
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
				components: globalComponents,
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
				global: { components: globalComponents }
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
				components: globalComponents,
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
				global: { components: globalComponents }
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
				components: globalComponents,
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
				global: { components: globalComponents }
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
