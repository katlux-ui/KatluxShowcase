import { describe, it, expect } from 'vitest'
import { useKDateTimePickerLogic } from './KDateTimePicker.logic'

describe('useKDateTimePickerLogic Unit Tests & Edge Cases', () => {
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

	it('edge case: defaults time to 00:00 when date is selected before time', () => {
		const props = {
			format: 'DD/MM/YYYY',
		}

		const { dateSelected, _time } = useKDateTimePickerLogic(props)

		dateSelected(new Date(2026, 7, 19))

		expect(_time.value).toBe('00:00')
	})

	it('edge case: updates internal hour and minute values when time is selected after date', () => {
		const props = {
			format: 'DD/MM/YYYY',
		}

		const { dateSelected, timeSelected, _date } = useKDateTimePickerLogic(props)

		dateSelected(new Date(2026, 7, 19))
		timeSelected('23:45')

		const d = _date.value as Date
		expect(d.getHours()).toBe(23)
		expect(d.getMinutes()).toBe(45)
	})
})
