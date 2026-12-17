import { describe, it, expect } from 'vitest'
import { nextTick } from 'vue'
import { useKDatePickerLogic } from '#toolkit/components/KDatePicker/KDatePicker.logic'

describe('BUG-108: KDatePicker Range Mode Half-Finished Range Reconciliation', () => {
	it('completes a 2-click range and reconciles an abandoned 1-click range on dropdown close', async () => {
		const start = new Date(2026, 2, 10)
		const end = new Date(2026, 2, 15)

		// 1. Completing a 2-click range
		const completed = useKDatePickerLogic({
			range: true,
			format: 'DD.MM.YYYY',
		} as any)

		completed.textboxClicked()
		expect(completed.calendarShow.value).toBe(true)
		completed.dateSelected(start)
		expect(completed._date.value).toEqual([start, null])
		expect(completed.maskedModel.value).toBe('10.03.2026 - ')
		expect(completed.calendarShow.value).toBe(true)

		completed.dateSelected(end)
		expect(completed._date.value).toEqual([start, end])
		expect(completed.maskedModel.value).toBe('10.03.2026 - 15.03.2026')
		expect(completed.calendarShow.value).toBe(false)

		// 2. Clicking only 1 date and closing the dropdown reconciles back to empty (no dangling start)
		const abandoned = useKDatePickerLogic({
			range: true,
			format: 'DD.MM.YYYY',
		} as any)

		abandoned.textboxClicked()
		abandoned.dateSelected(start)
		await nextTick()
		expect(abandoned._date.value).toEqual([start, null])

		abandoned.calendarShow.value = false
		await nextTick()

		expect(abandoned._date.value).toEqual([])
		expect(abandoned.maskedModel.value).toBe('')

		// Subsequent open & click starts a fresh range rather than pairing with the abandoned start
		abandoned.textboxClicked()
		abandoned.dateSelected(end)
		expect(abandoned._date.value).toEqual([end, null])
		expect(abandoned.maskedModel.value).toBe('15.03.2026 - ')
	})

	it('reconciles partial text input back to committed modelValue on blur / close', async () => {
		const committedStart = new Date(2026, 2, 1)
		const committedEnd = new Date(2026, 2, 5)

		const logic = useKDatePickerLogic({
			range: true,
			format: 'DD.MM.YYYY',
			modelValue: [committedStart, committedEnd],
		} as any)

		expect(logic.maskedModel.value).toBe('01.03.2026 - 05.03.2026')

		// User edits text into an incomplete range string
		logic.maskedModel.value = '10.03.2026 - '
		await nextTick()

		logic.reconcileIncompleteRange()
		expect(logic._date.value).toEqual([committedStart, committedEnd])
		expect(logic.maskedModel.value).toBe('01.03.2026 - 05.03.2026')
	})

	it('respects format in text models and rejects invalid overflow dates like 02-31-2026', () => {
		const formatted = useKDatePickerLogic({
			format: 'DD.MM.YYYY',
			modelValue: '25.03.2026',
		} as any)
		expect(formatted.maskedModel.value).toBe('25.03.2026')
		expect(formatted._date.value).toEqual(new Date(2026, 2, 25))

		const overflow = useKDatePickerLogic({
			format: 'MM-DD-YYYY',
			modelValue: '02-31-2026',
		} as any)
		expect(overflow.maskedModel.value).toBe('')
		expect(overflow._date.value).toBe('')
	})
})
