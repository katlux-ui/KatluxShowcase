import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useKCompositeInputLogic, KCompositeInputDefaultProps } from './KCompositeInput.logic'

describe('useKCompositeInputLogic branch coverage', () => {
	const makeProvider = (items: any[]) => {
		const dp = new CFlatClientDataProvider({ pageSize: 10 })
		dp.setData(items)
		return dp
	}

	it('covers default props validator', () => {
		expect(KCompositeInputDefaultProps.validation.validator('error')).toBe(true)
		expect(KCompositeInputDefaultProps.validation.validator('invalid')).toBe(false)
	})

	it('resolves selectionValue from object, primitive via dataProvider, and fallback', () => {
		const dp = makeProvider([
			{ value: 'email', label: 'Email', inputConfig: { type: 'textbox', inputType: 'email', validation: 'warning', validationText: 'Check email' } },
			{ value: 'phone', label: 'Phone', inputConfig: { type: 'maskedtextbox', mask: '###-###', validation: 'success', validationText: 'OK' } }
		])
		const emit = vi.fn()

		const logic1 = useKCompositeInputLogic({
			selectionValue: 'email',
			inputValue: 'a@b.com',
			dataProvider: dp,
			valueField: 'value',
			labelField: 'label',
			validateAll: true
		}, emit)

		expect(logic1.resolvedSelectionItem.value).toMatchObject({ value: 'email' })
		expect(logic1.resolvedInputConfig.value.inputType).toBe('email')
		expect(logic1.resolvedValidation.value).toBe('warning')
		expect(logic1.resolvedValidationText.value).toBe('Check email')

		// Object selectionValue
		const logic2 = useKCompositeInputLogic({
			selectionValue: { value: 'custom', inputConfig: { validation: 'success', validationText: 'Good' } },
			inputValue: 'x',
			dataProvider: dp,
			validateAll: true
		}, emit)
		expect(logic2.resolvedValidation.value).toBe('warning')

		// Null selectionValue
		const logic3 = useKCompositeInputLogic({
			selectionValue: null,
			inputValue: '',
			dataProvider: dp,
			validateAll: false,
			validation: 'error',
			validationText: 'Required'
		}, emit)
		expect(logic3.resolvedSelectionItem.value).toBeNull()
		expect(logic3.resolvedValidation.value).toBe('error')
	})

})
