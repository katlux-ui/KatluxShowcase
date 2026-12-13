<template lang="pug">
h1 MaskTextbox
p.api-description Use the KMaskTextbox component to format and restrict user input according to a specified mask pattern (e.g. for phone numbers, dates, credit cards).

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Phone Number
						KMaskTextbox(label="Example Label" v-model="_phone" mask="(999) 999-9999" placeholder="Phone number" showClear)
						.values
							span.label Raw value:
							span.value {{ _phone }}
					KPanel
						template(#header) Smart Date (DD/MM/YYYY)
						p.description DD = day (01-31), MM = month (01-12), YYYY = year (4 digits)
						KMaskTextbox(v-model="_date" mask="DD/MM/YYYY" placeholder="DD/MM/YYYY" showClear)
						.values
							span.label Raw value:
							span.value {{ _date }}
					KPanel
						template(#header) US Date (MM-DD-YYYY)
						p.description MM = month (01-12), DD = day (01-31), YYYY = year
						KMaskTextbox(v-model="_usDate" mask="MM-DD-YYYY" placeholder="MM-DD-YYYY" showClear)
						.values
							span.label Raw value:
							span.value {{ _usDate }}
					KPanel
						template(#header) Time (24-hour)
						p.description HH = hour (00-23), mm = minute (00-59), ss = second (00-59)
						KMaskTextbox(v-model="_time" mask="HH:mm:ss" placeholder="HH:mm:ss" showClear)
						.values
							span.label Raw value:
							span.value {{ _time }}
					KPanel
						template(#header) Credit Card
						p.description Mask: 9999 9999 9999 9999
						KMaskTextbox(v-model="_creditCard" mask="9999 9999 9999 9999" placeholder="Credit Card" showClear)
						.values
							span.label Raw value:
							span.value {{ _creditCard }}
					KPanel
						template(#header) Social Security Number
						p.description Mask: 999-99-9999
						KMaskTextbox(v-model="_ssn" mask="999-99-9999" placeholder="SSN" showClear)
						.values
							span.label Raw value:
							span.value {{ _ssn }}
					KPanel
						template(#header) Auto UPPERCASE
						p.description Mask: AAA-AAA (A = auto-uppercase) - Type lowercase letters, they convert!
						KMaskTextbox(v-model="_upper" mask="AAA-AAA" placeholder="AUTO UPPERCASE" showClear)
						.values
							span.label Raw value:
							span.value {{ _upper }}
					KPanel
						template(#header) Auto lowercase
						p.description Mask: aaa-aaa (a = auto-lowercase) - Type uppercase, they convert!
						KMaskTextbox(v-model="_lower" mask="aaa-aaa" placeholder="auto lowercase" showClear)
						.values
							span.label Raw value:
							span.value {{ _lower }}
					KPanel
						template(#header) License Plate (Any Case)
						p.description Mask: LLL-9999 (L = any letter, keeps case as typed)
						KMaskTextbox(v-model="_license" mask="LLL-9999" placeholder="License Plate" showClear)
						.values
							span.label Raw value:
							span.value {{ _license }}
					KPanel
						template(#header) mixed format
						p.description Mask: AA99-aaa-*** (A=upper, 9=digit, a=lower, *=alphanumeric)
						KMaskTextbox(v-model="_mixed" mask="AA99-aaa-***" placeholder="Mixed format" showClear)
						.values
							span.label Raw value:
							span.value {{ _mixed }}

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
							KMaskTextbox(v-model="validVal" mask="(999) 999-9999" :validation="validState" :validationText="validText" placeholder="Validation feedback on masked input")
			template(#code)
				CodeBlock
					pre.
						// Phone formatting
						KMaskTextbox(v-model="phone" mask="(999) 999-9999" placeholder="Phone number" showClear)

						// Date formatting
						KMaskTextbox(v-model="date" mask="DD/MM/YYYY" placeholder="DD/MM/YYYY")

						// Credit Card
						KMaskTextbox(v-model="creditCard" mask="9999 9999 9999 9999" placeholder="Credit Card")
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KMaskTextbox component using these attributes.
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
									td mask
									td string
									td -
									td Required. The mask pattern string (e.g. '(999) 999-9999')
								tr
									td modelValue (v-model)
									td string
									td ''
									td The raw unmasked value
								tr
									td placeholder
									td string
									td ''
									td Input placeholder text
								tr
									td showClear
									td boolean
									td false
									td Displays a clear button when input has value
								tr
									td validation
									td 'success' | 'warning' | 'error' | null
									td null
									td Semantic validation state.
								tr
									td validationText
									td string
									td ''
									td message to display below the input.
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KMaskTextbox component.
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
									td Emitted with the raw unmasked value when input changes.
								tr
									td input
									td Event
									td Native input event on user interaction.
								tr
									td change
									td Event
									td Native change event on blur/commit.
								tr
									td clear
									td void
									td Emitted when clear icon is clicked.
					KPanel
						template(#header) Mask Patterns
						p.api-description The following characters are supported in the mask string.
						table.api-table
							thead
								tr
									th Pattern
									th Description
							tbody
								tr
									td 9
									td Numeric digit (0-9)
								tr
									td A
									td Auto-uppercased letter (a-z -> A-Z)
								tr
									td a
									td Auto-lowercased letter (A-Z -> a-z)
								tr
									td L
									td Any letter, keeping original case
								tr
									td *
									td Alphanumeric character (0-9, a-z, A-Z)
								tr
									td YYYY / MM / DD / HH / mm / ss
									td Multi-character groupings for generic Date / Time layouts
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const _phone = ref('')
const _date = ref('')
const _usDate = ref('')
const _time = ref('')
const _creditCard = ref('')
const _ssn = ref('')
const _upper = ref('')
const _lower = ref('')
const _license = ref('')
const _postal = ref('')
const _mixed = ref('')

const validState = ref<'success' | 'warning' | 'error' | null>(null)
const validText = ref('Invalid phone number format')
const validVal = ref('')

const validationStatesProvider = new CFlatClientDataProvider()
validationStatesProvider.setData([
	{ label: 'None', value: null },
	{ label: 'Success', value: 'success' },
	{ label: 'Warning', value: 'warning' },
	{ label: 'Error', value: 'error' }
])
</script>

<style lang="scss" scoped>
.description {
	color: var(--font-color-secondary);
	font-size: 14px;
	margin-bottom: 8px;
}
.values {
	margin-top: 8px;
	display: flex;
	gap: 8px;
	font-size: 14px;
	
	.label {
		color: var(--font-color-primary);
		font-weight: 600;
	}
	
	.value {
		color: var(--primary-500);
		font-family: monospace;
	}
}
</style>
