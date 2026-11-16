<template lang="pug">
KGrid(direction="column" gap="2rem")
	ShowcaseViewer(title="Complete Registration Form with Submission Validation")
		template(#showcase)
			KGrid(direction="column" gap="1.5rem")
				p.section-hint A complete real-world form lifecycle: untracked until submission, atomic validation across all inputs on submit, summary alert banners, and reset capability.

				KAlert(
					v-if="formSubmitted && formErrors.length > 0"
					type="danger"
					title="Validation Errors Detected"
					:dismissible="true"
				)
					p Please correct the following {{ formErrors.length }} issue{{ formErrors.length > 1 ? 's' : '' }} before proceeding:
					ul.error-summary-list
						li(v-for="err in formErrors" :key="err") {{ err }}

				KAlert(
					v-if="formSubmitted && formErrors.length === 0"
					type="success"
					title="Registration Successful!"
					:dismissible="true"
				)
					p All validation checks passed successfully. Your account has been provisioned.

				.form-card
					KGrid(direction="column" gap="1.25rem")
						.form-row
							.form-col
								label.field-label Full Name *
								KTextbox(
									v-model="regForm.name"
									placeholder="Jane Doe"
									:validation="getFieldState('name')"
									:validationText="getFieldMessage('name')"
									showClear
								)
							.form-col
								label.field-label Work Email *
								KTextbox(
									v-model="regForm.email"
									type="email"
									placeholder="jane@company.com"
									:validation="getFieldState('email')"
									:validationText="getFieldMessage('email')"
									showClear
								)

						.form-row
							.form-col
								label.field-label Contact Phone *
								KMaskTextbox(
									v-model="regForm.phone"
									mask="(999) 999-9999"
									placeholder="(555) 123-4567"
									:validation="getFieldState('phone')"
									:validationText="getFieldMessage('phone')"
									showClear
								)
							.form-col
								label.field-label Department *
								KCombobox(
									v-model="regForm.department"
									:dataProvider="departmentProvider"
									labelField="label"
									valueField="value"
									placeholder="Select department..."
									:validation="getFieldState('department')"
									:validationText="getFieldMessage('department')"
									closeOnSelect
								)

						.form-row
							.form-col
								label.field-label Target Start Date *
								KDatePicker(
									v-model="regForm.startDate"
									placeholder="YYYY-MM-DD"
									:validation="getFieldState('startDate')"
									:validationText="getFieldMessage('startDate')"
									format="YYYY-MM-DD"
								)
							.form-col
								label.field-label Account Tier
								KGrid(direction="row" gap="1rem")
									KRadiobox(v-model="regForm.tier" value="standard") Standard (Free)
									KRadiobox(v-model="regForm.tier" value="pro") Pro ($29/mo)
									KRadiobox(v-model="regForm.tier" value="enterprise") Enterprise

						.field-wrapper
							label.field-label Candidate Bio &amp; Notes
							KTextarea(
								v-model="regForm.bio"
								:rows="3"
								placeholder="Brief introduction or background..."
								:validation="getFieldState('bio')"
								:validationText="getFieldMessage('bio')"
							)

						.field-wrapper
							KCheckbox(
								v-model="regForm.terms"
								:validation="getFieldState('terms')"
								:validationText="getFieldMessage('terms')"
							)
								template(#label)
									span I confirm that all submitted details are accurate and agree to the Terms of Service *

						.form-actions
							KButton(type="primary" @click="handleFormSubmit") Submit Application
							KButton(type="light" @click="fillSampleData") Fill Valid Sample Data
							KButton(type="light" @click="resetForm") Reset Form

				.submitted-data-card(v-if="formSubmitted && formErrors.length === 0")
					h4.data-card-title Validated Submission Payload:
					pre.data-preview {{ JSON.stringify(regForm, null, 2) }}
		template(#code)
			CodeBlock
				pre(v-pre).
					// Real-World Form Validation Handler
					const regForm = reactive({
					  name: '',
					  email: '',
					  phone: '',
					  department: '',
					  startDate: '',
					  terms: false
					})
					const formSubmitted = ref(false)

					const formErrors = computed(() => {
					  const errors: string[] = []
					  if (!regForm.name.trim()) errors.push('Full Name is required')
					  if (!regForm.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regForm.email)) {
					    errors.push('Valid Email Address is required')
					  }
					  if (!regForm.department) errors.push('Department selection is required')
					  if (!regForm.terms) errors.push('You must accept the terms of service')
					  return errors
					})
</template>

<script lang="ts" setup>
import { ref, reactive, computed } from 'vue'
import { createDepartmentProvider, VALIDATION_EMAIL_REGEX } from '~/data/validationExamples'

const departmentProvider = createDepartmentProvider()

const regForm = reactive({
	name: '',
	email: '',
	phone: '',
	department: '',
	startDate: '',
	tier: 'pro',
	bio: '',
	terms: false
})

const formSubmitted = ref(false)

const formErrors = computed(() => {
	const errs: string[] = []
	if (!regForm.name.trim()) errs.push('Full Name is required')
	if (!regForm.email.trim()) {
		errs.push('Work Email is required')
	} else if (!VALIDATION_EMAIL_REGEX.test(regForm.email)) {
		errs.push('Work Email must be a valid email address')
	}
	const digits = regForm.phone.replace(/\D/g, '')
	if (!digits) {
		errs.push('Contact Phone is required')
	} else if (digits.length < 10) {
		errs.push('Contact Phone must have all 10 digits')
	}
	if (!regForm.department) errs.push('Department selection is required')
	if (!regForm.startDate) errs.push('Target Start Date is required')
	if (!regForm.terms) errs.push('You must agree to the Terms of Service')
	return errs
})

function getFieldState(field: keyof typeof regForm): 'success' | 'warning' | 'error' | null {
	if (!formSubmitted.value) return null
	if (field === 'name') return regForm.name.trim() ? 'success' : 'error'
	if (field === 'email') {
		if (!regForm.email.trim()) return 'error'
		return VALIDATION_EMAIL_REGEX.test(regForm.email) ? 'success' : 'error'
	}
	if (field === 'phone') {
		const digits = regForm.phone.replace(/\D/g, '')
		if (!digits) return 'error'
		return digits.length === 10 ? 'success' : 'error'
	}
	if (field === 'department') return regForm.department ? 'success' : 'error'
	if (field === 'startDate') return regForm.startDate ? 'success' : 'error'
	if (field === 'terms') return regForm.terms ? 'success' : 'error'
	if (field === 'bio') return regForm.bio.length > 200 ? 'error' : null
	return null
}

function getFieldMessage(field: keyof typeof regForm): string {
	if (!formSubmitted.value) return ''
	if (field === 'name' && !regForm.name.trim()) return 'Full Name is required'
	if (field === 'email') {
		if (!regForm.email.trim()) return 'Work Email is required'
		if (!VALIDATION_EMAIL_REGEX.test(regForm.email)) return 'Please enter a valid work email address'
	}
	if (field === 'phone') {
		const digits = regForm.phone.replace(/\D/g, '')
		if (!digits) return 'Contact Phone is required'
		if (digits.length < 10) return `Incomplete phone number (${digits.length}/10 digits)`
	}
	if (field === 'department' && !regForm.department) return 'Please select a department'
	if (field === 'startDate' && !regForm.startDate) return 'Please choose a target start date'
	if (field === 'terms' && !regForm.terms) return 'You must agree to continue'
	if (field === 'bio' && regForm.bio.length > 200) return 'Bio cannot exceed 200 characters'
	return ''
}

function handleFormSubmit() { formSubmitted.value = true }

function fillSampleData() {
	regForm.name = 'Alex Morgan'
	regForm.email = 'alex.morgan@example.com'
	regForm.phone = '5558492041'
	regForm.department = 'engineering'
	regForm.startDate = '2026-10-01'
	regForm.tier = 'pro'
	regForm.bio = 'Senior full-stack engineer experienced in Vue 3, Nuxt, and distributed data systems.'
	regForm.terms = true
	formSubmitted.value = false
}

function resetForm() {
	regForm.name = ''
	regForm.email = ''
	regForm.phone = ''
	regForm.department = ''
	regForm.startDate = ''
	regForm.tier = 'standard'
	regForm.bio = ''
	regForm.terms = false
	formSubmitted.value = false
}
</script>

<style lang="scss" scoped>
.section-hint { color: var(--font-color-secondary); font-size: 0.9rem; line-height: 1.5; }
.field-wrapper { display: flex; flex-direction: column; gap: 0.35rem; width: 100%; }
.field-label { font-size: 0.825rem; font-weight: 600; color: var(--font-color-primary); }
.form-card {
	padding: 1.5rem;
	background: var(--neutral-100);
	border: 1px solid var(--neutral-200);
	border-radius: var(--border-radius-md);
	.form-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1.25rem; }
	.form-col { display: flex; flex-direction: column; gap: 0.35rem; }
	.form-actions {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		flex-wrap: wrap;
		margin-top: 1rem;
		padding-top: 1rem;
		border-top: 1px solid var(--neutral-200);
	}
}
.error-summary-list { margin: 0.5rem 0 0 1.25rem; padding: 0; font-size: 0.85rem; line-height: 1.6; }
.submitted-data-card {
	padding: 1.25rem;
	background: var(--neutral-100);
	border: 1px solid var(--success-500);
	border-radius: var(--border-radius-md);
	.data-card-title { font-size: 0.85rem; font-weight: 700; color: var(--success-500); margin-bottom: 0.5rem; }
	.data-preview {
		font-size: 0.8rem;
		font-family: 'JetBrains Mono', 'Fira Code', Consolas, monospace;
		background: var(--neutral-200);
		padding: 1rem;
		border-radius: var(--border-radius-sm);
		overflow-x: auto;
		color: var(--font-color-primary);
	}
}
</style>

