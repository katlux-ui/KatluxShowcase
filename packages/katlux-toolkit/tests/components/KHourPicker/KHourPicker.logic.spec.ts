import { describe, it, expect } from 'vitest'
import { useKHourPickerLogic } from '#toolkit/components/KHourPicker/KHourPicker.logic'

describe('useKHourPickerLogic Unit Tests', () => {
	it('selects time and closes dropdown popup', () => {
		const { isOpen, maskedModel, textboxClicked, onTimeSelect } = useKHourPickerLogic({ modelValue: '' })

		textboxClicked()
		expect(isOpen.value).toBe(true)

		onTimeSelect('14:30')
		expect(maskedModel.value).toBe('14:30')
		expect(isOpen.value).toBe(false)
	})
})
