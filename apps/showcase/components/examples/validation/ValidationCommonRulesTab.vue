<template lang="pug">
KGrid(direction="column" gap="2rem")
	//- Required Fields
	ShowcaseViewer(title="Required Field Validation")
		template(#showcase)
			KGrid(direction="column" gap="1.5rem")
				p.section-hint Interactive validation that checks for mandatory non-empty inputs. Try typing or selecting an option.
				KGrid(direction="column" gap="1rem")
					.field-wrapper
						label.field-label Full Name (Required)
						KTextbox(
							v-model="reqName"
							placeholder="e.g. Ada Lovelace"
							:validation="reqNameValidation"
							:validationText="reqNameValidationText"
							showClear
						)
					.field-wrapper
						label.field-label Department (Required Selection)
						KCombobox(
							v-model="reqDepartment"
							:dataProvider="departmentProvider"
							labelField="label"
							valueField="value"
							placeholder="Select a department..."
							:validation="reqDeptValidation"
							:validationText="reqDeptValidationText"
							closeOnSelect
						)
					.field-wrapper
						KCheckbox(
							v-model="reqTerms"
							:validation="reqTermsValidation"
							:validationText="reqTermsValidationText"
						)
							template(#label)
								span I accept the mandatory terms of service and privacy policy
		template(#code)
			CodeBlock
				pre(v-pre).
					// Reactive Computed Validation
					const reqName = ref('')
					const reqNameValidation = computed(() => {
					  if (!reqName.value.trim()) return 'error'
					  return 'success'
					})
					const reqNameValidationText = computed(() => {
					  if (!reqName.value.trim()) return 'This field is required'
					  return 'Name is valid'
					})

					// Template Usage
					KTextbox(
					  v-model="reqName"
					  :validation="reqNameValidation"
					  :validationText="reqNameValidationText"
					  placeholder="e.g. Ada Lovelace"
					)

	//- Format & Pattern Validation
	ShowcaseViewer(title="Format & Pattern Matching")
		template(#showcase)
			KGrid(direction="column" gap="1.5rem")
				p.section-hint Format matching with regex and mask validation. Tests email syntax, website URLs, and masked phone numbers.
				KGrid(direction="column" gap="1rem")
					.field-wrapper
						label.field-label Email Address
						KTextbox(
							v-model="emailVal"
							type="email"
							placeholder="name@company.com"
							:validation="emailValidation"
							:validationText="emailValidationText"
							showClear
						)
					.field-wrapper
						label.field-label Website URL (Must start with https://)
						KTextbox(
							v-model="urlVal"
							placeholder="https://example.com"
							:validation="urlValidation"
							:validationText="urlValidationText"
							showClear
						)
					.field-wrapper
						label.field-label Phone Number (10 Digits Mask)
						KMaskTextbox(
							v-model="phoneVal"
							mask="(999) 999-9999"
							placeholder="(555) 000-0000"
							:validation="phoneValidation"
							:validationText="phoneValidationText"
							showClear
						)
		template(#code)
			CodeBlock
				pre(v-pre).
					// Email Regex with Warning & Error States
					const emailVal = ref('')
					const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

					const emailValidation = computed(() => {
					  if (!emailVal.value) return null
					  if (emailRegex.test(emailVal.value)) return 'success'
					  if (emailVal.value.includes('@') && !emailVal.value.includes('.')) return 'warning'
					  return 'error'
					})

					const emailValidationText = computed(() => {
					  if (!emailVal.value) return ''
					  if (emailRegex.test(emailVal.value)) return 'Valid email address format'
					  if (emailVal.value.includes('@') && !emailVal.value.includes('.')) return 'Incomplete domain (missing top-level domain e.g. .com)'
					  return 'Please enter a valid email address'
					})

	//- Length & Range Validation
	ShowcaseViewer(title="Length, Bounds & Numeric Range")
		template(#showcase)
			KGrid(direction="column" gap="1.5rem")
				p.section-hint Validates character limits, numeric thresholds, and dynamic character counters with warning states.
				KGrid(direction="column" gap="1rem")
					.field-wrapper
						label.field-label Username (3 to 15 characters)
						KTextbox(
							v-model="usernameVal"
							placeholder="Enter username..."
							:validation="usernameValidation"
							:validationText="usernameValidationText"
							showClear
						)
						.field-counter(:class="{ 'counter-error': usernameVal.length > 15 }")
							| {{ usernameVal.length }} / 15 characters
					.field-wrapper
						label.field-label Age (Must be between 18 and 65)
						KTextbox(
							v-model="ageVal"
							type="number"
							min="0"
							max="120"
							placeholder="e.g. 28"
							:validation="ageValidation"
							:validationText="ageValidationText"
						)
					.field-wrapper
						label.field-label Project Description (Min 20, Max 120 chars)
						KTextarea(
							v-model="descVal"
							:rows="3"
							placeholder="Describe your project goals..."
							:validation="descValidation"
							:validationText="descValidationText"
						)
						.field-counter(:class="descCounterClass")
							| {{ descVal.length }} / 120 characters
		template(#code)
			CodeBlock
				pre(v-pre).
					// Numeric Bounds
					const ageVal = ref('25')
					const ageValidation = computed(() => {
					  const num = parseInt(ageVal.value, 10)
					  if (isNaN(num)) return 'error'
					  if (num &lt; 18 || num &gt; 65) return 'error'
					  return 'success'
					})
					const ageValidationText = computed(() => {
					  const num = parseInt(ageVal.value, 10)
					  if (isNaN(num)) return 'Please enter a valid number'
					  if (num &lt; 18) return 'Must be at least 18 years old'
					  if (num &gt; 65) return 'Must be 65 or younger'
					  return 'Age is within acceptable range'
					})

	//- Password Strength & Confirmation
	ShowcaseViewer(title="Password Strength & Real-Time Confirmation")
		template(#showcase)
			KGrid(direction="column" gap="1.5rem")
				p.section-hint Real-time password complexity analysis and matching confirmation.
				KGrid(direction="column" gap="1rem")
					.field-wrapper
						label.field-label New Password
						KTextbox(
							v-model="passwordVal"
							type="password"
							placeholder="Enter strong password..."
							:validation="passwordValidation"
							:validationText="passwordValidationText"
						)
						.password-rules
							.rule-item(:class="{ met: pwdRules.hasMinLength }")
								span.rule-icon {{ pwdRules.hasMinLength ? '✓' : '○' }}
								span At least 8 characters
							.rule-item(:class="{ met: pwdRules.hasUpper }")
								span.rule-icon {{ pwdRules.hasUpper ? '✓' : '○' }}
								span Contains uppercase letter
							.rule-item(:class="{ met: pwdRules.hasNumber }")
								span.rule-icon {{ pwdRules.hasNumber ? '✓' : '○' }}
								span Contains number
							.rule-item(:class="{ met: pwdRules.hasSpecial }")
								span.rule-icon {{ pwdRules.hasSpecial ? '✓' : '○' }}
								span Contains special symbol (!@#$%^&amp;*)
					.field-wrapper
						label.field-label Confirm Password
						KTextbox(
							v-model="confirmPwdVal"
							type="password"
							placeholder="Re-enter password..."
							:validation="confirmPwdValidation"
							:validationText="confirmPwdValidationText"
						)
		template(#code)
			CodeBlock
				pre(v-pre).
					// Password Complexity & Match Confirmation
					const passwordVal = ref('')
					const confirmPwdVal = ref('')

					const confirmPwdValidation = computed(() => {
					  if (!confirmPwdVal.value) return null
					  if (confirmPwdVal.value === passwordVal.value) return 'success'
					  return 'error'
					})
					const confirmPwdValidationText = computed(() => {
					  if (!confirmPwdVal.value) return ''
					  if (confirmPwdVal.value === passwordVal.value) return 'Passwords match'
					  return 'Passwords do not match'
					})

	//- Date Selection Validation
	ShowcaseViewer(title="Date Validation (Future Booking)")
		template(#showcase)
			KGrid(direction="column" gap="1.5rem")
				p.section-hint Date validation verifying that an appointment is scheduled for a future weekday.
				.field-wrapper
					label.field-label Appointment Date
					KDatePicker(
						v-model="bookingDate"
						placeholder="Select future appointment date..."
						:validation="bookingDateValidation"
						:validationText="bookingDateValidationText"
						format="YYYY-MM-DD"
					)
		template(#code)
			CodeBlock
				pre(v-pre).
					const bookingDate = ref('')
					const bookingDateValidation = computed(() => {
					  if (!bookingDate.value) return null
					  const selected = new Date(bookingDate.value)
					  const today = new Date()
					  today.setHours(0, 0, 0, 0)
					  if (selected &lt; today) return 'error'
					  const day = selected.getDay()
					  if (day === 0 || day === 6) return 'warning'
					  return 'success'
					})
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue'
import { createDepartmentProvider, VALIDATION_EMAIL_REGEX } from '~/data/validationExamples'

const departmentProvider = createDepartmentProvider()

const reqName = ref('')
const reqDepartment = ref('')
const reqTerms = ref(false)

const reqNameValidation = computed(() => (!reqName.value.trim() ? 'error' : 'success'))
const reqNameValidationText = computed(() => (!reqName.value.trim() ? 'This field is required' : 'Name is valid'))
const reqDeptValidation = computed(() => (!reqDepartment.value ? 'error' : 'success'))
const reqDeptValidationText = computed(() => (!reqDepartment.value ? 'Please select a department' : 'Department confirmed'))
const reqTermsValidation = computed(() => (!reqTerms.value ? 'error' : 'success'))
const reqTermsValidationText = computed(() => (!reqTerms.value ? 'You must accept the terms to continue' : 'Terms accepted'))

const emailVal = ref('')
const emailValidation = computed(() => {
	if (!emailVal.value) return null
	if (VALIDATION_EMAIL_REGEX.test(emailVal.value)) return 'success'
	if (emailVal.value.includes('@') && !emailVal.value.includes('.')) return 'warning'
	return 'error'
})
const emailValidationText = computed(() => {
	if (!emailVal.value) return ''
	if (VALIDATION_EMAIL_REGEX.test(emailVal.value)) return 'Valid email format'
	if (emailVal.value.includes('@') && !emailVal.value.includes('.')) return 'Incomplete domain extension (e.g. .com)'
	return 'Please enter a valid email address (name@domain.com)'
})

const urlVal = ref('')
const urlValidation = computed(() => {
	if (!urlVal.value) return null
	if (/^https:\/\/[^\s$.?#].[^\s]*$/.test(urlVal.value)) return 'success'
	if (urlVal.value.startsWith('http://')) return 'warning'
	return 'error'
})
const urlValidationText = computed(() => {
	if (!urlVal.value) return ''
	if (/^https:\/\/[^\s$.?#].[^\s]*$/.test(urlVal.value)) return 'Valid secure HTTPS URL'
	if (urlVal.value.startsWith('http://')) return 'Insecure HTTP: We strongly recommend HTTPS'
	return 'URL must start with https:// and contain a valid domain'
})

const phoneVal = ref('')
const phoneValidation = computed(() => {
	if (!phoneVal.value) return null
	const digits = phoneVal.value.replace(/\D/g, '')
	return digits.length === 10 ? 'success' : 'error'
})
const phoneValidationText = computed(() => {
	if (!phoneVal.value) return ''
	const digits = phoneVal.value.replace(/\D/g, '')
	return digits.length === 10
		? 'Valid 10-digit phone number'
		: `Incomplete phone number (${digits.length}/10 digits entered)`
})

const usernameVal = ref('')
const usernameValidation = computed(() => {
	if (!usernameVal.value) return null
	if (usernameVal.value.length < 3 || usernameVal.value.length > 15) return 'error'
	return 'success'
})
const usernameValidationText = computed(() => {
	if (!usernameVal.value) return ''
	if (usernameVal.value.length < 3) return 'Username too short (minimum 3 characters)'
	if (usernameVal.value.length > 15) return 'Username too long (maximum 15 characters)'
	return 'Username length is valid'
})

const ageVal = ref('25')
const ageValidation = computed(() => {
	if (!ageVal.value) return 'error'
	const num = parseInt(ageVal.value, 10)
	if (isNaN(num) || num < 18 || num > 65) return 'error'
	return 'success'
})
const ageValidationText = computed(() => {
	if (!ageVal.value) return 'Age is required'
	const num = parseInt(ageVal.value, 10)
	if (isNaN(num)) return 'Please enter a valid numeric age'
	if (num < 18) return 'Applicant must be at least 18 years old'
	if (num > 65) return 'Applicant must be 65 or younger'
	return 'Age meets eligibility criteria'
})

const descVal = ref('')
const descCounterClass = computed(() => {
	if (descVal.value.length > 120) return 'counter-error'
	if (descVal.value.length >= 100) return 'counter-warning'
	return ''
})
const descValidation = computed(() => {
	if (!descVal.value) return null
	if (descVal.value.length > 120) return 'error'
	if (descVal.value.length < 20) return 'warning'
	return 'success'
})
const descValidationText = computed(() => {
	if (!descVal.value) return ''
	if (descVal.value.length > 120) return 'Character limit exceeded (maximum 120 characters)'
	if (descVal.value.length < 20) return 'Description is rather short (minimum 20 characters recommended)'
	return 'Description length is optimal'
})

const passwordVal = ref('')
const confirmPwdVal = ref('')
const pwdRules = computed(() => ({
	hasMinLength: passwordVal.value.length >= 8,
	hasUpper: /[A-Z]/.test(passwordVal.value),
	hasNumber: /[0-9]/.test(passwordVal.value),
	hasSpecial: /[!@#$%^&*(),.?":{}|<>]/.test(passwordVal.value)
}))
const passwordValidation = computed(() => {
	if (!passwordVal.value) return null
	const score = Object.values(pwdRules.value).filter(Boolean).length
	if (score <= 1) return 'error'
	if (score <= 3) return 'warning'
	return 'success'
})
const passwordValidationText = computed(() => {
	if (!passwordVal.value) return ''
	const score = Object.values(pwdRules.value).filter(Boolean).length
	if (score <= 1) return 'Weak password: add uppercase letters, numbers, and symbols'
	if (score <= 3) return 'Moderate password: consider adding special characters'
	return 'Strong password criteria fulfilled'
})
const confirmPwdValidation = computed(() => {
	if (!confirmPwdVal.value) return null
	return confirmPwdVal.value === passwordVal.value ? 'success' : 'error'
})
const confirmPwdValidationText = computed(() => {
	if (!confirmPwdVal.value) return ''
	return confirmPwdVal.value === passwordVal.value ? 'Passwords match' : 'Passwords do not match'
})

const bookingDate = ref('')
const bookingDateValidation = computed(() => {
	if (!bookingDate.value) return null
	const selected = new Date(bookingDate.value)
	const today = new Date()
	today.setHours(0, 0, 0, 0)
	if (selected < today) return 'error'
	const day = selected.getDay()
	return day === 0 || day === 6 ? 'warning' : 'success'
})
const bookingDateValidationText = computed(() => {
	if (!bookingDate.value) return ''
	const selected = new Date(bookingDate.value)
	const today = new Date()
	today.setHours(0, 0, 0, 0)
	if (selected < today) return 'Date cannot be in the past'
	const day = selected.getDay()
	return day === 0 || day === 6
		? 'Weekend appointment: Saturday and Sunday have limited support staff'
		: 'Date is available for reservation'
})
</script>

<style lang="scss" scoped>
.section-hint {
	color: var(--font-color-secondary);
	font-size: 0.9rem;
	line-height: 1.5;
	code {
		background-color: var(--neutral-200);
		color: var(--font-color-primary);
		padding: 0.15rem 0.35rem;
		border-radius: var(--border-radius-sm);
		font-size: 0.85em;
	}
}
.field-wrapper {
	display: flex;
	flex-direction: column;
	gap: 0.35rem;
	width: 100%;
}
.field-label {
	font-size: 0.825rem;
	font-weight: 600;
	color: var(--font-color-primary);
}
.field-counter {
	font-size: 0.75rem;
	color: var(--font-color-secondary);
	text-align: right;
	margin-top: 0.25rem;
	&.counter-warning { color: var(--warning-500); font-weight: 600; }
	&.counter-error { color: var(--danger-500); font-weight: 600; }
}
.password-rules {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
	gap: 0.5rem;
	margin-top: 0.5rem;
	padding: 0.75rem;
	background: var(--neutral-100);
	border: 1px solid var(--neutral-200);
	border-radius: var(--border-radius-sm);
	.rule-item {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.775rem;
		color: var(--font-color-secondary);
		transition: color 0.2s ease;
		.rule-icon { font-weight: bold; }
		&.met { color: var(--success-500); font-weight: 600; }
	}
}
</style>

