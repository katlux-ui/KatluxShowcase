import { describe, it, expect, vi } from 'vitest'
import { reactive, nextTick } from 'vue'
import { useKDateTimePickerLogic } from './KDateTimePicker.logic'

describe('KDateTimePicker.logic — branch coverage', () => {
	it('handles modelValue, day, isOpen, format, textboxClicked, dateSelected, and timeSelected', async () => {
		const emit = vi.fn()
		const props = reactive<any>({
			modelValue: new Date('2026-05-10T14:30:00Z'),
			format: 'MM-DD-YYYY HH:mm',
			timeFormat: 'HH:mm',
			isOpen: false,
		})
		const logic = useKDateTimePickerLogic(props, emit)
		expect(logic.maskedModel.value).toBeTruthy()

		logic.textboxClicked()
		expect(logic.calendarShow.value).toBe(true)

		logic.dateSelected(new Date('2026-05-12T00:00:00Z'))
		expect(logic._date.value).toBeDefined()

		logic.timeSelected('16:45')
		expect(logic._time.value).toBeDefined()

		props.modelValue = '2026-06-01T09:15:00Z'
		await nextTick()
		props.day = new Date('2026-06-02T10:00:00Z')
		await nextTick()
		props.isOpen = true
		await nextTick()
		expect(logic.calendarShow.value).toBe(true)
		props.format = 'YYYY-MM-DD HH:mm'
		await nextTick()
	})
})
