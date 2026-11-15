<template lang="pug">
.validation-showcase
	h1 Form Validation
	p.api-description Comprehensive form and input validation patterns in Katlux. Katlux form components feature native semantic validation states (#[code success], #[code warning], #[code error]) with custom feedback messaging (#[code validationText]), reactive computed rules, debounced async server checks, and full form submission handling.

	.schema-form-banner
		.banner-icon 🚀
		.banner-content
			strong Looking for Schema-Based Form Validation?
			p For enterprise forms with automatic state tracking (dirty, touched, submitting) and Zod / Standard Schema integration with zero boilerplate, use the #[NuxtLink.doc-link(to="/components/form") useKatluxForm Composable].

	KTabs
		//- TAB 1: COMMON VALIDATION RULES
		KTabItem(title="Common Rules" :isOpen="true")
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
											span Contains special symbol (!@#$%^&*)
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

		//- TAB 2: ALL COMPONENT TYPES
		KTabItem(title="Component Matrix")
			KGrid(direction="column" gap="2rem")
				ShowcaseViewer(title="Validation Across All Katlux Form Components")
					template(#showcase)
						KGrid(direction="column" gap="1.5rem")
							p.section-hint Every Katlux form component natively accepts #[code :validation] (#[code 'success' | 'warning' | 'error' | null]) and #[code :validationText].
							KGrid(direction="column" gap="1.25rem")
								KPanel
									template(#header) 1. KTextbox (Single-line Text)
									KTextbox(
										v-model="matrixText"
										validation="error"
										validationText="Username contains illegal characters"
										placeholder="e.g. invalid#user"
									)

								KPanel
									template(#header) 2. KMaskTextbox (Masked Phone / ID)
									KMaskTextbox(
										v-model="matrixMask"
										mask="(999) 999-9999"
										validation="warning"
										validationText="Area code 800 may incur special routing fees"
										placeholder="(999) 999-9999"
									)

								KPanel
									template(#header) 3. KTextarea (Multi-line Text)
									KTextarea(
										v-model="matrixArea"
										:rows="2"
										validation="success"
										validationText="Feedback complies with community guidelines"
										placeholder="Write comments..."
									)

								KPanel
									template(#header) 4. KCombobox (Dropdown Selection)
									KCombobox(
										v-model="matrixCombo"
										:dataProvider="departmentProvider"
										labelField="label"
										valueField="value"
										validation="error"
										validationText="Selected department is at maximum capacity"
										placeholder="Select department..."
										closeOnSelect
									)

								KPanel
									template(#header) 5. KRadiobox (Mutually Exclusive Options)
									KGrid(direction="column" gap="0.5rem")
										KRadiobox(
											v-model="matrixRadio"
											value="opt1"
											validation="error"
											validationText="Option 1 requires Enterprise tier"
										) Standard Tier
										KRadiobox(
											v-model="matrixRadio"
											value="opt2"
											validation="error"
										) Enterprise Tier

								KPanel
									template(#header) 6. KCheckbox (Agreement & Flags)
									KCheckbox(
										v-model="matrixCheck"
										validation="warning"
										validationText="Unchecked notifications will disable critical security alerts"
									) Receive monthly product digests

								KPanel
									template(#header) 7. KDatePicker (Calendar Date Selection)
									KDatePicker(
										v-model="matrixDate"
										validation="success"
										validationText="Selected date has available technician slots"
										placeholder="YYYY-MM-DD"
										format="YYYY-MM-DD"
									)
					template(#code)
						CodeBlock
							pre(v-pre).
								// All Katlux form components share the same validation prop signature:
								KTextbox(v-model="value" :validation="state" :validationText="message")
								KMaskTextbox(v-model="phone" mask="(999) 999-9999" :validation="state" :validationText="message")
								KTextarea(v-model="comments" :validation="state" :validationText="message")
								KCombobox(v-model="selected" :dataProvider="provider" :validation="state" :validationText="message")
								KRadiobox(v-model="tier" value="enterprise" :validation="state" :validationText="message")
								KCheckbox(v-model="agree" :validation="state" :validationText="message")
								KDatePicker(v-model="date" :validation="state" :validationText="message")

		//- TAB 3: INTERACTIVE SANDBOX
		KTabItem(title="Interactive Sandbox")
			KGrid(direction="column" gap="2rem")
				ShowcaseViewer(title="Semantic States Sandbox")
					template(#showcase)
						KGrid(direction="column" gap="1.5rem")
							p.section-hint Switch between semantic states and edit the feedback message to observe real-time styling updates across multiple components simultaneously.
							
							//- Sandbox Controls
							.showcase-validation-controls
								.control-field.state-selector
									label Validation State
									KCombobox(
										v-model="sandboxState"
										:dataProvider="validationStatesProvider"
										labelField="label"
										valueField="value"
										placeholder="Select state..."
										closeOnSelect
									)
								.control-field.message-input
									label Validation Text Message
									KTextbox(
										v-model="sandboxMessage"
										placeholder="Enter custom feedback message..."
									)

							//- Sandbox Preview Grid
							.sandbox-preview-card
								.sandbox-header
									.state-badge(:class="`badge-${sandboxState || 'clean'}`")
										span.badge-dot
										span Active State: {{ sandboxState ? sandboxState.toUpperCase() : 'NONE (DEFAULT)' }}
									span.state-hint {{ getStateDescription(sandboxState) }}

								KGrid(direction="column" gap="1rem")
									.field-wrapper
										label.field-label Textbox Feedback
										KTextbox(
											v-model="sandboxText"
											:validation="sandboxState"
											:validationText="sandboxMessage"
											placeholder="Input with validation styling..."
										)
									.field-wrapper
										label.field-label Combobox Feedback
										KCombobox(
											v-model="sandboxComboVal"
											:dataProvider="departmentProvider"
											labelField="label"
											valueField="value"
											:validation="sandboxState"
											:validationText="sandboxMessage"
											placeholder="Select an option..."
											closeOnSelect
										)
									.field-wrapper
										label.field-label Textarea Feedback
										KTextarea(
											v-model="sandboxAreaVal"
											:rows="2"
											:validation="sandboxState"
											:validationText="sandboxMessage"
											placeholder="Multi-line feedback..."
										)
									.field-wrapper
										KCheckbox(
											v-model="sandboxCheckVal"
											:validation="sandboxState"
											:validationText="sandboxMessage"
										) Checkbox item with semantic feedback

		//- TAB 4: ASYNC REMOTE VALIDATION
		KTabItem(title="Async Server Validation")
			KGrid(direction="column" gap="2rem")
				ShowcaseViewer(title="Debounced Remote Availability Check")
					template(#showcase)
						KGrid(direction="column" gap="1.5rem")
							p.section-hint Simulates an asynchronous server verification call (debounced 450ms). Try typing reserved usernames like #[code admin], #[code root], #[code katlux], or #[code test] to see rejection, or any other name to see instant confirmation.
							.field-wrapper
								label.field-label Check Username Availability
								KTextbox(
									v-model="asyncUsername"
									placeholder="e.g. johndoe, admin, katlux"
									:validation="asyncValidation"
									:validationText="asyncValidationText"
									:loading="asyncStatus === 'checking'"
									showClear
								)
							.async-status-card
								.async-indicator
									span.async-dot(:class="asyncStatus")
									span.async-status-text {{ asyncStatusLabel }}
								.reserved-hint
									span.hint-title Reserved names that trigger server conflict:
									.hint-tags
										span.tag admin
										span.tag root
										span.tag katlux
										span.tag support
										span.tag test
					template(#code)
						CodeBlock
							pre(v-pre).
								// Debounced Async Validation with State Tracking
								const asyncUsername = ref('')
								const asyncValidation = ref&lt;'success' | 'warning' | 'error' | null&gt;(null)
								const asyncValidationText = ref('')
								const isChecking = ref(false)
								let debounceTimer: ReturnType&lt;typeof setTimeout&gt; | null = null

								watch(asyncUsername, (newVal) => {
								  if (debounceTimer) clearTimeout(debounceTimer)
								  if (!newVal.trim()) {
								    isChecking.value = false
								    asyncValidation.value = null
								    asyncValidationText.value = ''
								    return
								  }
								  // Pending status with inline input loader
								  isChecking.value = true
								  asyncValidation.value = 'warning'
								  asyncValidationText.value = 'Checking availability with server...'

								  debounceTimer = setTimeout(async () => {
								    isChecking.value = false
								    const reserved = ['admin', 'root', 'katlux', 'support', 'test']
								    if (reserved.includes(newVal.toLowerCase().trim())) {
								      asyncValidation.value = 'error'
								      asyncValidationText.value = 'Username is already taken'
								    } else {
								      asyncValidation.value = 'success'
								      asyncValidationText.value = `Username "${newVal}" is available!`
								    }
								  }, 450)
								})

								// Template:
								// KTextbox(v-model="asyncUsername" :loading="isChecking" :validation="asyncValidation" :validationText="asyncValidationText" showClear)

		//- TAB 5: COMPLETE REAL-WORLD FORM
		KTabItem(title="Full Form Submission")
			KGrid(direction="column" gap="2rem")
				ShowcaseViewer(title="Complete Registration Form with Submission Validation")
					template(#showcase)
						KGrid(direction="column" gap="1.5rem")
							p.section-hint A complete real-world form lifecycle: untracked until submission, atomic validation across all inputs on submit, summary alert banners, and reset capability.

							//- Form Status Banners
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

							//- The Form Fields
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
												KRadiobox(
													v-model="regForm.tier"
													value="standard"
												) Standard (Free)
												KRadiobox(
													v-model="regForm.tier"
													value="pro"
												) Pro ($29/mo)
												KRadiobox(
													v-model="regForm.tier"
													value="enterprise"
												) Enterprise

									.field-wrapper
										label.field-label Candidate Bio & Notes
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

									//- Form Actions
									.form-actions
										KButton(type="primary" @click="handleFormSubmit") Submit Application
										KButton(type="light" @click="fillSampleData") Fill Valid Sample Data
										KButton(type="light" @click="resetForm") Reset Form

							//- Submitted JSON Preview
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

								function handleFormSubmit() {
								  formSubmitted.value = true
								  if (formErrors.value.length === 0) {
								    // Send payload to API
								    console.log('Form submitted successfully:', regForm)
								  }
								}

		//- TAB 6: API REFERENCE & GUIDE
		KTabItem(title="API Reference")
			KGrid(direction="column" gap="2rem")
				KPanel
					template(#header) Validation Attributes & Types
					p.api-description The following attributes are supported by all Katlux form components (#[code KTextbox], #[code KMaskTextbox], #[code KTextarea], #[code KCombobox], #[code KRadiobox], #[code KCheckbox], #[code KDatePicker], #[code KDateTimePicker], #[code KTreePicker]).
					table.api-table
						thead
							tr
								th Prop Name
								th Type
								th Default
								th Description
						tbody
							tr
								td validation
								td 'success' | 'warning' | 'error' | null
								td null
								td Semantic validation state. Automatically styles borders, outlines, and icons using the active preset design tokens.
							tr
								td validationText
								td string
								td ''
								td Text feedback displayed immediately beneath the component when validation is active.
				KPanel
					template(#header) Semantic Color Standards
					table.api-table
						thead
							tr
								th Semantic State
								th CSS Token
								th Recommended Use Case
						tbody
							tr
								td success
								td var(--success-500)
								td Confirms valid input, available username, verified email, or strong password.
							tr
								td warning
								td var(--warning-500)
								td Incomplete input, approaching character limit, password strength warnings, or asynchronous checks in-flight.
							tr
								td error
								td var(--danger-500)
								td Required field missing, invalid format, constraint violation, or server conflict.
							tr
								td null / default
								td var(--border-color)
								td Untouched, neutral clean state before user interaction or evaluation.
</template>

<script lang="ts" setup>
import { ref, reactive, computed, watch, onUnmounted } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

// -------------------------------------------------------------
// Providers
// -------------------------------------------------------------
const validationStatesProvider = new CFlatClientDataProvider()
validationStatesProvider.setData([
	{ label: 'None (Clean / Default)', value: null },
	{ label: 'Success', value: 'success' },
	{ label: 'Warning', value: 'warning' },
	{ label: 'Error', value: 'error' }
])

const departmentProvider = new CFlatClientDataProvider()
departmentProvider.setData([
	{ label: 'Engineering & Technology', value: 'engineering' },
	{ label: 'Product & Design', value: 'product' },
	{ label: 'Customer Experience', value: 'cx' },
	{ label: 'Operations & Infrastructure', value: 'operations' },
	{ label: 'Legal & Compliance', value: 'legal' }
])

// -------------------------------------------------------------
// Tab 1: Required Field Validation
// -------------------------------------------------------------
const reqName = ref('')
const reqDepartment = ref('')
const reqTerms = ref(false)

const reqNameValidation = computed(() => {
	if (!reqName.value.trim()) return 'error'
	return 'success'
})
const reqNameValidationText = computed(() => {
	if (!reqName.value.trim()) return 'This field is required'
	return 'Name is valid'
})

const reqDeptValidation = computed(() => {
	if (!reqDepartment.value) return 'error'
	return 'success'
})
const reqDeptValidationText = computed(() => {
	if (!reqDepartment.value) return 'Please select a department'
	return 'Department confirmed'
})

const reqTermsValidation = computed(() => {
	if (!reqTerms.value) return 'error'
	return 'success'
})
const reqTermsValidationText = computed(() => {
	if (!reqTerms.value) return 'You must accept the terms to continue'
	return 'Terms accepted'
})

// -------------------------------------------------------------
// Tab 1: Format & Pattern Matching
// -------------------------------------------------------------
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
	if (emailRegex.test(emailVal.value)) return 'Valid email format'
	if (emailVal.value.includes('@') && !emailVal.value.includes('.')) return 'Incomplete domain extension (e.g. .com)'
	return 'Please enter a valid email address (name@domain.com)'
})

const urlVal = ref('')
const urlValidation = computed(() => {
	if (!urlVal.value) return null
	if (/^https:\/\/[^\s$.?#].[^\s]*$/.test(urlVal.value)) return 'success'
	if (urlVal.value.startsWith('http://')) return 'warning'
	if (!urlVal.value.startsWith('https://')) return 'error'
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
	if (digits.length === 10) return 'success'
	return 'error'
})
const phoneValidationText = computed(() => {
	if (!phoneVal.value) return ''
	const digits = phoneVal.value.replace(/\D/g, '')
	if (digits.length === 10) return 'Valid 10-digit phone number'
	return `Incomplete phone number (${digits.length}/10 digits entered)`
})

// -------------------------------------------------------------
// Tab 1: Length & Bounds
// -------------------------------------------------------------
const usernameVal = ref('')
const usernameValidation = computed(() => {
	if (!usernameVal.value) return null
	if (usernameVal.value.length < 3) return 'error'
	if (usernameVal.value.length > 15) return 'error'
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
	if (isNaN(num)) return 'error'
	if (num < 18 || num > 65) return 'error'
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

// -------------------------------------------------------------
// Tab 1: Password Strength & Confirmation
// -------------------------------------------------------------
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
	if (confirmPwdVal.value === passwordVal.value) return 'success'
	return 'error'
})
const confirmPwdValidationText = computed(() => {
	if (!confirmPwdVal.value) return ''
	if (confirmPwdVal.value === passwordVal.value) return 'Passwords match'
	return 'Passwords do not match'
})

// -------------------------------------------------------------
// Tab 1: Date Validation
// -------------------------------------------------------------
const bookingDate = ref('')
const bookingDateValidation = computed(() => {
	if (!bookingDate.value) return null
	const selected = new Date(bookingDate.value)
	const today = new Date()
	today.setHours(0, 0, 0, 0)
	if (selected < today) return 'error'
	const day = selected.getDay()
	if (day === 0 || day === 6) return 'warning'
	return 'success'
})
const bookingDateValidationText = computed(() => {
	if (!bookingDate.value) return ''
	const selected = new Date(bookingDate.value)
	const today = new Date()
	today.setHours(0, 0, 0, 0)
	if (selected < today) return 'Date cannot be in the past'
	const day = selected.getDay()
	if (day === 0 || day === 6) return 'Weekend appointment: Saturday and Sunday have limited support staff'
	return 'Date is available for reservation'
})

// -------------------------------------------------------------
// Tab 2: Component Matrix Static Demos
// -------------------------------------------------------------
const matrixText = ref('invalid#user')
const matrixMask = ref('8001234567')
const matrixArea = ref('Great product and prompt delivery!')
const matrixCombo = ref('engineering')
const matrixRadio = ref('opt1')
const matrixCheck = ref(false)
const matrixDate = ref('2026-10-15')

// -------------------------------------------------------------
// Tab 3: Interactive Sandbox
// -------------------------------------------------------------
const sandboxState = ref<'success' | 'warning' | 'error' | null>('error')
const sandboxMessage = ref('This field is required and cannot be empty')
const sandboxText = ref('Sample input text')
const sandboxComboVal = ref('engineering')
const sandboxAreaVal = ref('Sample multiline text content')
const sandboxCheckVal = ref(true)

function getStateDescription(state: 'success' | 'warning' | 'error' | null) {
	if (state === 'success') return 'Input has met all validation constraints and is accepted.'
	if (state === 'warning') return 'Input is acceptable but has advisory conditions or minor caveats.'
	if (state === 'error') return 'Input violates required rules and must be corrected before continuing.'
	return 'Default clean state with standard border styling.'
}

// -------------------------------------------------------------
// Tab 4: Async Remote Validation
// -------------------------------------------------------------
const asyncUsername = ref('')
const asyncValidation = ref<'success' | 'warning' | 'error' | null>(null)
const asyncValidationText = ref('')
const asyncStatus = ref<'idle' | 'checking' | 'error' | 'success'>('idle')
const asyncStatusLabel = ref('Ready to verify')
let asyncTimer: ReturnType<typeof setTimeout> | null = null

watch(asyncUsername, (newVal) => {
	if (asyncTimer) clearTimeout(asyncTimer)
	const clean = newVal.trim()
	if (!clean) {
		asyncValidation.value = null
		asyncValidationText.value = ''
		asyncStatus.value = 'idle'
		asyncStatusLabel.value = 'Ready to verify'
		return
	}

	asyncStatus.value = 'checking'
	asyncStatusLabel.value = 'Contacting server...'
	asyncValidation.value = 'warning'
	asyncValidationText.value = `Checking availability for "${clean}"...`

	asyncTimer = setTimeout(() => {
		const reserved = ['admin', 'root', 'katlux', 'support', 'test', 'moderator']
		if (reserved.includes(clean.toLowerCase())) {
			asyncStatus.value = 'error'
			asyncStatusLabel.value = 'Conflict detected'
			asyncValidation.value = 'error'
			asyncValidationText.value = 'Username is already taken'
		} else {
			asyncStatus.value = 'success'
			asyncStatusLabel.value = 'Available'
			asyncValidation.value = 'success'
			asyncValidationText.value = `Username "${clean}" is available to register!`
		}
	}, 450)
})

onUnmounted(() => {
	if (asyncTimer) clearTimeout(asyncTimer)
})

// -------------------------------------------------------------
// Tab 5: Complete Real-World Form
// -------------------------------------------------------------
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
	} else if (!emailRegex.test(regForm.email)) {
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
		return emailRegex.test(regForm.email) ? 'success' : 'error'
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
		if (!emailRegex.test(regForm.email)) return 'Please enter a valid work email address'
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

function handleFormSubmit() {
	formSubmitted.value = true
}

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
.validation-showcase {

}

.api-description {
	color: var(--font-color-secondary);
	margin-bottom: 2rem;
	font-size: 1rem;
	line-height: 1.6;

	code {
		background-color: var(--neutral-200);
		color: var(--font-color-primary);
		padding: 0.15rem 0.4rem;
		border-radius: var(--border-radius-sm);
		font-size: 0.9em;
	}
}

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

	&.counter-warning {
		color: var(--warning-500);
		font-weight: 600;
	}

	&.counter-error {
		color: var(--danger-500);
		font-weight: 600;
	}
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

		.rule-icon {
			font-weight: bold;
		}

		&.met {
			color: var(--success-500);
			font-weight: 600;
		}
	}
}

.sandbox-preview-card {
	padding: 1.5rem;
	background: var(--neutral-100);
	border: 1px solid var(--neutral-200);
	border-radius: var(--border-radius-md);

	.sandbox-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 1rem;
		margin-bottom: 1.25rem;
		padding-bottom: 0.75rem;
		border-bottom: 1px solid var(--neutral-200);

		.state-badge {
			display: inline-flex;
			align-items: center;
			gap: 0.5rem;
			padding: 0.35rem 0.75rem;
			border-radius: 9999px;
			font-size: 0.775rem;
			font-weight: 700;
			letter-spacing: 0.05em;

			.badge-dot {
				width: 8px;
				height: 8px;
				border-radius: 50%;
			}

			&.badge-clean {
				background: var(--neutral-200);
				color: var(--font-color-secondary);
				.badge-dot { background: var(--font-color-secondary); }
			}

			&.badge-success {
				background: rgba(34, 197, 94, 0.15);
				color: var(--success-500);
				.badge-dot { background: var(--success-500); }
			}

			&.badge-warning {
				background: rgba(245, 158, 11, 0.15);
				color: var(--warning-500);
				.badge-dot { background: var(--warning-500); }
			}

			&.badge-error {
				background: rgba(239, 68, 68, 0.15);
				color: var(--danger-500);
				.badge-dot { background: var(--danger-500); }
			}
		}

		.state-hint {
			font-size: 0.8rem;
			color: var(--font-color-secondary);
		}
	}
}

.async-status-card {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: 1rem;
	padding: 1rem;
	background: var(--neutral-100);
	border: 1px solid var(--neutral-200);
	border-radius: var(--border-radius-sm);

	.async-indicator {
		display: flex;
		align-items: center;
		gap: 0.5rem;

		.async-dot {
			width: 10px;
			height: 10px;
			border-radius: 50%;

			&.idle { background: var(--neutral-400); }
			&.checking {
				background: var(--warning-500);
				animation: pulse 1s infinite alternate;
			}
			&.success { background: var(--success-500); }
			&.error { background: var(--danger-500); }
		}

		.async-status-text {
			font-size: 0.825rem;
			font-weight: 600;
			color: var(--font-color-primary);
		}
	}

	.reserved-hint {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;

		.hint-title {
			font-size: 0.75rem;
			color: var(--font-color-secondary);
		}

		.hint-tags {
			display: flex;
			gap: 0.25rem;

			.tag {
				font-size: 0.7rem;
				font-family: monospace;
				background: var(--neutral-200);
				padding: 0.15rem 0.35rem;
				border-radius: var(--border-radius-sm);
				color: var(--font-color-primary);
			}
		}
	}
}

@keyframes pulse {
	from { opacity: 0.4; }
	to { opacity: 1; }
}

.schema-form-banner {
	display: flex;
	align-items: flex-start;
	gap: 0.75rem;
	margin: 1rem 0 1.5rem 0;
	padding: 1rem 1.25rem;
	background: var(--neutral-100);
	border: 1px solid var(--neutral-200);
	border-left: 4px solid var(--color-primary);
	border-radius: var(--border-radius-md);

	.banner-icon {
		font-size: 1.25rem;
		line-height: 1;
	}

	.banner-content {
		strong {
			display: block;
			font-size: 0.9rem;
			color: var(--font-color-primary);
			margin-bottom: 0.25rem;
		}

		p {
			margin: 0;
			font-size: 0.85rem;
			line-height: 1.5;
			color: var(--font-color-secondary);
		}

		.doc-link {
			color: var(--color-primary);
			font-weight: 600;
			text-decoration: underline;

			&:hover {
				opacity: 0.85;
			}
		}
	}
}

.form-card {
	padding: 1.5rem;
	background: var(--neutral-100);
	border: 1px solid var(--neutral-200);
	border-radius: var(--border-radius-md);

	.form-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
		gap: 1.25rem;
	}

	.form-col {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}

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

.error-summary-list {
	margin: 0.5rem 0 0 1.25rem;
	padding: 0;
	font-size: 0.85rem;
	line-height: 1.6;
}

.submitted-data-card {
	padding: 1.25rem;
	background: var(--neutral-100);
	border: 1px solid var(--success-500);
	border-radius: var(--border-radius-md);

	.data-card-title {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--success-500);
		margin-bottom: 0.5rem;
	}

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

.api-table {
	width: 100%;
	border-collapse: collapse;
	margin-top: 0.5rem;

	th, td {
		padding: 0.75rem 1rem;
		text-align: left;
		border-bottom: 1px solid var(--neutral-200);
		font-size: 0.875rem;
	}

	th {
		background: var(--neutral-100);
		font-weight: 600;
		color: var(--font-color-primary);
	}

	td {
		color: var(--font-color-secondary);

		&:first-child {
			font-family: monospace;
			color: var(--font-color-primary);
			font-weight: 600;
		}
	}
}
</style>
