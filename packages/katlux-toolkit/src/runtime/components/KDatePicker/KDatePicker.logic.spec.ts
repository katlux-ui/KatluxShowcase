import { describe, it, expect } from 'vitest'
import { useKDatePickerLogic } from './KDatePicker.logic'

describe('useKDatePickerLogic Unit Tests', () => {
	it('formats selected date according to specified format string', () => {
		const props = {
			format: 'DD/MM/YYYY',
			calendarDefinedDays: [],
			calendarMarkedDays: [],
		}

		const { dateSelected, maskedModel, calendarShow } = useKDatePickerLogic(props)

		const sampleDate = new Date(2026, 7, 19) // 19th Aug 2026
		dateSelected(sampleDate)

		expect(maskedModel.value).toBe('19/08/2026')
		expect(calendarShow.value).toBe(false)
	})

	it('toggles calendar popup when textbox is clicked', () => {
		const props = {
			format: 'YYYY-MM-DD',
			calendarDefinedDays: [],
			calendarMarkedDays: [],
		}

		const { calendarShow, textboxClicked } = useKDatePickerLogic(props)

		expect(calendarShow.value).toBe(false)
		textboxClicked()
		expect(calendarShow.value).toBe(true)
	})
})
