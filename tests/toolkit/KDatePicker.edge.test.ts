import { describe, it, expect } from 'vitest'
import { useKDatePickerLogic } from '../../packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.logic'

describe('KDatePicker Edge Case & Boundary Tests (DEBT-005)', () => {
	it('handles leap year dates (Feb 29) correctly in leap years', async () => {
		const props = {
			format: 'YYYY-MM-DD',
			calendarDefinedDays: [],
			calendarMarkedDays: [],
		}
		const { maskedModel, _date, dateSelected } = useKDatePickerLogic(props)

		// 2024 is a leap year
		const leapDay = new Date(2024, 1, 29) // Feb 29 2024
		dateSelected(leapDay)
		expect(maskedModel.value).toBe('2024-02-29')

		// Typed input for leap year
		maskedModel.value = '2028-02-29'
		await new Promise(r => setTimeout(r, 10))

		expect(_date.value).toBeInstanceOf(Date)
		const parsed = _date.value as Date
		expect(parsed.getFullYear()).toBe(2028)
		expect(parsed.getMonth()).toBe(1) // February (0-indexed)
		expect(parsed.getDate()).toBe(29)
	})

	it('handles year transitions across December 31 and January 1', async () => {
		const props = {
			format: 'YYYY-MM-DD',
			calendarDefinedDays: [],
			calendarMarkedDays: [],
		}
		const { maskedModel, dateSelected, _date } = useKDatePickerLogic(props)

		// End of year
		const newYearsEve = new Date(2026, 11, 31) // Dec 31 2026
		dateSelected(newYearsEve)
		expect(maskedModel.value).toBe('2026-12-31')

		// New year day typed
		maskedModel.value = '2027-01-01'
		await new Promise(r => setTimeout(r, 10))

		expect(_date.value).toBeInstanceOf(Date)
		const parsed = _date.value as Date
		expect(parsed.getFullYear()).toBe(2027)
		expect(parsed.getMonth()).toBe(0) // January
		expect(parsed.getDate()).toBe(1)
	})

	it('handles month boundaries for 30-day and 31-day months', async () => {
		const props = {
			format: 'DD/MM/YYYY',
			calendarDefinedDays: [],
			calendarMarkedDays: [],
		}
		const { maskedModel, _date, dateSelected } = useKDatePickerLogic(props)

		// April 30 (30-day month)
		dateSelected(new Date(2026, 3, 30))
		expect(maskedModel.value).toBe('30/04/2026')

		// May 31 (31-day month)
		maskedModel.value = '31/05/2026'
		await new Promise(r => setTimeout(r, 10))

		expect(_date.value).toBeInstanceOf(Date)
		const parsed = _date.value as Date
		expect(parsed.getMonth()).toBe(4) // May
		expect(parsed.getDate()).toBe(31)
	})

	it('supports multiple date format string permutations', () => {
		const testDate = new Date(2026, 8, 12) // September 12, 2026

		const formats = [
			{ format: 'DD-MM-YYYY', expected: '12-09-2026' },
			{ format: 'YYYY/MM/DD', expected: '2026/09/12' },
			{ format: 'MM.DD.YYYY', expected: '09.12.2026' },
			{ format: 'YYYY-MM-DD', expected: '2026-09-12' },
		]

		for (const { format, expected } of formats) {
			const { maskedModel, dateSelected } = useKDatePickerLogic({
				format,
				calendarDefinedDays: [],
				calendarMarkedDays: [],
			})
			dateSelected(testDate)
			expect(maskedModel.value).toBe(expected)
		}
	})

	it('handles clearing and empty states gracefully', async () => {
		const props = {
			format: 'YYYY-MM-DD',
			calendarDefinedDays: [],
			calendarMarkedDays: [],
		}
		const { maskedModel, _date, dateSelected } = useKDatePickerLogic(props)

		dateSelected(new Date(2026, 5, 15))
		expect(maskedModel.value).toBe('2026-06-15')
		await new Promise(r => setTimeout(r, 20))

		// Clear input
		maskedModel.value = ''
		await new Promise(r => setTimeout(r, 20))

		expect(_date.value).toBe('')
	})
})
