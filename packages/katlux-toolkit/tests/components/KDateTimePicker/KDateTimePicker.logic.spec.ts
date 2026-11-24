import { describe, it, expect, vi } from 'vitest'
import { useKDateTimePickerLogic } from '#toolkit/components/KDateTimePicker/KDateTimePicker.logic'
import { reactive, nextTick } from 'vue'

describe('useKDateTimePickerLogic', () => {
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

  describe('KDateTimePicker.logic — branch coverage', () => {
  	it('handles modelValue, day, isOpen, format, textboxClicked, dateSelected, and timeSelected', async () => {
  		const emit = vi.fn()
  		const props = reactive<any>({
  			modelValue: new Date('2026-05-10T14:30:00Z'),
  			format: 'MM-DD-YYYY HH:mm',
  			timeFormat: 'HH:mm',
  			isOpen: false,
  		})
  		const logic = useKDateTimePickerLogic(props)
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
})
