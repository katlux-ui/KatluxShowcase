<template lang="pug">
h1 Radiobox
p.api-description Use the KRadiobox component to allow users to select a single option from a predefined set of mutually exclusive options.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Mutually Exclusive Options")
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Basic Radiobox Group
						KGrid(direction="column")
							KRadiobox(v-model="radioModel" value="radio1") Option 1
							KRadiobox(v-model="radioModel" value="radio2") Option 2
							KRadiobox(v-model="radioModel" value="radio3") Option 3
						p.mt-2 Selected: {{ radioModel || 'None' }}
					KPanel
						template(#header) Disabled State
						KGrid(direction="column")
							KRadiobox(v-model="radioModel2" value="radio4") Active Option
							KRadiobox(v-model="radioModel2" value="radio5" disabled) Disabled Option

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
						KRadiobox(v-model="selected" value="opt1") Option 1
						KRadiobox(v-model="selected" value="opt2") Option 2
						KRadiobox(v-model="selected" value="opt3" disabled) Option 3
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
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const radioModel = ref('radio1')
const radioModel2 = ref('radio4')

const validState = ref<any>(null)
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
</style>
