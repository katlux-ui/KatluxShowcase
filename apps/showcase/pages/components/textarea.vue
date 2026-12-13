<template lang="pug">
h1 Textarea
p.api-description Use the KTextarea component for multi-line text input fields.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Multi-line Text Inputs")
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Basic Textarea
						KTextarea(label="Example Label" v-model="text1" placeholder="Type something here...")

					KPanel
						template(#header) Custom Rows (8 rows)
						KTextarea(v-model="text2" :rows="8" placeholder="A taller text area...")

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
							KTextarea(v-model="text3" :validation="validState" :validationText="validText" placeholder="Validation feedback will appear here")
			template(#code)
				CodeBlock
					pre.
						// Basic usage
						KTextarea(v-model="text" placeholder="Enter comments")

						// With custom height
						KTextarea(v-model="text" :rows="8")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KTextarea component using these attributes.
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
									td Required. Binding value for the input text
								tr
									td placeholder
									td string
									td ''
									td Input placeholder text
								tr
									td rows
									td number
									td 4
									td Number of text rows (controls the height of the textarea)
								tr
									td validation
									td 'success' | 'warning' | 'error' | null
									td null
									td Semantic validation state.
								tr
									td validationText
									td string
									td ''
									td message to display below the textarea.
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KTextarea component.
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
									td Emitted when textarea content changes (for v-model).
								tr
									td input
									td Event
									td Native input event fired on user keystroke.
								tr
									td change
									td Event
									td Native change event fired on commit/blur.
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const text1 = ref('')
const text2 = ref('')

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
</style>
