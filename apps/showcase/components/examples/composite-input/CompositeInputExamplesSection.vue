<template lang="pug">
//- Multi-Language Support
ShowcaseViewer(title="Multi-Language Support (State Persistence)")
	template(#showcase)
		KGrid(direction="column")
			p.mb-2.text-sm.text-neutral-600 
				| Independent values for each selection. Switch between EN/TR/DE to see persistence.
			KCompositeInput(label="Example Label" 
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
				pre.json-preview.overflow-x-auto {{ multiLangData }}
	template(#code)
		CodeBlock
			pre(v-pre).
				const languages = [
					{ label: 'EN', code: 'en' },
					{ label: 'TR', code: 'tr' },
					{ label: 'DE', code: 'de' },
					{ label: 'FR', code: 'fr' }
				]
				const languagesProvider = new CFlatClientDataProvider()
				languagesProvider.setData(languages)

				KCompositeInput(label="Example Label" 
					v-model:selectionValue="lang"
					v-model:modelValue="data"
					:dataProvider="languagesProvider"
					labelField="label"
					valueField="code"
				)

//- Contact Types (Per-Selection Input Config)
ShowcaseViewer(title="Contact Types (Per-Selection Config)")
	template(#showcase)
		KGrid(direction="column")
			p.mb-2.text-sm.text-neutral-600 
				| Each contact type uses a different input component: Email uses a textbox, Phone uses a mask, Credit Card uses a mask with a different pattern.
			KCompositeInput(
				v-model:selectionValue="contactSelection"
				v-model:inputValue="contactInput"
				v-model:modelValue="contactData"
				:dataProvider="contactTypesProvider"
				labelField="label"
				valueField="code"
				placeholder="Type"
				:validation="contactValidation"
				:validationText="contactValidationText"
				showClear
			)
			.mt-4.p-3.bg-neutral-100.rounded.border
				h4.text-xs.font-bold.mb-1 modelValue collection:
				pre.json-preview.overflow-x-auto {{ contactData }}
	template(#code)
		CodeBlock
			pre(v-pre).
				// Each selection item carries its own inputConfig
				const contactTypes = [
					{ label: 'Email', code: 'email', inputConfig: { type: 'textbox', inputType: 'email', placeholder: 'user@example.com' } },
					{ label: 'Phone', code: 'phone', inputConfig: { type: 'maskedtextbox', mask: '+99 (999) 999-9999', placeholder: '+1 (555) 000-0000' } },
					{ label: 'Credit Card', code: 'cc', inputConfig: { type: 'maskedtextbox', mask: '9999 9999 9999 9999', placeholder: '0000 0000 0000 0000' } }
				]
				const contactTypesProvider = new CFlatClientDataProvider()
				contactTypesProvider.setData(contactTypes)

				const contactValidation = computed(() => {
					if (contactType.value === 'email' && contactValue.value) {
						const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
						return emailRegex.test(contactValue.value) ? 'success' : 'error'
					}
					if (contactType.value === 'phone' && !contactValue.value) {
						return 'warning'
					}
					return null
				})

				const contactValidationText = computed(() => {
					if (contactValidation.value === 'error') return 'Invalid email format'
					if (contactValidation.value === 'warning') return 'Phone number recommended'
					return ''
				})

				KCompositeInput(
					v-model:selectionValue="contactType"
					v-model:inputValue="contactValue"
					v-model:modelValue="contactData"
					:dataProvider="contactTypesProvider"
					labelField="label"
					valueField="code"
					placeholder="Type"
					:validation="contactValidation"
					:validationText="contactValidationText"
				)

//- Cascading Combobox (Country → City)
ShowcaseViewer(title="Cascading Selection (Country → City)")
	template(#showcase)
		KGrid(direction="column")
			p.mb-2.text-sm.text-neutral-600 
				| Select a country to populate the city combobox. Each country defines its own inputDataProvider.
			KCompositeInput(
				v-model:selectionValue="countrySelection"
				v-model:inputValue="cityInput"
				v-model:modelValue="cascadeData"
				:dataProvider="countriesProvider"
				labelField="label"
				valueField="code"
				placeholder="Country"
			)
			.mt-4.p-3.bg-neutral-100.rounded.border
				h4.text-xs.font-bold.mb-1 modelValue collection:
				pre.json-preview.overflow-x-auto {{ cascadeData }}
	template(#code)
		CodeBlock
			pre(v-pre).
				// Each country defines its own city list via inputDataProvider
				const countries = [
					{ label: 'Turkey', code: 'tr', inputConfig: { type: 'combobox', inputDataProvider: turkishCitiesDP, inputLabelField: 'name', inputSearchbox: true } },
					{ label: 'Germany', code: 'de', inputConfig: { type: 'combobox', inputDataProvider: germanCitiesDP, inputLabelField: 'name', inputSearchbox: true } }
				]
				const countriesProvider = new CFlatClientDataProvider()
				countriesProvider.setData(countries)

				KCompositeInput(
					v-model:selectionValue="countrySelection"
					v-model:inputValue="cityInput"
					v-model:modelValue="cascadeData"
					:dataProvider="countriesProvider"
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
			.mt-4.p-3.bg-neutral-100.rounded.border
				h4.text-xs.font-bold.mb-1 modelValue collection:
				pre.json-preview.overflow-x-auto {{ fruitData }}
	template(#code)
		CodeBlock
			pre(v-pre).
				const fruitsProvider = new CFlatClientDataProvider()
				fruitsProvider.setData(fruitsArray)

				KCompositeInput(
					:dataProvider="fruitsProvider"
					labelField="name"
					valueField="id"
					searchbox
				)

//- Right Selection Layout
ShowcaseViewer(title="Right Selection Layout")
	template(#showcase)
		KGrid(direction="column" gap="1rem")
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
			.mt-4.p-3.bg-neutral-100.rounded.border
				h4.text-xs.font-bold.mb-1 modelValue collection:
				pre.json-preview.overflow-x-auto {{ rightData }}
	template(#code)
		CodeBlock
			pre(v-pre).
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

//- DatePicker Variant
ShowcaseViewer(title="DatePicker Variant (US vs GB Formats)")
	template(#showcase)
		KGrid(direction="column" gap="1rem")
			KCompositeInput(
				v-model:selectionValue="dateSelection"
				v-model:inputValue="dateInput"
				v-model:modelValue="dateData"
				:dataProvider="regionsProvider"
				type="datepicker"
				labelField="label"
				valueField="code"
				showClear
				singleValue
			)
			.mt-4.p-3.bg-neutral-100.rounded.border
				h4.text-xs.font-bold.mb-1 modelValue collection:
				pre.json-preview.overflow-x-auto {{ dateData }}
	template(#code)
		CodeBlock
			pre(v-pre).
				const regions = [
					{ label: 'US', code: 'us', inputConfig: { inputFormat: 'MM/DD/YYYY' } },
					{ label: 'GB', code: 'gb', inputConfig: { inputFormat: 'DD/MM/YYYY' } }
				]
				const regionsProvider = new CFlatClientDataProvider()
				regionsProvider.setData(regions)

				KCompositeInput(
					v-model:selectionValue="dateSelection"
					v-model:inputValue="dateInput"
					v-model:modelValue="dateData"
					:dataProvider="regionsProvider"
					type="datepicker"
					labelField="label"
					valueField="code"
					showClear
					singleValue
				)

//- Textarea Variant
ShowcaseViewer(title="Textarea Variant")
	template(#showcase)
		KGrid(direction="column" gap="1rem")
			KCompositeInput(
				v-model:selectionValue="areaSelection"
				v-model:inputValue="areaInput"
				v-model:modelValue="areaData"
				:dataProvider="languagesProvider"
				type="textarea"
				labelField="label"
				valueField="code"
			)
			.mt-4.p-3.bg-neutral-100.rounded.border
				h4.text-xs.font-bold.mb-1 modelValue collection:
				pre.json-preview.overflow-x-auto {{ areaData }}
	template(#code)
		CodeBlock
			pre(v-pre).
				KCompositeInput(
					v-model:selectionValue="areaSelection"
					v-model:inputValue="areaInput"
					v-model:modelValue="areaData"
					:dataProvider="languagesProvider"
					type="textarea"
					labelField="label"
					valueField="code"
				)

//- Validation
ShowcaseViewer(title="Validation Support")
	template(#showcase)
		KGrid(direction="column")
			.showcase-validation-controls
				.control-field.state-selector
					label State
					KCombobox(:modelValue="validState" @update:modelValue="onValidStateChange" :dataProvider="validationStatesProvider" labelField="label" valueField="value" placeholder="Select state" closeOnSelect)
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
			.mt-4.p-3.bg-neutral-100.rounded.border
				h4.text-xs.font-bold.mb-1 modelValue collection:
				pre.json-preview.overflow-x-auto {{ validData }}
	template(#code)
		CodeBlock
			pre(v-pre).
				KCompositeInput(
					:validation="state"
					:validationText="message"
					:dataProvider="languagesProvider"
				)
</template>

<script lang="ts" setup>
import { ref, computed } from 'vue'
import type { ICompositeItem } from '@katlux/toolkit/types'
import {
	COMPOSITE_LANGUAGES,
	COMPOSITE_REGIONS,
	COMPOSITE_CONTACT_TYPES,
	createCompositeShowcaseProviders
} from '~/data/compositeInputExamples'

type TValidationState = 'success' | 'warning' | 'error' | null

const {
	languagesProvider,
	regionsProvider,
	fruitsProvider,
	contactTypesProvider,
	countriesProvider,
	validationStatesProvider,
	countries
} = createCompositeShowcaseProviders()

const multiLangSelection = ref(COMPOSITE_LANGUAGES[0].code)
const multiLangInput = ref('Hello World')
const multiLangData = ref([{ selection: COMPOSITE_LANGUAGES[0].code, value: 'Hello World' }])

const contactSelection = ref(COMPOSITE_CONTACT_TYPES[0].code)
const contactInput = ref('')
const contactData = ref<ICompositeItem[]>([])

const contactValidation = computed(() => {
	if (contactSelection.value === 'email' && contactInput.value) {
		const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
		return emailRegex.test(contactInput.value) ? 'success' : 'error'
	}
	if (contactSelection.value === 'phone' && !contactInput.value) {
		return 'warning'
	}
	return null
})

const contactValidationText = computed(() => {
	if (contactValidation.value === 'error') return 'Invalid email address format'
	if (contactValidation.value === 'warning') return 'Phone number is recommended'
	return ''
})

const countrySelection = ref(countries[0].code)
const cityInput = ref(null)
const cascadeData = ref<ICompositeItem[]>([])

const fruitSelection = ref(null)
const fruitInput = ref('')
const fruitData = ref<ICompositeItem[]>([])

const rightSelection = ref(COMPOSITE_LANGUAGES[1].code)
const rightInput = ref('')
const rightData = ref<ICompositeItem[]>([])

const areaSelection = ref(COMPOSITE_LANGUAGES[0].code)
const areaInput = ref('')
const areaData = ref<ICompositeItem[]>([])

const dateSelection = ref(COMPOSITE_REGIONS[0].code)
const dateInput = ref(null)
const dateData = ref<ICompositeItem[]>([])

const validState = ref<TValidationState>(null)
const onValidStateChange = (val: unknown) => {
	validState.value = (val === 'success' || val === 'warning' || val === 'error') ? val : null
}
const validText = ref('Input is too short')
const validSelection = ref(COMPOSITE_LANGUAGES[0].code)
const validInput = ref('')
const validData = ref<ICompositeItem[]>([])
</script>

<style lang="scss" scoped>
.json-preview {
	font-size: 10px;
}
</style>
