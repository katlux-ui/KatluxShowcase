import { describe, it, expect } from 'vitest'
import { useKDateTimePickerLogic } from './KDateTimePicker.logic'

describe('useKDateTimePickerLogic Unit Tests', () => {
	it('combines date and time selection into single formatted string', () => {
		const props = {
			format: 'DD/MM/YYYY HH:mm',
			timeStep: 15,
		}

		const { dateSelected, timeSelected, maskedModel } = useKDateTimePickerLogic(props)

		dateSelected(new Date(2026, 7, 19))
		timeSelected('14:30')

		expect(maskedModel.value).toBe('19/08/2026 14:30')
	})
})
