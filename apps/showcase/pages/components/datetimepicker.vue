<template lang="pug">
h1 DateTimePicker
p.api-description Use the KDateTimePicker component to allow users to select a specific date and time from a calendar dropdown.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="row" :noGap="false" align="start")
					KPanel
						template(#header) Default (MM-DD-YYYY HH:mm)
						KDateTimePicker(label="Example Label" :definedDays="_definedDays")

					KPanel
						template(#header) 15 min intervals
						KDateTimePicker(:definedDays="_definedDays" :timeStep="15")

					KPanel
						template(#header) 12-hour format
						KDateTimePicker(:definedDays="_definedDays" format="MM-DD-YYYY hh:mm A" timeFormat="hh:mm A")

					KPanel
						template(#header) v-model & showClear
						p.description Reactive binding and clearing support
						KGrid(direction="column" gap="0.5rem")
							KDateTimePicker(v-model="_dateTimeValue" :definedDays="_definedDays" showClear)
							p Selected: {{ _dateTimeValue || 'None' }}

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
							KDateTimePicker(v-model="validDate" :validation="validState" :validationText="validText" placeholder="Validation feedback on datetime picker")
			template(#code)
				CodeBlock
					pre.
						// Default usage
						KDateTimePicker(v-model="val" showClear)

						// 15 minute intervals
						KDateTimePicker(v-model="val" :timeStep="15")

						// 12-hour format
						KDateTimePicker(v-model="val" format="MM-DD-YYYY hh:mm A" timeFormat="hh:mm A")
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KDateTimePicker component using these attributes.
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
									td format
									td string
									td 'MM-DD-YYYY HH:mm'
									td The full datetime format string to display
								tr
									td timeFormat
									td string
									td 'HH:mm'
									td The format string for the time portion
								tr
									td v-model
									td Date | string
									td undefined
									td Selected date and time binding
								tr
									td v-model:isOpen
									td boolean
									td false
									td Control the dropdown visibility
								tr
									td showClear
									td boolean
									td false
									td Show an icon to clear the selected date and time
								tr
									td timeStep
									td number
									td 30
									td The minute interval step in the time selection list
								tr
									td markedDays
									td 
										NuxtLink(to="/components/interfaces/IMarkedDay") IMarkedDay[]
									td []
									td Array of marked days to indicate specific events
								tr
									td definedDays
									td 
										NuxtLink(to="/components/interfaces/IDefinedDay") IDefinedDay[]
									td []
									td Array of defined days with custom styles or behaviors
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
								tr
									td day
									td Date | string
									td undefined
									td Explicit prop alias for selected date and time (v-model:day).
								tr
									td placeholder
									td string
									td ''
									td Ghost text displayed when no datetime is selected.
								tr
									td teleportTo
									td string
									td undefined
									td Custom CSS selector or element target for dropdown teleportation.
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KDateTimePicker component.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td update:modelValue
									td Date | string
									td Emitted when selected date and time changes.
								tr
									td update:day
									td Date | string
									td Emitted when selected date and time changes (v-model:day).
								tr
									td update:isOpen
									td boolean
									td Emitted when dropdown opens or closes.
								tr
									td change
									td Date | string
									td Emitted on date/time selection.
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import type {
	IDefinedDay,
	IRecurringDate,
} from '@katlux/toolkit/types'

const _dateTimeValue = ref('2025-04-11 14:30')

const validState = ref<'success' | 'warning' | 'error' | null>(null)
const validText = ref('Appointment time not available')
const validDate = ref('')

const validationStatesProvider = new CFlatClientDataProvider()
validationStatesProvider.setData([
	{ label: 'None', value: null },
	{ label: 'Success', value: 'success' },
	{ label: 'Warning', value: 'warning' },
	{ label: 'Error', value: 'error' }
])

const recurringDateWeekend: IRecurringDate = {
	startDate: '2025-01-01',
	endDate: '2025-12-31',
	recurringRules: [
		{
			unit: 'month',
			daysOfWeek: ['Sat', 'Sun'], // weekend
			unitOccuranceStartIndex: 0, // from first
		},
	],
}

const _definedDays: IDefinedDay[] = [
	{
		date: recurringDateWeekend,
		dayStyle: { isOffday: true, isUnderlined: true, isDisabled: true },
	},
]
</script>

<style lang="scss" scoped>
</style>
