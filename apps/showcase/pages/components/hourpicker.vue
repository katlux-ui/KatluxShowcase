<template lang="pug">
h1 HourPicker
p.api-description Use the KHourPicker component to allow the user to select a time from a dropdown list.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Default Hour Picker
						p.description 30 minute steps, HH:mm format, full day range
						KHourPicker(label="Example Label" v-model="_time1" placeholder="Select time...")
						.selected-value
							strong Selected: 
							span {{ _time1 || 'None' }}

					KPanel
						template(#header) 15 Minute Steps
						p.description Steps of 15 minutes
						KHourPicker(v-model="_time2" :step="15" placeholder="Select time (15m step)")
						.selected-value
							strong Selected: 
							span {{ _time2 || 'None' }}

					KPanel
						template(#header) 12-Hour Format (AM/PM)
						p.description Using 'hh:mm A' format
						KHourPicker(v-model="_time3" format="hh:mm A" placeholder="Select time (12h format)")
						.selected-value
							strong Selected: 
							span {{ _time3 || 'None' }}

					KPanel
						template(#header) Business Hours Only
						p.description 09:00 to 18:00
						KHourPicker(v-model="_time4" startHour="09:00" endHour="18:00" :step="60" placeholder="Select business hour")
						.selected-value
							strong Selected: 
							span {{ _time4 || 'None' }}

					KPanel
						template(#header) Clearable & External Control
						p.description showClear enabled, controlled via isOpen prop
						KGrid(align="center" gap="1rem")
							KHourPicker(v-model="_time6" v-model:isOpen="_isOpen1" showClear placeholder="Clear me or open me")
							KButton(@click="_isOpen1 = !_isOpen1") Toggle Dropdown
						.selected-value
							strong Selected: 
							span {{ _time6 || 'None' }}
							br
							strong Is Open: 
							span {{ _isOpen1 }}

					KPanel
						template(#header) Disabled State
						KHourPicker(v-model="_time5" disabled placeholder="Disabled picker")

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
							KHourPicker(v-model="validTime" :validation="validState" :validationText="validText" placeholder="Validation feedback on hour picker")
			template(#code)
				CodeBlock
					pre.
						// Default
						KHourPicker(v-model="time" placeholder="Select time")

						// With clear and manual open
						KHourPicker(v-model="time" v-model:isOpen="isOpen" showClear)
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KHourPicker component using these attributes.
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
									td step
									td number
									td 30
									td The minute interval between selectable times
								tr
									td format
									td string
									td 'HH:mm'
									td The time format string
								tr
									td startHour
									td string
									td '00:00'
									td The starting time in HH:mm format
								tr
									td endHour
									td string
									td undefined
									td The ending time in HH:mm format
								tr
									td v-model
									td string
									td ''
									td Binding value for the selected time (HH:mm format)
								tr
									td v-model:isOpen
									td boolean
									td false
									td Control whether the dropdown is open
								tr
									td showClear
									td boolean
									td false
									td Show an icon to clear the selected time
								tr
									td placeholder
									td string
									td ''
									td Placeholder text when no value is selected
								tr
									td disabled
									td boolean
									td false
									td Disables the picker
								tr
									td validation
									td 'success' | 'warning' | 'error' | null
									td null
									td Semantic validation state.
								tr
									td validationText
									td string
									td ''
									td message to display below the picker.
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KHourPicker component.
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
									td Fired when the selected time changes (HH:mm format)
								tr
									td update:isOpen
									td boolean
									td Fired when the picker dropdown opens or closes
								tr
									td change
									td string
									td Fired when the selected time is confirmed or cleared
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const _time1 = ref('')
const _time2 = ref('')
const _time3 = ref('')
const _time4 = ref('')
const _time5 = ref('12:00')
const _time6 = ref('')
const _isOpen1 = ref(false)

const validState = ref<'success' | 'warning' | 'error' | null>(null)
const validText = ref('Selected time is outside working hours')
const validTime = ref('')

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
.selected-value {
	margin-top: 12px;
	padding: 8px;
	background-color: var(--neutral-200);
	color: var(--font-color-primary);
	border-radius: var(--border-radius-sm, 4px);
}
</style>
