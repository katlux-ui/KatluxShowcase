<template lang="pug">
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
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { createDepartmentProvider } from '~/data/validationExamples'

const departmentProvider = createDepartmentProvider()

const matrixText = ref('invalid#user')
const matrixMask = ref('8001234567')
const matrixArea = ref('Great product and prompt delivery!')
const matrixCombo = ref('engineering')
const matrixRadio = ref('opt1')
const matrixCheck = ref(false)
const matrixDate = ref('2026-10-15')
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
</style>

