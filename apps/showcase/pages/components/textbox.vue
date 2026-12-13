<template lang="pug">
h1 Textbox
p.api-description Use the KTextbox component for standard single-line text input.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Single-line Text Input")
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Basic Textbox
						KTextbox(label="Example Label" v-model="text1" placeholder="Type something...")
						.values Value: {{ text1 }}

					KPanel
						template(#header) With Clear Button
						KTextbox(v-model="text2" placeholder="Has a clear button" showClear)
						.values Value: {{ text2 }}

					KPanel
						template(#header) Password Input
						KTextbox(v-model="password" type="password" placeholder="Enter password")
						.values Value: {{ password }}

					KPanel
						template(#header) Number Input (with min/max validation)
						KTextbox(
							v-model="numberVal" 
							type="number" 
							min="0" 
							max="100" 
							step="5" 
							placeholder="0-100"
							:validation="numberValidation"
							:validationText="numberValidationText"
						)
						.values Value: {{ numberVal }} (Min: 20, Max: 80, Step: 5)

					KPanel
						template(#header) Validation States
						KGrid(direction="column")
							.showcase-validation-controls
								.control-field.state-selector
									label State
									KCombobox(v-model="validState" :dataProvider="validationStatesProvider" labelField="label" valueField="value" placeholder="Select state" closeOnSelect)
								.control-field.message-input
									label message
									KTextbox(v-model="validText" placeholder="Enter validation message")
							KTextbox(v-model="text3" :validation="validState" :validationText="validText" placeholder="Validation feedback will appear here")
			template(#code)
				CodeBlock
					pre(v-pre).
						// Basic usage
						KTextbox(label="Example Label" v-model="text" placeholder="Enter name")

						// With clear icon
						KTextbox(v-model="text" showClear)

						// Password type
						KTextbox(v-model="password" type="password")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KTextbox component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td label
									td string
									td ''
									td There will be a label.
								tr
									td modelValue (v-model)
									td string
									td -
									td Required. Binding value for the input
								tr
									td placeholder
									td string
									td ''
									td Input placeholder text
								tr
									td showClear
									td boolean
									td false
									td Displays an 'x' icon to clear the input when it has a value
								tr
									td loading
									td boolean
									td false
									td Displays an inline loading spinner inside the textbox
								tr
									td type
									td string
									td 'text'
									td HTML input type ('text', 'password', 'email', 'url', 'tel', 'search', 'number')
								tr
									td validation
									td 'success' | 'warning' | 'error' | null
									td null
									td Semantic validation state. Changes border color and enables validation message display.
								tr
									td validationText
									td string
									td ''
									td message to display below the input when a validation state is active.
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KTextbox component.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td update:modelValue
									td string
									td Emitted when input value changes (for v-model).
								tr
									td input
									td Event
									td Native input event fired on user keystroke.
								tr
									td change
									td Event
									td Native change event fired on commit/blur.
								tr
									td clear
									td void
									td Emitted when the clear icon is clicked.
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const text1 = ref('')
const text2 = ref('Clear me!')
const password = ref('')
const numberVal = ref('50')

const numberValidation = computed(() => {
	const val = parseFloat(numberVal.value)
	if (isNaN(val)) return null
	if (val > 80 || val < 20) return 'error'
	return 'success'
})

const numberValidationText = computed(() => {
	const val = parseFloat(numberVal.value)
	if (isNaN(val)) return ''
	if (val > 100) return 'Value cannot be greater than 100'
	if (val < 0) return 'Value cannot be less than 0'
	return 'Value is within range'
})

const validState = ref<'success' | 'warning' | 'error' | null>(null)
const validText = ref('This field is required')
const text3 = ref('')

const validationStatesProvider = new CFlatClientDataProvider()
validationStatesProvider.setData([
	{ label: 'None', value: null },
	{ label: 'Success', value: 'success' },
	{ label: 'Warning', value: 'warning' },
	{ label: 'Error', value: 'error' }
])
</script>

<style lang="scss" scoped>
.values {
	margin-top: 8px;
	font-size: 14px;
	color: var(--font-color-primary);
	font-weight: 500;
}
</style>
