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

const validState = ref<any>(null)
const validText = ref('You must agree to continue')
const validCheck = ref(false)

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
