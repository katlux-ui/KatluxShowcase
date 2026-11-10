import { describe, it, expect } from 'vitest'
import { useKDatePickerLogic } from './KDatePicker.logic'

describe('useKDatePickerLogic Unit Tests & Edge Cases', () => {
	it('formats selected date according to specified format string', () => {
		const props = {
			format: 'DD/MM/YYYY',
			definedDays: [],
			markedDays: [],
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
			definedDays: [],
			markedDays: [],
		}

		const { calendarShow, textboxClicked } = useKDatePickerLogic(props)

		expect(calendarShow.value).toBe(false)
		textboxClicked()
		expect(calendarShow.value).toBe(true)
	})

	it('edge case: parses typed input in maskedModel and updates _date on complete valid date', async () => {
		const props = {
			format: 'MM-DD-YYYY',
			definedDays: [],
			markedDays: [],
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

	describe('Range Selection Mode', () => {
		it('manages two-step range selection and formats maskedModel', () => {
			const props = {
				format: 'YYYY-MM-DD',
				range: true,
				definedDays: [],
				markedDays: [],
			}

			const { dateSelected, maskedModel, calendarShow, _date, effectiveMask } = useKDatePickerLogic(props)

			expect(effectiveMask.value).toBe('YYYY-MM-DD - YYYY-MM-DD')

			// 1st click: selects start date, leaves popup open
			const d1 = new Date(2026, 5, 10) // 2026-06-10
			dateSelected(d1)

			expect(calendarShow.value).toBe(true)
			expect(Array.isArray(_date.value)).toBe(true)
			expect(_date.value[0].getTime()).toBe(d1.getTime())
			expect(_date.value[1]).toBe(null)
			expect(maskedModel.value).toBe('2026-06-10 - ')

			// 2nd click: selects end date, closes popup
			const d2 = new Date(2026, 5, 20) // 2026-06-20
			dateSelected(d2)

			expect(calendarShow.value).toBe(false)
			expect(Array.isArray(_date.value)).toBe(true)
			expect(_date.value[0].getTime()).toBe(d1.getTime())
			expect(_date.value[1].getTime()).toBe(d2.getTime())
			expect(maskedModel.value).toBe('2026-06-10 - 2026-06-20')
		})

		it('automatically swaps dates if 2nd clicked date is before 1st clicked date', () => {
			const props = {
				format: 'YYYY-MM-DD',
				range: true,
				definedDays: [],
				markedDays: [],
			}

			const { dateSelected, maskedModel, _date } = useKDatePickerLogic(props)

			const laterDate = new Date(2026, 8, 25)
			const earlierDate = new Date(2026, 8, 10)

			// Click later date first, earlier date second
			dateSelected(laterDate)
			dateSelected(earlierDate)

			expect(_date.value[0].getTime()).toBe(earlierDate.getTime())
			expect(_date.value[1].getTime()).toBe(laterDate.getTime())
			expect(maskedModel.value).toBe('2026-09-10 - 2026-09-25')
		})

		it('supports quick-select presets: Today, Yesterday, Last 7 Days, Last 30 Days, This Month', () => {
			const props = {
				format: 'YYYY-MM-DD',
				range: true,
				definedDays: [],
				markedDays: [],
			}

			const { applyQuickPreset, _date, maskedModel, calendarShow, quickPresets } = useKDatePickerLogic(props)

			expect(quickPresets.map(p => p.id)).toEqual([
				'today',
				'yesterday',
				'last7Days',
				'last30Days',
				'thisMonth',
			])

			const now = new Date()
			const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()

			// 1. Today
			applyQuickPreset('today')
			expect(_date.value[0].getTime()).toBe(todayMidnight)
			expect(_date.value[1].getTime()).toBe(todayMidnight)
			expect(calendarShow.value).toBe(false)

			// 2. Yesterday
			applyQuickPreset('yesterday')
			const yesterdayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime()
			expect(_date.value[0].getTime()).toBe(yesterdayMidnight)
			expect(_date.value[1].getTime()).toBe(yesterdayMidnight)

			// 3. Last 7 Days
			applyQuickPreset('last7Days')
			const last7Start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime()
			expect(_date.value[0].getTime()).toBe(last7Start)
			expect(_date.value[1].getTime()).toBe(todayMidnight)

			// 4. Last 30 Days
			applyQuickPreset('last30Days')
			const last30Start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29).getTime()
			expect(_date.value[0].getTime()).toBe(last30Start)
			expect(_date.value[1].getTime()).toBe(todayMidnight)

			// 5. This Month
			applyQuickPreset('thisMonth')
			const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
			const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).getTime()
			expect(_date.value[0].getTime()).toBe(monthStart)
			expect(_date.value[1].getTime()).toBe(monthEnd)
		})

		it('parses typed range string in maskedModel', async () => {
			const props = {
				format: 'YYYY-MM-DD',
				range: true,
				definedDays: [],
				markedDays: [],
			}

			const { maskedModel, _date } = useKDatePickerLogic(props)

			maskedModel.value = '2026-03-01 - 2026-03-15'
			await new Promise(r => setTimeout(r, 10))

			expect(Array.isArray(_date.value)).toBe(true)
			expect(_date.value[0].getFullYear()).toBe(2026)
			expect(_date.value[0].getMonth()).toBe(2)
			expect(_date.value[0].getDate()).toBe(1)
			expect(_date.value[1].getDate()).toBe(15)
		})
	})
})
