<template lang="pug">
h1 Radiobox
p.api-description Use the KRadiobox component to allow users to select a single option from a predefined set of mutually exclusive options.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Mutually Exclusive Options")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					div
						h3 Label Prop
						KRadiobox(v-model="radioModel" value="radio1" label="Standard Radiobox")
					div
						h3 Label Slot
						KRadiobox(v-model="radioModel" value="radio2")
							template(#label)
								span.custom-colored-label Custom Colored Label
					div
						h3 Disabled State
						KRadiobox(disabled value="radio3" label="Radiobox disabled")
					p.mt-2 Selected: {{ radioModel || 'None' }}
			template(#code)
				CodeBlock
					pre(v-pre).
						// Using Label Prop
						KRadiobox(v-model="radioModel" value="radio1" label="Standard Radiobox")

						// Using Label Slot
						KRadiobox(v-model="radioModel" value="radio2")
						  template(#label)
						    span.custom-colored-label Custom Colored Label

						// Disabled State
						KRadiobox(disabled value="radio3" label="Radiobox disabled")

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
					KGrid(direction="column")
						KRadiobox(v-model="validRadio" value="r1" :validation="validState" :validationText="validText") Option with validation text
						KRadiobox(v-model="validRadio" value="r2" :validation="validState") Another option sharing the state
			template(#code)
				CodeBlock
					pre(v-pre).
						KRadiobox(v-model="validRadio" value="r1" :validation="validState" :validationText="validText") Option with validation text
						KRadiobox(v-model="validRadio" value="r2" :validation="validState") Another option sharing the state
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KRadiobox component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td modelValue (v-model)
									td any
									td -
									td Binding value for the selected radio button
								tr
									td value
									td string
									td -
									td The value of this specific radio button
								tr
									td label
									td string
									td -
									td Optional label text (can also use default slot)
								tr
									td disabled
									td boolean
									td false
									td Disables the radiobox
								tr
									td validation
									td 'success' | 'warning' | 'error' | null
									td null
									td Semantic validation state.
								tr
									td validationText
									td string
									td ''
									td message to display below the radiobox.
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KRadiobox component.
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
									td Emitted when selected radio value changes (for v-model).
								tr
									td change
									td any
									td Emitted on user selection change.
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const radioModel = ref('radio1')

const validState = ref<'success' | 'warning' | 'error' | null>(null)
const validText = ref('Please select an option')
const validRadio = ref('r1')

const validationStatesProvider = new CFlatClientDataProvider()
validationStatesProvider.setData([
	{ label: 'None', value: null },
	{ label: 'Success', value: 'success' },
	{ label: 'Warning', value: 'warning' },
	{ label: 'Error', value: 'error' }
])
</script>

<style lang="scss" scoped>
.mt-2 {
	margin-top: 10px;
	font-weight: 500;
}
.custom-colored-label {
	color: var(--primary-500);
	font-weight: bold;
}
</style>
