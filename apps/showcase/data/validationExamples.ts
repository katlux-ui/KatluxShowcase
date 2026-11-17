import { CFlatClientDataProvider } from '@katlux/providers'

export const VALIDATION_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function createValidationStatesProvider() {
	const provider = new CFlatClientDataProvider()
	provider.setData([
		{ label: 'None (Clean / Default)', value: null },
		{ label: 'Success', value: 'success' },
		{ label: 'Warning', value: 'warning' },
		{ label: 'Error', value: 'error' }
	])
	return provider
}

export function createDepartmentProvider() {
	const provider = new CFlatClientDataProvider()
	provider.setData([
		{ label: 'Engineering & Technology', value: 'engineering' },
		{ label: 'Product & Design', value: 'product' },
		{ label: 'Customer Experience', value: 'cx' },
		{ label: 'Operations & Infrastructure', value: 'operations' },
		{ label: 'Legal & Compliance', value: 'legal' }
	])
	return provider
}

