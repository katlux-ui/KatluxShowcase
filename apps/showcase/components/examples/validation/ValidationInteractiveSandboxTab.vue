<template lang="pug">
KGrid(direction="column" gap="2rem")
	ShowcaseViewer(title="Semantic States Sandbox")
		template(#showcase)
			KGrid(direction="column" gap="1.5rem")
				p.section-hint Switch between semantic states and edit the feedback message to observe real-time styling updates across multiple components simultaneously.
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
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { createDepartmentProvider, createValidationStatesProvider } from '~/data/validationExamples'

const validationStatesProvider = createValidationStatesProvider()
const departmentProvider = createDepartmentProvider()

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
</script>

<style lang="scss" scoped>
.section-hint {
	color: var(--font-color-secondary);
	font-size: 0.9rem;
	line-height: 1.5;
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

			.badge-dot { width: 8px; height: 8px; border-radius: 50%; }
			&.badge-clean { background: var(--neutral-200); color: var(--font-color-secondary); .badge-dot { background: var(--font-color-secondary); } }
			&.badge-success { background: rgba(34, 197, 94, 0.15); color: var(--success-500); .badge-dot { background: var(--success-500); } }
			&.badge-warning { background: rgba(245, 158, 11, 0.15); color: var(--warning-500); .badge-dot { background: var(--warning-500); } }
			&.badge-error { background: rgba(239, 68, 68, 0.15); color: var(--danger-500); .badge-dot { background: var(--danger-500); } }
		}

		.state-hint {
			font-size: 0.8rem;
			color: var(--font-color-secondary);
		}
	}
}
</style>

