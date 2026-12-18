<template lang="pug">
h1 DatePicker
p.api-description Use the KDatePicker component to allow users to navigate through a calendar and select a specific date.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Basic DatePicker")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					KGrid(align="center" gap="1rem")
						KDatePicker(label="Example Label" v-model="_date" v-model:isOpen="_isCalendarOpen" showClear :definedDays="_definedDays" format="MM-DD-YYYY")
						KButton(@click="_isCalendarOpen = true") Open via Prop
					p Selected Date: {{ _date }}
					p Calendar Open: {{ _isCalendarOpen }}

		ShowcaseViewer(title="Range Selection Mode")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					p Use the #[code range] prop to enable start and end date range selection with quick-select presets ("Today", "Yesterday", "Last 7 Days", "Last 30 Days", "This Month") and visual track highlighting.
					KGrid(align="center" gap="1rem")
						KDatePicker(
							label="Date Range"
							v-model="rangeDate"
							range
							showClear
							format="YYYY-MM-DD"
							placeholder="Select date range"
						)
					p Selected Range: {{ rangeDate }}
			template(#code)
				CodeBlock
					pre.
						KDatePicker(
							v-model="rangeDate"
							range
							showClear
							format="YYYY-MM-DD"
						)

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
					KDatePicker(v-model="validDate" :validation="validState" :validationText="validText" placeholder="Validation feedback on date picker")
		
		ShowcaseViewer(title="Alignment")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					p Use the #[code align] prop to control the calendar dropdown alignment. This is particularly useful when the picker is placed near the edge of the screen.
					KGrid(direction="row" justify="space-between")
						KGrid(direction="column" gap="0.5rem")
							span Left Aligned (Default)
							KDatePicker(v-model="alignLeftDate" align="left")
						KGrid(direction="column" gap="0.5rem")
							span Right Aligned
							KDatePicker(v-model="alignRightDate" align="right")
			template(#code)
				CodeBlock
					pre.
						KDatePicker(v-model="date" v-model:isOpen="isOpen" :definedDays="definedDays" format="MM-DD-YYYY")

		ShowcaseViewer(title="Date-Only Value Mode (Timezone-Safe YYYY-MM-DD)")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					p Set #[code valueMode="date-only"] to bind canonical #[code YYYY-MM-DD] strings instead of local-midnight #[code Date] objects, preventing day shifts across timezones and SSR/CSR hydration while preserving your chosen display #[code format].
					KGrid(align="center" gap="1rem")
						KDatePicker(
							label="Date-Only String"
							v-model="dateOnlyValue"
							valueMode="date-only"
							format="MM-DD-YYYY"
							showClear
						)
					p Bound Model Value: {{ dateOnlyValue }}
			template(#code)
				CodeBlock
					pre.
						KDatePicker(
							label="Date-Only String"
							v-model="dateOnlyValue"
							valueMode="date-only"
							format="MM-DD-YYYY"
							showClear
						)

		ShowcaseViewer(title="Min & Max Date Bounds")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					p Use #[code min] and #[code max] to restrict selectable, typed, and quick-preset dates to an inclusive calendar range.
					KGrid(align="center" gap="1rem")
						KDatePicker(
							label="Bounded Date"
							v-model="boundedDate"
							min="2026-06-05"
							max="2026-06-25"
							format="YYYY-MM-DD"
							showClear
						)
					p Bounded Date: {{ boundedDate }}
			template(#code)
				CodeBlock
					pre.
						KDatePicker(
							label="Bounded Date"
							v-model="boundedDate"
							min="2026-06-05"
							max="2026-06-25"
							format="YYYY-MM-DD"
							showClear
						)
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KDatePicker component using these attributes.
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
									td 'MM-DD-YYYY'
									td The date format string used for display and masking
								tr
									td v-model
									td Date | string
									td undefined
									td Primary date binding (recommended)
								tr
									td v-model:day
									td Date | string
									td undefined
									td Alternative date binding
								tr
									td v-model:isOpen
									td boolean
									td false
									td Control the calendar visibility
								tr
									td showClear
									td boolean
									td false
									td Show an icon to clear the selected date
								tr
									td markedDays
									td 
										NuxtLink(to="/components/interfaces/IMarkedDay") IMarkedDay[]
									td []
									td Array of marked days with event dots/badges
								tr
									td definedDays
									td 
										NuxtLink(to="/components/interfaces/IDefinedDay") IDefinedDay[]
									td []
									td Array of defined days with custom styles or behaviors
								tr
									td min
									td Date | string | null
									td null
									td Minimum selectable date (inclusive); earlier dates are disabled and rejected
								tr
									td max
									td Date | string | null
									td null
									td Maximum selectable date (inclusive); later dates are disabled and rejected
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
									td align
									td 'left' | 'right'
									td 'left'
									td Alignment of the calendar dropdown relative to the input field.
								tr
									td range
									td boolean
									td false
									td Enable date range selection mode emitting [startDate, endDate].
								tr
									td valueMode
									td 'date' | 'date-only'
									td 'date'
									td Model value representation: local Date objects ('date') or timezone-safe YYYY-MM-DD strings ('date-only').
								tr
									td placeholder
									td string
									td ''
									td Ghost text displayed when no date is selected.
								tr
									td teleportTo
									td string
									td undefined
									td Custom CSS selector or element target for dropdown teleportation.
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KDatePicker component.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td update:modelValue
									td Date | string | [Date, Date]
									td Emitted when selected date or date range changes.
								tr
									td update:day
									td Date | string | [Date, Date]
									td Emitted when selected date or date range changes (v-model:day).
								tr
									td update:isOpen
									td boolean
									td Emitted when dropdown opens or closes.
</template>

<script lang="ts" setup>
	import { ref, watch } from 'vue'
	import { CFlatClientDataProvider } from '@katlux/providers'
	import type {
		IDefinedDay,
		IRecurringDate,
	} from '@katlux/toolkit/types'

	const _date = ref<Date | string>('2025-04-11')
	const _isCalendarOpen = ref(false)
	const rangeDate = ref<[Date, Date] | null>(null)

	const validState = ref<'success' | 'warning' | 'error' | null>(null)
	const validText = ref('Date must be in the future')
	const validDate = ref('')

	const alignLeftDate = ref('')
	const alignRightDate = ref('')
	const dateOnlyValue = ref('2025-04-11')
	const boundedDate = ref('2026-06-15')

	const validationStatesProvider = new CFlatClientDataProvider()
	validationStatesProvider.setData([
		{ label: 'None', value: null },
		{ label: 'Success', value: 'success' },
		{ label: 'Warning', value: 'warning' },
		{ label: 'Error', value: 'error' }
	])

	// Watch the date change
	watch(_date, (newDate) => {
		console.log('Date changed to:', newDate)
	})

	// Watch calendar visibility
	watch(_isCalendarOpen, (isOpen) => {
		console.log('Calendar visibility:', isOpen)
	})

	const recurringDateWeekend: IRecurringDate = {
		startDate: '2025-01-01',
		endDate: '2025-12-31',
		recurringRules: [
			{
				unit: 'month',
				daysOfWeek: ['Sat', 'Sun'],
				unitOccuranceStartIndex: 0,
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

<style lang="sass"></style>
