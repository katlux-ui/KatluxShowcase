<template lang="pug">
h1 Checkbox
p.api-description Use the KCheckbox component to allow the user to select one or more items from a set.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Basic Checkboxes")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					div
						h3 Label Prop
						KCheckbox(v-model="checkbox1Checked" label="Standard Checkbox")
					div
						h3 Label Slot
						KCheckbox(v-model="checkbox2Checked")
							template(#label)
								span.custom-colored-label Custom Colored Label
					div
						h3 Disabled State
						KCheckbox(disabled label="Checkbox disabled")

		ShowcaseViewer(title="Validation States")
			template(#showcase)
				KGrid(direction="column")
					.showcase-validation-controls
						.control-field.state-selector
							label State
							KCombobox(v-model="validState" :dataProvider="validationStatesProvider" labelField="label" valueField="value" placeholder="Select state" closeOnSelect)
						.control-field.message-input
							label message
							KTextbox(v-model="validText" placeholder="Enter validation message")
					KCheckbox(v-model="validCheck" :validation="validState" :validationText="validText") I agree to the terms and conditions
			template(#code)
				CodeBlock
					pre(v-pre).
						// Using Label Prop
						KCheckbox(v-model="checkbox1Checked" label="Standard Checkbox")

						// Using Label Slot
						KCheckbox(v-model="checkbox2Checked")
						  template(#label)
						    span.custom-colored-label Custom Colored Label

						// Disabled State
						KCheckbox(disabled label="Checkbox disabled")

		ShowcaseViewer(title="Indeterminate State")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					div
						h3 Tri-State Checkbox
						KCheckbox(
							v-model="indeterminateChecked"
							:indeterminate="isIndeterminateState"
							@update:indeterminate="isIndeterminateState = $event"
							label="Partially Selected"
						)
						.indeterminate-controls(style="margin-top: 1rem; display: flex; align-items: center; gap: 1rem;")
							KButton(@click="toggleIndeterminate" size="small") Reset to Indeterminate
							span(style="font-size: 13px; color: var(--font-color-secondary, #666);")
								| State: {{ isIndeterminateState ? 'Indeterminate (-)' : (indeterminateChecked ? 'Checked (✓)' : 'Unchecked') }}
			template(#code)
				CodeBlock
					pre(v-pre).
						// With v-model or @update:indeterminate
						KCheckbox(
						  v-model="checked"
						  :indeterminate="isIndeterminate"
						  @update:indeterminate="isIndeterminate = $event"
						  label="Partially Selected"
						)
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the KCheckbox component using these attributes.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td disabled
							td boolean
							td false
							td Disables the checkbox
						tr
							td value
							td any
							td undefined
							td The value to be used when the checkbox is checked in a group
						tr
							td label
							td string
							td ''
							td The text to display next to the checkbox
						tr
							td indeterminate
							td boolean
							td false
							td Displays the checkbox in a tri-state (dash icon) indicating a partially selected state.
						tr
							td validation
							td 'success' | 'warning' | 'error' | null
							td null
							td Semantic validation state.
						tr
							td validationText
							td string
							td ''
							td message to display below the checkbox.
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KCheckbox component.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td update:modelValue
									td any
									td Emitted when checked state changes (for v-model).
								tr
									td update:indeterminate
									td boolean
									td Emitted when indeterminate state drops to false upon user interaction.
								tr
									td change
									td any
									td Emitted on user toggle interaction.
					KPanel
						template(#header) Slots
						p.api-description Use these slots to customize the KCheckbox content.
						table.api-table
							thead
								tr
									th Name
									th Description
							tbody
								tr
									td label
									td Custom content for the checkbox label (overrides the label prop)
								tr
									td default
									td Fallback content for the label area
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
const checkbox1Checked = ref(false)
const checkbox2Checked = ref(false)

const validState = ref<'success' | 'warning' | 'error' | null>(null)
const validText = ref('You must agree to continue')
const validCheck = ref(false)

const indeterminateChecked = ref(false)
const isIndeterminateState = ref(true)

const toggleIndeterminate = () => {
	isIndeterminateState.value = true
	indeterminateChecked.value = false
}

const validationStatesProvider = new CFlatClientDataProvider()
validationStatesProvider.setData([
	{ label: 'None', value: null },
	{ label: 'Success', value: 'success' },
	{ label: 'Warning', value: 'warning' },
	{ label: 'Error', value: 'error' }
])
</script>

<style lang="scss" scoped>
.custom-colored-label {
	color: var(--primary-500);
	font-weight: bold;
}
</style>
