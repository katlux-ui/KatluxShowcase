import { describe, it, expect, vi } from 'vitest'
import { ref, reactive } from 'vue'
import { useKCompositeInputLogic, type KCompositeInputProps, type ICompositeItem } from './KCompositeInput.logic'

function createMockDataProvider(data: any[] = []) {
	return {
		allData: ref(data),
		pageData: ref([]),
	} as any
}

describe('useKCompositeInputLogic Unit Tests', () => {
	const sampleData = [
		{
			label: 'Email',
			value: 'email',
			inputConfig: {
				type: 'textbox',
				inputType: 'email',
				placeholder: 'Enter email...',
				validation: 'warning',
				validationText: 'Verify your email format'
			}
		},
		{
			label: 'Phone',
			value: 'phone',
			inputConfig: {
				type: 'maskedtextbox',
				mask: '(###) ###-####',
				placeholder: 'Enter phone...'
			}
		},
		{
			label: 'Birth Date',
			value: 'birthdate',
			inputConfig: {
				type: 'datepicker',
				inputFormat: 'YYYY-MM-DD'
			}
		},
		{
			label: 'Standard Text',
			value: 'text'
			// No per-item inputConfig -> will use component prop fallbacks
		}
	]

	it('resolves selection item by primitive key from dataProvider', () => {
		const dataProvider = createMockDataProvider(sampleData)
		const props = reactive<KCompositeInputProps>({
			dataProvider,
			selectionValue: 'phone',
			inputValue: '',
			valueField: 'value',
			labelField: 'label'
		})
		const emit = vi.fn()

		const logic = useKCompositeInputLogic(props, emit)
		expect(logic.internalSelectionValue.value).toEqual(sampleData[1])
		expect(logic.resolvedSelectionItem.value).toEqual(sampleData[1])
	})

	it('resolves per-item inputConfig overriding top-level defaults', () => {
		const dataProvider = createMockDataProvider(sampleData)
		const props = reactive<KCompositeInputProps>({
			dataProvider,
			selectionValue: 'phone',
			inputValue: '',
			type: 'textbox', // default type
			mask: '',
			valueField: 'value'
		})
		const emit = vi.fn()

		const logic = useKCompositeInputLogic(props, emit)
		expect(logic.resolvedInputConfig.value.type).toBe('maskedtextbox')
		expect(logic.resolvedInputConfig.value.mask).toBe('(###) ###-####')
		expect(logic.resolvedInputConfig.value.placeholder).toBe('Enter phone...')
		expect(logic.inputProps.value.mask).toBe('(###) ###-####')
	})

	it('falls back to component-level props when item lacks inputConfig', () => {
		const dataProvider = createMockDataProvider(sampleData)
		const props = reactive<KCompositeInputProps>({
			dataProvider,
			selectionValue: 'text',
			inputValue: '',
			type: 'textarea',
			inputPlaceholder: 'Global default placeholder',
			valueField: 'value'
		})
		const emit = vi.fn()

		const logic = useKCompositeInputLogic(props, emit)
		expect(logic.resolvedInputConfig.value.type).toBe('textarea')
		expect(logic.resolvedInputConfig.value.placeholder).toBe('Global default placeholder')
		expect(logic.inputProps.value.placeholder).toBe('Global default placeholder')
	})

	it('provides selectionProps computed object configured with dataProvider', () => {
		const dataProvider = createMockDataProvider(sampleData)
		const props = reactive<KCompositeInputProps>({
			dataProvider,
			selectionValue: 'email',
			inputValue: '',
			placeholder: 'Choose item...',
			searchbox: true
		})
		const logic = useKCompositeInputLogic(props, vi.fn())
		expect(logic.selectionProps.value.placeholder).toBe('Choose item...')
		expect(logic.selectionProps.value.searchbox).toBe(true)
		expect(logic.selectionProps.value.closeOnSelect).toBe(true)
	})

	it('validates active selection only when validateAll is false', () => {
		const dataProvider = createMockDataProvider(sampleData)
		const props = reactive<KCompositeInputProps>({
			dataProvider,
			selectionValue: 'phone', // phone has no validation set
			inputValue: '',
			valueField: 'value',
			validateAll: false
		})
		const logic = useKCompositeInputLogic(props, vi.fn())

		// Active is phone -> null validation
		expect(logic.resolvedValidation.value).toBeNull()
		expect(logic.resolvedValidationText.value).toBe('')
	})

	it('aggregates validation across all items when validateAll is true', () => {
		const dataProvider = createMockDataProvider(sampleData)
		const props = reactive<KCompositeInputProps>({
			dataProvider,
			selectionValue: 'phone', // phone has no validation, but 'email' has warning
			inputValue: '',
			valueField: 'value',
			validateAll: true
		})
		const logic = useKCompositeInputLogic(props, vi.fn())

		// Since 'email' in the provider has warning, validateAll surfaces warning
		expect(logic.resolvedValidation.value).toBe('warning')
		expect(logic.resolvedValidationText.value).toBe('Verify your email format')
	})

	it('emits update:selectionValue when internalSelectionValue changes', () => {
		const dataProvider = createMockDataProvider(sampleData)
		const props = reactive<KCompositeInputProps>({
			dataProvider,
			selectionValue: 'email',
			inputValue: '',
			valueField: 'value'
		})
		const emit = vi.fn()
		const logic = useKCompositeInputLogic(props, emit)

		logic.internalSelectionValue.value = sampleData[1] // Phone
		expect(emit).toHaveBeenCalledWith('update:selectionValue', 'phone')
	})

	it('emits update:inputValue and update:modelValue when internalInputValue changes', () => {
		const dataProvider = createMockDataProvider(sampleData)
		const modelValue: ICompositeItem[] = [
			{ selection: 'email', value: 'old@example.com' }
		]
		const props = reactive<KCompositeInputProps>({
			dataProvider,
			selectionValue: 'email',
			inputValue: 'old@example.com',
			modelValue,
			valueField: 'value'
		})
		const emit = vi.fn()
		const logic = useKCompositeInputLogic(props, emit)

		logic.internalInputValue.value = 'new@example.com'
		expect(emit).toHaveBeenCalledWith('update:inputValue', 'new@example.com')
		expect(emit).toHaveBeenCalledWith('update:modelValue', [
			{ selection: 'email', value: 'new@example.com' }
		])
	})
})
