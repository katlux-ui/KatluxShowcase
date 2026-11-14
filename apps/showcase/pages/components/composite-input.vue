<template lang="pug">
h1 Composite Input
p.api-description The KCompositeInput component combines a selection combobox with various input types, ideal for multi-language fields, contact information, or cascading selections. Each selection item can define its own input component type and configuration. Needs a #[NuxtLink(to="/providers") DataProvider] instance to supply the selection options.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		KGrid(direction="column" gap="2rem")
			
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

			//- Zero-Trust Encrypted Credentials Selection
			ShowcaseViewer(title="Zero-Trust Encrypted Credentials Selection")
				template(#showcase)
					p.mb-2.text-sm.text-neutral-600
						| Demonstrates choosing payment/vault channels from a client data provider where account numbers and sensitive codes are stored encrypted with AES-GCM in memory. The #[code KCompositeInput] adapts its input component dynamically per selection while remaining completely encryption-agnostic.
					KGrid(direction="column" gap="16px")
						DemoCryptoNotice
						.encryption-status-card
							.status-header
								KIcon(iconname="lock" :width="18" :height="18")
								strong Zero-Trust In-Memory Security Console
							.status-badges
								span.badge.badge-encrypted In-Memory Channels: {{ encryptedVaultChannels.length }} (Encrypted)
								span.badge.badge-decrypted Active Channel: {{ encryptedChannelSelection }}
								span.badge.badge-info Algorithm: AES-GCM (Hardware Accelerated)
							.inspector-grid
								.inspector-box
									.inspector-title
										span Inactive Channel Memory (from #[code allData])
										span.status-tag.tag-encrypted AES-GCM Ciphertext
									pre.inspector-code {{ sampleEncryptedCompositeRow }}
								.inspector-box
									.inspector-title
										span Active Channel Option (Decrypted for #[code KCompositeInput])
										span.status-tag.tag-decrypted Decrypted Plaintext
									pre.inspector-code {{ sampleDecryptedCompositeRow }}
						KCompositeInput(
							label="Secure Account Channel"
							v-model:selectionValue="encryptedChannelSelection"
							v-model:inputValue="encryptedChannelInput"
							v-model:modelValue="encryptedChannelData"
							:dataProvider="encryptedCompositeProvider"
							labelField="label"
							valueField="code"
							placeholder="Channel"
							showClear
						)
						.mt-2.p-3.bg-neutral-100.rounded.border
							h4.text-xs.font-bold.mb-1 modelValue collection:
							pre.json-preview.overflow-x-auto {{ encryptedChannelData }}
				template(#code)
					CodeBlock
						pre(v-pre).
							// 1. Configure data provider with AES-GCM encryption
							const secureProvider = new CFlatClientDataProvider({
							  encryption: {
							    enabled: true,
							    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
							    fields: ['secretIdentifier', 'label']
							  }
							})
							await secureProvider.setData([
							  { label: 'Corporate Vault', code: 'vault', secretIdentifier: 'VAULT-SEC-991', inputConfig: { type: 'textbox' } },
							  { label: 'SWIFT Account', code: 'swift', secretIdentifier: 'SWIFT-SEC-440', inputConfig: { type: 'maskedtextbox', mask: 'AAAA BB CC DDD' } }
							])

							// 2. KCompositeInput is completely encryption-agnostic
							KCompositeInput(
							  v-model:selectionValue="channel"
							  v-model:inputValue="val"
							  v-model:modelValue="payload"
							  :dataProvider="secureProvider"
							  labelField="label"
							  valueField="code"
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
							td label
							td string
							td ''
							td There will be a label.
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
							td 
								NuxtLink(to="/components/interfaces/ICompositeItem") ICompositeItem[]
							td []
							td The full collection of all entered values per selection
						tr
							td dataProvider
							td 
								NuxtLink(to="/providers/classes/ADataProvider") ADataProvider
							td -
							td Data source for the selection combobox
						tr
							td type
							td string
							td 'textbox'
							td Default input type: 'textbox', 'textarea', 'maskedtextbox', 'combobox', 'datepicker', 'datetimepicker', 'hourpicker'. Can be overridden per-selection via inputConfig.
						tr
							td selectionSide
							td string
							td 'left'
							td Side where the selection combobox is rendered: 'left' or 'right'
						tr
							td inputType
							td string
							td 'text'
							td Default HTML input type for 'textbox' variant. Can be overridden per-selection via inputConfig.
						tr
							td mask
							td string
							td ''
							td Default mask pattern for 'maskedtextbox' variant. Can be overridden per-selection via inputConfig.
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
							td Default placeholder for the main input. Can be overridden per-selection via inputConfig.
						tr
							td searchbox
							td boolean
							td false
							td Enable live filtering for selection side
						tr
							td showClear
							td boolean
							td false
							td Default show clear button for the main input. Can be overridden per-selection via inputConfig.
						tr
							td teleportTo
							td string
							td -
							td Target element for dropdown teleportation
						tr
							td inputConfigField
							td string
							td 'inputConfig'
							td Field name on selection items that contains the per-item #[NuxtLink(to="/components/interfaces/ICompositeInputConfig") ICompositeInputConfig] object
						tr
							td validateAll
							td boolean
							td false
							td When false (default), only the active selection's input is validated. When true, all items in the collection are validated.
						tr
							td validation
							td 'success' | 'warning' | 'error' | null
							td null
							td Global semantic validation state. Per-selection inputConfig.validation takes priority.
						tr
							td validationText
							td string
							td ''
							td Global validation message. Per-selection inputConfig.validationText takes priority.

				h4.mt-6.mb-2 
					NuxtLink(to="/components/interfaces/ICompositeInputConfig") ICompositeInputConfig (Per-Selection)
				p.api-description Each item in the selection dataProvider can optionally include an inputConfig field to customize the input component rendered when that item is selected.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td type
							td CompositeInputType
							td Input component type to render for this selection
						tr
							td inputType
							td string
							td HTML input type for textbox ('text', 'email', 'tel', etc.)
						tr
							td mask
							td string
							td Mask pattern for maskedtextbox
						tr
							td placeholder
							td string
							td Input placeholder text
						tr
							td showClear
							td boolean
							td Show clear button
						tr
							td inputDataProvider
							td ADataProvider
							td For combobox type: separate data source for the secondary input
						tr
							td inputLabelField
							td string
							td For combobox type: label field for the secondary combobox
						tr
							td inputValueField
							td string
							td For combobox type: value field for the secondary combobox
						tr
							td inputSearchbox
							td boolean
							td For combobox type: enable searchbox in the secondary combobox
						tr
							td validation
							td string
							td Per-selection validation state ('success', 'warning', 'error')
						tr
							td validationText
							td string
							td Per-selection validation message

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
import { ref, computed, onMounted } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'

const { getClientKey } = useDemoCrypto()

// ---- Languages (existing) ----
const languages = [
	{ label: 'EN', code: 'en' },
	{ label: 'TR', code: 'tr' },
	{ label: 'DE', code: 'de' },
	{ label: 'FR', code: 'fr' }
]

const regions = [
	{ label: 'US', code: 'us', inputConfig: { inputFormat: 'MM/DD/YYYY' } },
	{ label: 'GB', code: 'gb', inputConfig: { inputFormat: 'DD/MM/YYYY' } },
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

const regionsProvider = new CFlatClientDataProvider()
regionsProvider.setData(regions)

const fruitsProvider = new CFlatClientDataProvider()
fruitsProvider.setData(fruits)

// ---- Contact Types (per-selection config) ----
const contactTypes = [
	{ 
		label: 'Email', 
		code: 'email',
		inputConfig: { 
			type: 'textbox', 
			inputType: 'email', 
			placeholder: 'user@example.com',
			showClear: true
		}
	},
	{ 
		label: 'Phone', 
		code: 'phone',
		inputConfig: { 
			type: 'maskedtextbox', 
			mask: '+99 (999) 999-9999', 
			placeholder: '+1 (555) 000-0000'
		}
	},
	{ 
		label: 'Credit Card', 
		code: 'cc',
		inputConfig: { 
			type: 'maskedtextbox', 
			mask: '9999 9999 9999 9999', 
			placeholder: '0000 0000 0000 0000' 
		}
	}
]

const contactTypesProvider = new CFlatClientDataProvider()
contactTypesProvider.setData(contactTypes)

// ---- Cascading: Country → City ----
const turkishCities = [
	{ name: 'Istanbul', id: 'ist' },
	{ name: 'Ankara', id: 'ank' },
	{ name: 'Izmir', id: 'izm' },
	{ name: 'Bursa', id: 'brs' },
	{ name: 'Antalya', id: 'ant' }
]

const germanCities = [
	{ name: 'Berlin', id: 'ber' },
	{ name: 'Munich', id: 'mun' },
	{ name: 'Hamburg', id: 'ham' },
	{ name: 'Frankfurt', id: 'fra' },
	{ name: 'Cologne', id: 'col' }
]

const turkishCitiesDP = new CFlatClientDataProvider()
turkishCitiesDP.setData(turkishCities)

const germanCitiesDP = new CFlatClientDataProvider()
germanCitiesDP.setData(germanCities)

const countries = [
	{ 
		label: 'Turkey', 
		code: 'tr',
		inputConfig: { 
			type: 'combobox', 
			inputDataProvider: turkishCitiesDP, 
			inputLabelField: 'name',
			inputValueField: 'id',
			inputSearchbox: true,
			placeholder: 'Select a city...'
		}
	},
	{ 
		label: 'Germany', 
		code: 'de',
		inputConfig: { 
			type: 'combobox', 
			inputDataProvider: germanCitiesDP, 
			inputLabelField: 'name',
			inputValueField: 'id',
			inputSearchbox: true,
			placeholder: 'Select a city...'
		}
	}
]

const countriesProvider = new CFlatClientDataProvider()
countriesProvider.setData(countries)

// ---- State ----
// Multi-language
const multiLangSelection = ref(languages[0].code)
const multiLangInput = ref('Hello World')
const multiLangData = ref([{ selection: languages[0].code, value: 'Hello World' }])

// Contact types
const contactSelection = ref(contactTypes[0].code)
const contactInput = ref('')
const contactData = ref<any[]>([])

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

// Cascading
const countrySelection = ref(countries[0].code)
const cityInput = ref(null)
const cascadeData = ref<any[]>([])

// Fruits
const fruitSelection = ref(null)
const fruitInput = ref('')
const fruitData = ref<any[]>([])

// Layout variants
const rightSelection = ref(languages[1].code)
const rightInput = ref('')
const rightData = ref<any[]>([])

const areaSelection = ref(languages[0].code)
const areaInput = ref('')
const areaData = ref<any[]>([])

const dateSelection = ref(regions[0].code)
const dateInput = ref(null)
const dateData = ref<any[]>([])

// Validation
const validState = ref<any>(null)
const validText = ref('Input is too short')
const validSelection = ref(languages[0].code)
const validInput = ref('')
const validData = ref<any[]>([])

const validationStatesProvider = new CFlatClientDataProvider()
validationStatesProvider.setData([
	{ label: 'None', value: null },
	{ label: 'Success', value: 'success' },
	{ label: 'Warning', value: 'warning' },
	{ label: 'Error', value: 'error' }
])

// ---- Encrypted Credentials Channels ----
const encryptedVaultChannels = [
	{
		label: 'Corporate Vault (CH-8921)',
		code: 'vault',
		secretIdentifier: 'VAULT-SEC-CH-8921-991',
		inputConfig: { type: 'textbox', placeholder: 'Enter authorization token...' }
	},
	{
		label: 'SWIFT Transfer Channel (DE-4410)',
		code: 'swift',
		secretIdentifier: 'SWIFT-SEC-DE-4410-440',
		inputConfig: { type: 'maskedtextbox', mask: 'AAAA BB CC DDD', placeholder: 'DEUT DE FF 500' }
	},
	{
		label: 'Cold Storage Vault (BTC-01)',
		code: 'cold_storage',
		secretIdentifier: 'COLD-SEC-BTC-01-772',
		inputConfig: { type: 'textbox', placeholder: 'Enter public wallet address...' }
	}
]

const encryptedCompositeProvider = new CFlatClientDataProvider({
	idKey: 'code',
	encryption: {
		enabled: true,
		key: () => getClientKey(),
		fields: ['secretIdentifier', 'label']
	}
})

const encryptedChannelSelection = ref('vault')
const encryptedChannelInput = ref('AUTH-TOK-99812')
const encryptedChannelData = ref<any[]>([{ selection: 'vault', value: 'AUTH-TOK-99812' }])
const sampleEncryptedCompositeRow = ref('Encrypting in-memory channels...')
const sampleDecryptedCompositeRow = ref('Decrypting active channel...')

const syncCompositeEncryptionInspector = () => {
	const inactive = encryptedCompositeProvider.allData?.[1]
	if (inactive) {
		sampleEncryptedCompositeRow.value = JSON.stringify({
			code: (inactive as any).code,
			label: (inactive as any).label,
			secretIdentifier: (inactive as any).secretIdentifier
		}, null, 2)
	}
	const active = encryptedCompositeProvider.pageData?.[0]
	if (active) {
		sampleDecryptedCompositeRow.value = JSON.stringify({
			code: (active as any).code,
			label: (active as any).label,
			secretIdentifier: (active as any).secretIdentifier
		}, null, 2)
	}
}

encryptedCompositeProvider.subscribe(() => {
	syncCompositeEncryptionInspector()
})

onMounted(async () => {
	await encryptedCompositeProvider.setData(encryptedVaultChannels)
	syncCompositeEncryptionInspector()
})
</script>

<style lang="scss" scoped>
.json-preview {
	font-size: 10px;
}

.encryption-status-card {
	background: var(--surface-card, #ffffff);
	border: 1px solid var(--border-color-default, #e2e8f0);
	border-radius: var(--border-radius-lg, 12px);
	padding: 16px 20px;
	margin-bottom: 8px;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
}
.status-header {
	display: flex;
	align-items: center;
	gap: 8px;
	color: var(--font-color-primary, #0f172a);
	font-size: 15px;
}
.status-badges {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	margin: 12px 0 16px;
}
.badge {
	padding: 4px 10px;
	border-radius: 9999px;
	font-size: 12px;
	font-weight: 600;
	&.badge-encrypted {
		background: rgba(239, 68, 68, 0.12);
		color: #dc2626;
		border: 1px solid rgba(239, 68, 68, 0.25);
	}
	&.badge-decrypted {
		background: rgba(16, 185, 129, 0.12);
		color: #059669;
		border: 1px solid rgba(16, 185, 129, 0.25);
	}
	&.badge-info {
		background: rgba(59, 130, 246, 0.12);
		color: #2563eb;
		border: 1px solid rgba(59, 130, 246, 0.25);
	}
}
.inspector-grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
	gap: 16px;
}
.inspector-box {
	background: #0f172a;
	border: 1px solid #1e293b;
	border-radius: 8px;
	padding: 12px 14px;
}
.inspector-title {
	display: flex;
	justify-content: space-between;
	align-items: center;
	font-size: 11px;
	font-weight: 600;
	color: #94a3b8;
	margin-bottom: 8px;
	code {
		background: #1e293b;
		color: #38bdf8;
		padding: 1px 4px;
		border-radius: 4px;
	}
}
.status-tag {
	font-size: 10px;
	font-weight: 700;
	padding: 2px 6px;
	border-radius: 4px;
	text-transform: uppercase;
	letter-spacing: 0.5px;
	&.tag-encrypted {
		background: #7f1d1d;
		color: #fca5a5;
	}
	&.tag-decrypted {
		background: #064e3b;
		color: #6ee7b7;
	}
}
.inspector-code {
	margin: 0;
	font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
	font-size: 11px;
	line-height: 1.45;
	background: #090d16 !important;
	color: #f1f5f9 !important;
	border: 1px solid #1e293b;
	border-radius: 6px;
	padding: 10px 12px;
	max-height: 160px;
	overflow-y: auto;
	white-space: pre-wrap;
	word-break: break-all;
}
</style>
