<template lang="pug">
h1 Composite Input
p.api-description The KCompositeInput component combines a selection combobox with various input types, ideal for multi-language fields or unit-based inputs.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		KGrid(direction="column" gap="2rem")
			
			//- Multi-Language Support
			ShowcaseViewer(title="Multi-Language Support (State Persistence)")
				template(#showcase)
					KGrid(direction="column")
						p.mb-2.text-sm.text-neutral-600 
							| Independent values for each selection. Switch between EN/TR/DE to see persistence.
						KCompositeInput(
							v-model:selectionValue="multiLangSelection"
							v-model:inputValue="multiLangInput"
							v-model:modelValue="multiLangData"
							:dataProvider="languagesProvider"
							labelField="label"
							valueField="code"
							inputPlaceholder="Enter name in selected language..."
							showClear
						)
						.mt-4.p-3.bg-neutral-100.rounded.border
							h4.text-xs.font-bold.mb-1 modelValue collection:
							pre(style="font-size: 10px;").overflow-x-auto {{ multiLangData }}
				template(#code)
					CodeBlock
						pre(v-pre).
							KCompositeInput(
								v-model:selectionValue="lang"
								v-model:modelValue="data"
								:items="languages"
								labelField="label"
								valueField="code"
							)

			//- Searchable (Fruits)
			ShowcaseViewer(title="Searchable List & Large Datasets")
				template(#showcase)
					KGrid(direction="column")
						p.mb-2.text-sm.text-neutral-600 Search box enabled for the selection side, providing easy filtering for large datasets.
						KCompositeInput(
							v-model:selectionValue="fruitSelection"
							v-model:inputValue="fruitInput"
							v-model:modelValue="fruitData"
							:dataProvider="fruitsProvider"
							labelField="name"
							valueField="id"
							placeholder="Fruit"
							searchbox
							showClear
						)
				template(#code)
					CodeBlock
						pre(v-pre).
							KCompositeInput(
								:items="largeList"
								labelField="name"
								valueField="id"
								searchbox
							)

			//- Layout & Variants
			ShowcaseViewer(title="Layouts & Input Variants")
				template(#showcase)
					KGrid(direction="column" gap="1rem")
						div
							label.text-xs.font-bold Right Selection Layout
							KCompositeInput(
								v-model:selectionValue="rightSelection"
								v-model:inputValue="rightInput"
								v-model:modelValue="rightData"
								:dataProvider="languagesProvider"
								selectionSide="right"
								labelField="label"
								valueField="code"
								placeholder="Lang"
							)
						div
							label.text-xs.font-bold DatePicker Variant
							KCompositeInput(
								v-model:selectionValue="dateSelection"
								v-model:inputValue="dateInput"
								v-model:modelValue="dateData"
								:dataProvider="languagesProvider"
								type="datepicker"
								labelField="label"
								valueField="code"
								showClear
							)
						div
							label.text-xs.font-bold Textarea Variant
							KCompositeInput(
								v-model:selectionValue="areaSelection"
								v-model:inputValue="areaInput"
								v-model:modelValue="areaData"
								:dataProvider="languagesProvider"
								type="textarea"
								labelField="label"
								valueField="code"
							)
				template(#code)
					CodeBlock
						pre(v-pre).
							// Textarea variant with state persistence
							KCompositeInput(
								v-model:selectionValue="selection"
								v-model:inputValue="val"
								v-model:modelValue="results"
								:items="languages"
								type="textarea"
							)

							// Right-side selection
							KCompositeInput(
								selectionSide="right"
								:items="languages"
							)

			//- Validation
			ShowcaseViewer(title="Validation Support")
				template(#showcase)
					KGrid(direction="column")
						.showcase-validation-controls
							.control-field.state-selector
								label State
								KCombobox(v-model="validState" :dataProvider="validationStatesProvider" labelField="label" valueField="value" placeholder="Select state" closeOnSelect)
							.control-field.message-input
								label message
								KTextbox(v-model="validText" placeholder="Enter validation message")
						KCompositeInput(
							v-model:selectionValue="validSelection"
							v-model:inputValue="validInput"
							v-model:modelValue="validData"
							:dataProvider="languagesProvider"
							labelField="label"
							valueField="code"
							:validation="validState"
							:validationText="validText"
							showClear
						)
				template(#code)
					CodeBlock
						pre(v-pre).
							KCompositeInput(
								:validation="state"
								:validationText="message"
								:items="languages"
							)

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Attributes for configuring KCompositeInput behavior.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td selectionValue
							td any
							td null
							td The currently active selection item (object or primitive)
						tr
							td inputValue
							td any
							td ''
							td Current value of the active selection's input
						tr
							td modelValue (v-model)
							td ICompositeItem[]
							td []
							td The full collection of all entered values per selection
						tr
							td items
							td any[] | ADataProvider
							td -
							td Data source for the selection combobox
						tr
							td type
							td string
							td 'textbox'
							td Input type: 'textbox', 'textarea', 'maskedtextbox', 'combobox', 'datepicker', 'datetimepicker', 'hourpicker'
						tr
							td selectionSide
							td string
							td 'left'
							td Side where the selection combobox is rendered: 'left' or 'right'
						tr
							td inputType
							td string
							td 'text'
							td HTML input type for 'textbox' variant (password, number, etc.)
						tr
							td mask
							td string
							td ''
							td Mask pattern for 'maskedtextbox' variant
						tr
							td labelField
							td string
							td 'label'
							td Field name to display in the selection combobox
						tr
							td valueField
							td string
							td 'value'
							td Field name to use as internal value/key for selection
						tr
							td placeholder
							td string
							td 'Select...'
							td Placeholder for the selection combobox
						tr
							td inputPlaceholder
							td string
							td ''
							td Placeholder for the main input
						tr
							td searchbox
							td boolean
							td false
							td Enable live filtering for selection side
						tr
							td showClear
							td boolean
							td false
							td Show clear button for the main input
						tr
							td teleportTo
							td string
							td -
							td Target element for dropdown teleportation
						tr
							td validation
							td 'success' | 'warning' | 'error' | null
							td null
							td Semantic validation state.
						tr
							td validationText
							td string
							td ''
							td message to display below the component.
				h4.mt-6.mb-2 Events
				table.api-table
					thead
						tr
							th Name
							th Payload
							th Description
					tbody
						tr
							td update:selectionValue
							td any
							td Fired when a different selection item is picked
						tr
							td update:inputValue
							td any
							td Fired when the active input value changes
						tr
							td update:modelValue
							td ICompositeItem[]
							td Fired when any value in the collection is updated (for v-model binding)
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const languages = [
	{ label: 'EN', code: 'en' },
	{ label: 'TR', code: 'tr' },
	{ label: 'DE', code: 'de' },
	{ label: 'FR', code: 'fr' }
]

const fruits = [
	{ name: 'Apple', id: 1 },
	{ name: 'Banana', id: 2 },
	{ name: 'Cherry', id: 3 },
	{ name: 'Date', id: 4 },
	{ name: 'Elderberry', id: 5 },
	{ name: 'Fig', id: 6 },
	{ name: 'Grape', id: 7 },
	{ name: 'Honeydew', id: 8 },
	{ name: 'Kiwi', id: 9 },
	{ name: 'Lemon', id: 10 },
	{ name: 'Mango', id: 11 },
	{ name: 'Nectarine', id: 12 },
	{ name: 'Orange', id: 13 },
	{ name: 'Papaya', id: 14 },
	{ name: 'Quince', id: 15 }
]

const languagesProvider = new CFlatClientDataProvider()
languagesProvider.setData(languages)

const fruitsProvider = new CFlatClientDataProvider()
fruitsProvider.setData(fruits)

// States
const multiLangSelection = ref(languages[0])
const multiLangInput = ref('Hello World')
const multiLangData = ref([{ selection: languages[0], value: 'Hello World' }])

const fruitSelection = ref(null)
const fruitInput = ref('')
const fruitData = ref([])

const rightSelection = ref(languages[1])
const rightInput = ref('')
const rightData = ref([])

const areaSelection = ref(languages[0])
const areaInput = ref('')
const areaData = ref([])

const dateSelection = ref(languages[0])
const dateInput = ref(null)
const dateData = ref([])

const validState = ref<any>(null)
const validText = ref('Input is too short')

const validationStatesProvider = new CFlatClientDataProvider()
validationStatesProvider.setData([
	{ label: 'None', value: null },
	{ label: 'Success', value: 'success' },
	{ label: 'Warning', value: 'warning' },
	{ label: 'Error', value: 'error' }
])
</script>
