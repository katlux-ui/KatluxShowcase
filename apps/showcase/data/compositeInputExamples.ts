import { CFlatClientDataProvider } from '@katlux/providers'

export const COMPOSITE_LANGUAGES = [
	{ label: 'EN', code: 'en' },
	{ label: 'TR', code: 'tr' },
	{ label: 'DE', code: 'de' },
	{ label: 'FR', code: 'fr' }
]

export const COMPOSITE_REGIONS = [
	{ label: 'US', code: 'us', inputConfig: { inputFormat: 'MM/DD/YYYY' } },
	{ label: 'GB', code: 'gb', inputConfig: { inputFormat: 'DD/MM/YYYY' } }
]

export const COMPOSITE_FRUITS = [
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

export const COMPOSITE_CONTACT_TYPES = [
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

const TURKISH_CITIES = [
	{ name: 'Istanbul', id: 'ist' },
	{ name: 'Ankara', id: 'ank' },
	{ name: 'Izmir', id: 'izm' },
	{ name: 'Bursa', id: 'brs' },
	{ name: 'Antalya', id: 'ant' }
]

const GERMAN_CITIES = [
	{ name: 'Berlin', id: 'ber' },
	{ name: 'Munich', id: 'mun' },
	{ name: 'Hamburg', id: 'ham' },
	{ name: 'Frankfurt', id: 'fra' },
	{ name: 'Cologne', id: 'col' }
]

export const ENCRYPTED_VAULT_CHANNELS = [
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

export function createCompositeShowcaseProviders() {
	const languagesProvider = new CFlatClientDataProvider()
	languagesProvider.setData(COMPOSITE_LANGUAGES)

	const regionsProvider = new CFlatClientDataProvider()
	regionsProvider.setData(COMPOSITE_REGIONS)

	const fruitsProvider = new CFlatClientDataProvider()
	fruitsProvider.setData(COMPOSITE_FRUITS)

	const contactTypesProvider = new CFlatClientDataProvider()
	contactTypesProvider.setData(COMPOSITE_CONTACT_TYPES)

	const turkishCitiesDP = new CFlatClientDataProvider()
	turkishCitiesDP.setData(TURKISH_CITIES)

	const germanCitiesDP = new CFlatClientDataProvider()
	germanCitiesDP.setData(GERMAN_CITIES)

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

	const validationStatesProvider = new CFlatClientDataProvider()
	validationStatesProvider.setData([
		{ label: 'None', value: null },
		{ label: 'Success', value: 'success' },
		{ label: 'Warning', value: 'warning' },
		{ label: 'Error', value: 'error' }
	])

	return {
		languagesProvider,
		regionsProvider,
		fruitsProvider,
		contactTypesProvider,
		countriesProvider,
		validationStatesProvider,
		countries
	}
}

