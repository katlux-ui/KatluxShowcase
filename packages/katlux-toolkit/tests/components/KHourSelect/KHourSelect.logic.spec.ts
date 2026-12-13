import { describe, it, expect } from 'vitest'
import { useKHourSelectLogic } from '#toolkit/components/KHourSelect/KHourSelect.logic'

describe('useKHourSelectLogic Unit Tests', () => {
	it('generates accurate 30-minute step time slots between start and end hours', () => {
		const { timeSlots } = useKHourSelectLogic({
			startHour: '09:00',
			endHour: '11:00',
			step: 30,
		})

		expect(timeSlots.value).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00'])
	})
})
