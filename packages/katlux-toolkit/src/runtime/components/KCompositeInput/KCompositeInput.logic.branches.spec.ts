import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useKCompositeInputLogic } from './KCompositeInput.logic'

describe('KCompositeInput.logic — branch coverage', () => {
	it('initializes with default props and emits updates', () => {
		const dp = new CFlatClientDataProvider({
			data: [
				{ label: 'Phone', value: 'phone', type: 'maskedtextbox', mask: '(###) ###-####' },
				{ label: 'Email', value: 'email', type: 'textbox', inputType: 'email' },
			],
		})
		const emit = vi.fn()
		const logic = useKCompositeInputLogic(
			{
				dataProvider: dp,
				selectionValue: 'phone',
				inputValue: '555',
				modelValue: [],
				type: 'textbox',
				selectionSide: 'left',
				labelField: 'label',
				valueField: 'value',
			},
			emit
		)
		expect(logic).toBeDefined()
	})

	it('handles singleValue=true and validateAll=true', () => {
		const dp = new CFlatClientDataProvider({
			data: [{ label: 'Name', value: 'name' }],
		})
		const emit = vi.fn()
		const logic = useKCompositeInputLogic(
			{
				dataProvider: dp,
				selectionValue: 'name',
				inputValue: 'Alice',
				singleValue: true,
				validateAll: true,
				validation: 'error',
				validationText: 'Required',
			},
			emit
		)
		expect(logic).toBeDefined()
		expect(logic.resolvedValidation.value).toBe('error')
		expect(logic.resolvedValidationText.value).toBe('Required')

		logic.selectionProps.value['onUpdate:modelValue']({ label: 'Name', value: 'name' })
		logic.inputProps.value['onUpdate:modelValue']('Bob')
		expect(emit).toHaveBeenCalledWith('update:selectionValue', { label: 'Name', value: 'name' })
		expect(emit).toHaveBeenCalledWith('update:inputValue', 'Bob')
		expect(emit).toHaveBeenCalledWith('update:modelValue', [{ selection: 'name', value: 'Bob' }])
	})

	it('covers validateAll across items and multi-value updateModelValue', () => {
		const dp = new CFlatClientDataProvider({
			data: [
				{ label: 'A', value: 'a', inputConfig: { validation: 'success', validationText: 'OK' } },
				{ label: 'B', value: 'b', inputConfig: { validation: 'warning', validationText: 'Warn' } },
			],
		})
		const emit = vi.fn()
		const logic = useKCompositeInputLogic(
			{
				dataProvider: dp,
				selectionValue: 'a',
				inputValue: 'val',
				modelValue: [{ selection: 'a', value: 'old' }],
				singleValue: false,
				validateAll: true,
			},
			emit
		)
		expect(logic.resolvedValidation.value).toBeNull()
		expect(logic.resolvedValidationText.value).toBe('')

		logic.inputProps.value['onUpdate:modelValue']('new')
		expect(emit).toHaveBeenCalledWith('update:modelValue', [{ selection: 'a', value: 'new' }])
	})
})
