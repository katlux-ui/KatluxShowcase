import { describe, it, expect, vi } from 'vitest'
import { reactive, nextTick } from 'vue'
import { useKCompositeInputLogic } from './KCompositeInput.logic'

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
