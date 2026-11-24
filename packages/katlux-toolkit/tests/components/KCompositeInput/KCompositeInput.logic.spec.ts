import { describe, it, expect, vi } from 'vitest'
import { ref, reactive, nextTick } from 'vue'
import { useKCompositeInputLogic, type KCompositeInputProps, type ICompositeItem } from '#toolkit/components/KCompositeInput/KCompositeInput.logic'

function createMockDataProvider(data: any[] = []) {
	return {
		allData: data,
		pageData: data,
	} as any
}

describe('useKCompositeInputLogic', () => {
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
  		const props = reactive({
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
  		const props = reactive({
  			dataProvider,
  			selectionValue: 'phone',
  			inputValue: '',
  			type: 'textbox' as const, // default type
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
  		const props = reactive({
  			dataProvider,
  			selectionValue: 'text',
  			inputValue: '',
  			type: 'textarea' as const,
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
  		const props = reactive({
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
  		const props = reactive({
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
  		const props = reactive({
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
  		const props = reactive({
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
  		const props = reactive({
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

  describe('KCompositeInput.logic branch coverage', () => {
  	it('resolves selection item from pageData, rowMap, allData, object, and null', () => {
  		const emit = vi.fn()
  		const dp = {
  			pageData: [{ value: 'a', label: 'A', inputConfig: { type: 'datepicker', validation: 'error', validationText: 'bad' } }],
  			rowMap: [],
  			allData: []
  		} as any

  		const logic1 = useKCompositeInputLogic({ selectionValue: 'a', inputValue: '', dataProvider: dp, valueField: 'value' }, emit)
  		expect(logic1.resolvedSelectionItem.value).toEqual(dp.pageData[0])
  		expect(logic1.resolvedInputConfig.value.type).toBe('datepicker')
  		expect(logic1.resolvedValidation.value).toBe('error')
  		expect(logic1.resolvedValidationText.value).toBe('bad')

  		const logicNull = useKCompositeInputLogic({ selectionValue: null, inputValue: '', dataProvider: dp }, emit)
  		expect(logicNull.resolvedSelectionItem.value).toBeNull()

  		const obj = { value: 'x' }
  		const logicObj = useKCompositeInputLogic({ selectionValue: obj, inputValue: '', dataProvider: dp }, emit)
  		expect(logicObj.resolvedSelectionItem.value).toBe(obj)

  		const dpRowMap = { pageData: [], rowMap: [{ value: 'r' }], allData: [] } as any
  		const logicRowMap = useKCompositeInputLogic({ selectionValue: 'r', inputValue: '', dataProvider: dpRowMap, valueField: 'value' }, emit)
  		expect(logicRowMap.resolvedSelectionItem.value).toEqual({ value: 'r' })

  		const dpAll = { pageData: [], rowMap: [], allData: [{ value: 'all' }] } as any
  		const logicAll = useKCompositeInputLogic({ selectionValue: 'missing', inputValue: '', dataProvider: dpAll, valueField: 'value' }, emit)
  		expect(logicAll.resolvedSelectionItem.value).toBe('missing')
  	})

  	it('handles validateAll across active, other error/warning, and success items', () => {
  		const emit = vi.fn()
  		const dp = {
  			pageData: [
  				{ value: 'ok', inputConfig: { validation: 'success', validationText: 'good' } },
  				{ value: 'warn', inputConfig: { validation: 'warning', validationText: 'careful' } }
  			]
  		} as any

  		const logicWarn = useKCompositeInputLogic(
  			{ selectionValue: 'ok', inputValue: '', dataProvider: dp, valueField: 'value', validateAll: true },
  			emit
  		)
  		expect(logicWarn.resolvedValidation.value).toBe('warning')
  		expect(logicWarn.resolvedValidationText.value).toBe('careful')

  		const dpSuccess = {
  			pageData: [{ value: 'ok', inputConfig: { validation: 'success', validationText: 'good' } }]
  		} as any
  		const logicSuccess = useKCompositeInputLogic(
  			{ selectionValue: 'ok', inputValue: '', dataProvider: dpSuccess, valueField: 'value', validateAll: true },
  			emit
  		)
  		expect(logicSuccess.resolvedValidation.value).toBe('success')
  		expect(logicSuccess.resolvedValidationText.value).toBe('good')

  		const logicOtherSuccess = useKCompositeInputLogic(
  			{ selectionValue: null, inputValue: '', dataProvider: dpSuccess, valueField: 'value', validateAll: true },
  			emit
  		)
  		expect(logicOtherSuccess.resolvedValidation.value).toBe('success')
  		expect(logicOtherSuccess.resolvedValidationText.value).toBe('good')
  	})

  	it('handles internalSelectionValue, internalInputValue, singleValue, and selectionValue watcher', async () => {
  		const emit = vi.fn()
  		const dp = {
  			pageData: [{ value: 'd', inputConfig: { type: 'datepicker' } }]
  		} as any
  		const props = reactive({
  			selectionValue: 'a' as any,
  			inputValue: 'init' as any,
  			modelValue: [{ selection: 'b', value: 'B-val' }],
  			dataProvider: dp,
  			valueField: 'value',
  			singleValue: false
  		})
  		const { internalSelectionValue, internalInputValue, selectionProps, inputProps } = useKCompositeInputLogic(props, emit)

  		internalSelectionValue.value = { value: 'b' }
  		expect(emit).toHaveBeenCalledWith('update:selectionValue', 'b')

  		internalInputValue.value = 'new-val'
  		expect(emit).toHaveBeenCalledWith('update:inputValue', 'new-val')
  		expect(emit).toHaveBeenCalledWith('update:modelValue', [
  			{ selection: 'b', value: 'B-val' },
  			{ selection: 'a', value: 'new-val' }
  		])

  		// Update existing item in modelValue
  		props.selectionValue = 'b'
  		await nextTick()
  		expect(emit).toHaveBeenCalledWith('update:inputValue', 'B-val')

  		// Picker default value is null
  		props.selectionValue = 'd'
  		await nextTick()
  		expect(emit).toHaveBeenCalledWith('update:inputValue', null)

  		// singleValue mode
  		props.singleValue = true
  		props.inputValue = 'sv'
  		props.selectionValue = 'c'
  		await nextTick()
  		expect(emit).toHaveBeenCalledWith('update:modelValue', [{ selection: 'c', value: 'sv' }])

  		selectionProps.value['onUpdate:modelValue']({ value: 'z' })
  		inputProps.value['onUpdate:modelValue']('z-val')
  		expect(emit).toHaveBeenCalledWith('update:selectionValue', 'z')
  	})
  })
})
