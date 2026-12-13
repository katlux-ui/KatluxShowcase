<template lang="pug">
.form-validation-page
	.header-section
		h1 Form Validation (useKatluxForm)
		p.api-description Enterprise schema-based form management composable for Katlux components with zero runtime dependencies. Supports Standard Schema (#[code @standard-schema/spec]), Zod, and custom validators with automatic prop binding.

		//- Cross-link Banner to Directives / Component-Level Validation
		.validation-link-banner
			.banner-icon 💡
			.banner-content
				strong Component-Level vs. Form-Level Validation
				p Katlux inputs natively support semantic validation props (#[code :validation] and #[code :validationText]). For individual component state rules and manual validation, see the #[NuxtLink.doc-link(to="/directives/validation") Component Validation Showcase]. #[code useKatluxForm] builds on top of those exact same component states to eliminate boilerplate across full multi-field forms.

	KTabs
		KTabItem(title="Examples" :isOpen="true")
			ShowcaseViewer(title="Enterprise Schema Form with useKatluxForm")
				template(#showcase)
					KGrid(direction="column" gap="1.5rem")
						//- Mode Switcher
						.form-card
							.form-row
								.form-col
									label.field-label Validation Trigger Strategy
									.mode-buttons
										button.mode-btn(
											type="button" 
											:class="{ active: currentMode === 'onBlur' }" 
											@click="changeMode('onBlur')"
										) onBlur (Default)
										button.mode-btn(
											type="button" 
											:class="{ active: currentMode === 'onChange' }" 
											@click="changeMode('onChange')"
										) onChange
										button.mode-btn(
											type="button" 
											:class="{ active: currentMode === 'onSubmit' }" 
											@click="changeMode('onSubmit')"
										) onSubmit
									p.field-hint
										span(v-if="currentMode === 'onBlur'") Fields validate once unfocused (blurred). Once invalid, errors clear immediately on change.
										span(v-else-if="currentMode === 'onChange'") Fields validate on every single keystroke.
										span(v-else) Fields validate only when the submit button is clicked.

						//- Main Form
						.form-card
							form(@submit.prevent="submitForm")
								KGrid(direction="column" gap="1.25rem")
									.form-row
										.form-col
											label.field-label Full Name *
											KTextbox(
												placeholder="e.g. Jane Doe" 
												v-bind="register('name')"
												showClear
											)
										.form-col
											label.field-label Work Email Address *
											KTextbox(
												type="email" 
												placeholder="jane@company.com" 
												v-bind="register('email')"
												showClear
											)

									.form-row
										.form-col
											label.field-label Account Password *
											KTextbox(
												type="password" 
												placeholder="Minimum 6 characters" 
												v-bind="register('password')"
											)
										.form-col
											label.field-label Organization Role *
											KCombobox(
												placeholder="Select role..." 
												:dataProvider="roleProvider" 
												labelField="label" 
												valueField="value" 
												closeOnSelect 
												v-bind="register('role')"
											)

									.field-wrapper
										KCheckbox(
											v-bind="register('acceptTerms')"
										)
											template(#label)
												span I confirm the details provided and agree to the Terms of Service & Privacy Policy *

									//- Form Actions
									.form-actions
										KButton(
											type="primary" 
											:loading="isSubmitting"
											@click="submitForm"
										) Submit Application
										KButton(
											type="light" 
											@click="fillSampleData"
										) Fill Valid Sample Data
										KButton(
											type="light" 
											@click="() => reset()"
										) Reset Form

						//- Success Submission Banner
						.submitted-data-card(v-if="submittedData")
							h4.data-card-title Validated Submission Payload:
							pre.data-preview {{ JSON.stringify(submittedData, null, 2) }}

						//- Form State Inspector Panel
						.form-card
							h3.inspector-title Reactive Form State Inspector
							.inspector-grid
								.stat-chip
									span.label isDirty
									span.value(:class="{ active: isDirty }") {{ isDirty }}
								.stat-chip
									span.label isValid
									span.value(:class="{ active: isValid }") {{ isValid }}
								.stat-chip
									span.label isSubmitting
									span.value(:class="{ active: isSubmitting }") {{ isSubmitting }}
								.stat-chip
									span.label submitCount
									span.value {{ submitCount }}

							.state-section
								h4 Current Form Values:
								pre.data-preview {{ JSON.stringify(values, null, 2) }}

							.state-section(v-if="Object.keys(errors).length > 0")
								h4 Active Errors (Mapped to Component Validation Props):
								pre.data-preview.error-preview {{ JSON.stringify(errors, null, 2) }}

				template(#code)
					CodeBlock
						pre(v-pre).
							// 1. Define schema (Standard Schema, Zod, or Custom)
							import { useKatluxForm } from '@katlux/toolkit/composables'

							const schema = {
							  safeParse: (data) => {
							    const issues = []
							    if (!data.name || data.name.trim().length < 3) {
							      issues.push({ path: ['name'], message: 'Full name must be at least 3 characters' })
							    }
							    if (!data.email?.includes('@')) {
							      issues.push({ path: ['email'], message: 'Valid email required' })
							    }
							    if (!data.password || data.password.length < 6) {
							      issues.push({ path: ['password'], message: 'Password must be at least 6 characters' })
							    }
							    if (!data.role) {
							      issues.push({ path: ['role'], message: 'Please select a role' })
							    }
							    if (!data.acceptTerms) {
							      issues.push({ path: ['acceptTerms'], message: 'You must accept the terms of service' })
							    }
							    return issues.length ? { success: false, error: { issues } } : { success: true, data }
							  }
							}

							// 2. Initialize composable
							const { register, handleSubmit, values, errors, isSubmitting, reset } = useKatluxForm({
							  schema,
							  initialValues: { name: '', email: '', password: '', role: '', acceptTerms: false },
							  mode: 'onBlur'
							})

							// 3. Handle submission
							const submitForm = handleSubmit(async (output) => {
							  await api.save(output)
							})

							// 4. Zero-boilerplate template binding
							// KTextbox(label="Full Name" v-bind="register('name')")
							// KTextbox(label="Email" v-bind="register('email')")
							// KButton(type="primary" :loading="isSubmitting" @click="submitForm") Submit

		KTabItem(title="API Reference")
			KGrid(direction="column" gap="2rem")
				KPanel
					template(#header) useKatluxForm Options
					p.api-description Configuration parameters accepted by the #[code useKatluxForm] composable.
					table.api-table
						thead
							tr
								th Name
								th Type
								th Default
								th Description
						tbody
							tr
								td initialValues
								td Record&lt;string, any&gt;
								td {}
								td Initial state dictionary for form fields.
							tr
								td schema
								td StandardSchema | ZodSchema | Function
								td undefined
								td Validation schema implementing Standard Schema spec, Zod safeParse, or a custom validator callback.
							tr
								td mode
								td 'onBlur' | 'onChange' | 'onSubmit'
								td 'onBlur'
								td Strategy for triggering field validation.
							tr
								td reValidateMode
								td 'onBlur' | 'onChange' | 'onSubmit'
								td 'onChange'
								td Trigger strategy when a field already has an active error.
							tr
								td focusOnError
								td boolean
								td true
								td Automatically focus the first invalid input element upon failed submission.

				KPanel
					template(#header) Return Object & Binding Contract
					p.api-description The returned reactive properties and helpers for managing form state.
					table.api-table
						thead
							tr
								th Property / Method
								th Type
								th Description
						tbody
							tr
								td register(path, options?)
								td Function
								td Returns #[code { name, modelValue, 'onUpdate:modelValue', validation, validationText, onBlur }] matching Katlux input props.
							tr
								td handleSubmit(onValid, onInvalid?)
								td Function
								td Submission wrapper executing validation, first-error focus management, and callback invocation.
							tr
								td values
								td Reactive&lt;TValues&gt;
								td Reactive object containing current form values.
							tr
								td errors
								td Ref&lt;Record&lt;string, string&gt;&gt;
								td Map of field dot-paths to their active error messages.
							tr
								td isDirty
								td ComputedRef&lt;boolean&gt;
								td True if any registered field has been modified by user keystroke.
							tr
								td isValid
								td ComputedRef&lt;boolean&gt;
								td True when the form has zero active errors.
							tr
								td isSubmitting
								td Ref&lt;boolean&gt;
								td True while an async onValid handler is in progress.
							tr
								td reset(newValues?)
								td Function
								td Restores form values to initial state and clears all errors, touched, and dirty flags.
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { useKatluxForm, type ValidationMode } from '#toolkit/composables/useKatluxForm'
import { CFlatClientDataProvider } from '@katlux/providers'

interface IFormShowcaseValues {
	name: string
	email: string
	password: string
	role: string
	acceptTerms: boolean
}

const currentMode = ref<ValidationMode>('onBlur')
const submittedData = ref<IFormShowcaseValues | null>(null)

const roleProvider = new CFlatClientDataProvider()
roleProvider.setData([
	{ label: 'Frontend Developer', value: 'frontend' },
	{ label: 'Backend Engineer', value: 'backend' },
	{ label: 'Engineering Lead', value: 'lead' },
	{ label: 'Product Designer', value: 'design' }
])

const formSchema = {
	safeParse: (data: unknown) => {
		const fieldValues = (data ?? {}) as Partial<IFormShowcaseValues>
		const issues: Array<{ path: string[]; message: string }> = []
		if (!fieldValues.name || fieldValues.name.trim().length < 3) {
			issues.push({ path: ['name'], message: 'Full name must be at least 3 characters' })
		}
		if (!fieldValues.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fieldValues.email)) {
			issues.push({ path: ['email'], message: 'Please provide a valid email address' })
		}
		if (!fieldValues.password || fieldValues.password.length < 6) {
			issues.push({ path: ['password'], message: 'Password must contain at least 6 characters' })
		}
		if (!fieldValues.role) {
			issues.push({ path: ['role'], message: 'Please select your role' })
		}
		if (!fieldValues.acceptTerms) {
			issues.push({ path: ['acceptTerms'], message: 'You must accept the terms of service' })
		}

		if (issues.length > 0) {
			return { success: false as const, error: { issues } }
		}
		return { success: true as const, data: fieldValues as IFormShowcaseValues }
	}
}

let form = useKatluxForm({
	schema: formSchema,
	initialValues: {
		name: '',
		email: '',
		password: '',
		role: '',
		acceptTerms: false
	},
	mode: currentMode.value
})

let { register, handleSubmit, values, errors, isDirty, isValid, isSubmitting, submitCount, reset, setValue } = form

function changeMode(newMode: ValidationMode) {
	currentMode.value = newMode
	form = useKatluxForm({
		schema: formSchema,
		initialValues: {
			name: values.name,
			email: values.email,
			password: values.password,
			role: values.role,
			acceptTerms: values.acceptTerms
		},
		mode: newMode
	})
	register = form.register
	handleSubmit = form.handleSubmit
	values = form.values
	errors = form.errors
	isDirty = form.isDirty
	isValid = form.isValid
	isSubmitting = form.isSubmitting
	submitCount = form.submitCount
	reset = form.reset
	setValue = form.setValue
}

function fillSampleData() {
	setValue('name', 'Ada Lovelace')
	setValue('email', 'ada@lovelace.org')
	setValue('password', 'AnalyticalEngine1843!')
	setValue('role', 'lead')
	setValue('acceptTerms', true)
}

const submitForm = (e?: Event) => {
	return handleSubmit(async (output) => {
		await new Promise((r) => setTimeout(r, 600))
		submittedData.value = output
	})(e)
}
</script>

<style lang="scss" scoped>
.form-validation-page {
	display: flex;
	flex-direction: column;
	gap: 1.5rem;
}

.validation-link-banner {
	display: flex;
	align-items: flex-start;
	gap: 0.75rem;
	margin-top: 1rem;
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

	.field-label {
		display: block;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--font-color-primary);
		margin-bottom: 0.25rem;
	}

	.field-hint {
		font-size: 0.8rem;
		color: var(--font-color-secondary);
		margin: 0.5rem 0 0 0;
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

.mode-buttons {
	display: flex;
	gap: 0.5rem;
	flex-wrap: wrap;

	.mode-btn {
		padding: 0.45rem 0.9rem;
		border-radius: var(--border-radius-sm);
		font-size: 0.8rem;
		font-weight: 500;
		cursor: pointer;
		border: 1px solid var(--neutral-200);
		background: var(--neutral-200);
		color: var(--font-color-primary);
		transition: all 0.15s ease;

		&:hover {
			border-color: var(--color-primary);
		}

		&.active {
			background: var(--color-primary);
			color: #ffffff;
			border-color: var(--color-primary);
		}
	}
}

.field-wrapper {
	margin: 0.5rem 0;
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
}

.inspector-title {
	font-size: 0.95rem;
	font-weight: 600;
	color: var(--font-color-primary);
	margin-top: 0;
	margin-bottom: 1rem;
}

.inspector-grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
	gap: 0.75rem;
	margin-bottom: 1.25rem;

	.stat-chip {
		background: var(--neutral-200);
		border: 1px solid var(--neutral-200);
		border-radius: var(--border-radius-sm);
		padding: 0.6rem 0.8rem;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;

		.label {
			font-size: 0.7rem;
			text-transform: uppercase;
			color: var(--font-color-secondary);
			font-weight: 600;
		}

		.value {
			font-size: 0.95rem;
			font-weight: 700;
			color: var(--font-color-primary);

			&.active {
				color: var(--color-primary);
			}
		}
	}
}

.state-section {
	margin-top: 1rem;

	h4 {
		font-size: 0.75rem;
		text-transform: uppercase;
		margin-bottom: 0.4rem;
		color: var(--font-color-secondary);
	}
}

.data-preview {
	font-size: 0.8rem;
	font-family: 'JetBrains Mono', 'Fira Code', Consolas, monospace;
	background: var(--neutral-200);
	padding: 1rem;
	border-radius: var(--border-radius-sm);
	overflow-x: auto;
	color: var(--font-color-primary);
	margin: 0;

	&.error-preview {
		border-left: 3px solid var(--danger-500);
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
