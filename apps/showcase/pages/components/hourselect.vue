<template lang="pug">
h1 HourSelect
p.api-description Use the KHourSelect component to display an inline list of selectable times.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Default (30 min steps)
						KHourSelect(label="Example Label" v-model="_time1")
						.selected-value
							strong Selected: 
							span {{ _time1 || 'None' }}

					KPanel
						template(#header) 15 min steps
						KHourSelect(v-model="_time2" :step="15")
						.selected-value
							strong Selected: 
							span {{ _time2 || 'None' }}

					KPanel
						template(#header) 12-hour format
						KHourSelect(v-model="_time3" format="hh:mm A")
						.selected-value
							strong Selected: 
							span {{ _time3 || 'None' }}

					KPanel
						template(#header) Custom range (09:00 to 17:00, 60 min steps)
						KHourSelect(v-model="_time4" startHour="09:00" endHour="17:00" :step="60")
						.selected-value
							strong Selected: 
							span {{ _time4 || 'None' }}
			template(#code)
				CodeBlock
					pre.
						KHourSelect(v-model="time" :step="15" format="hh:mm A" startHour="09:00" endHour="17:00")
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KHourSelect component using these attributes.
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
									td modelValue (v-model)
									td string
									td ''
									td Binding value for the selected time
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const _time1 = ref('')
const _time2 = ref('')
const _time3 = ref('')
const _time4 = ref('')
</script>

<style lang="scss" scoped>
.selected-value {
	margin-top: 12px;
	padding: 8px;
	background-color: var(--bg-light, #f8f9fa);
	border-radius: 4px;
}
</style>
