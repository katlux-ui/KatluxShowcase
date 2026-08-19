import { describe, it, expect } from 'vitest'
import { useKDatePickerLogic } from './KDatePicker.logic'

describe('useKDatePickerLogic Unit Tests & Edge Cases', () => {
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

	it('edge case: parses typed input in maskedModel and updates _date on complete valid date', async () => {
		const props = {
			format: 'MM-DD-YYYY',
			calendarDefinedDays: [],
			calendarMarkedDays: [],
		}

		const { maskedModel, _date } = useKDatePickerLogic(props)

		// Type partial/invalid date first
		maskedModel.value = '12-'
		await new Promise(r => setTimeout(r, 10))
		expect(_date.value).toBe('')

		// Complete valid typed date
		maskedModel.value = '12-25-2026'
		await new Promise(r => setTimeout(r, 10))
		expect(_date.value).toBeInstanceOf(Date)
		expect((_date.value as Date).getFullYear()).toBe(2026)
	})
})
