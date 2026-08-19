import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { useKGanttLogic, getGanttMarkers, isTaskOverlapping } from './KGantt.logic'

describe('KGantt Logic & Math Unit Tests', () => {
	it('calculates task bar position and width as percentage of timeline', () => {
		const mockProvider = {
			selectedRows: ref([]),
			selectAll: ref(false),
		}

		const startDate = new Date('2026-08-01T00:00:00Z')
		const endDate = new Date('2026-08-31T00:00:00Z')

		const { getTaskStyle } = useKGanttLogic({
			dataProvider: mockProvider,
			columns: [],
			startDate,
			endDate,
		})

		// Task spanning 15th to 20th Aug (approx mid timeline)
		const style = getTaskStyle({
			startDate: new Date('2026-08-15T00:00:00Z'),
			endDate: new Date('2026-08-20T00:00:00Z'),
		})

		expect(style.display).not.toBe('none')
		expect(style.left).toBeDefined()
		expect(style.width).toBeDefined()
	})

	it('generates timeline ruler markers for date mode', () => {
		const start = new Date('2026-08-01').getTime()
		const end = new Date('2026-08-10').getTime()

		const markers = getGanttMarkers(start, end, 'date')

		expect(markers.length).toBeGreaterThan(0)
		expect(markers[0].position).toBeGreaterThanOrEqual(0)
	})

	it('detects task overlap strictly', () => {
		const tasks = [
			{ id: 1, startDate: '2026-08-10', endDate: '2026-08-15' },
		]

		const overlapping = isTaskOverlapping(
			{ id: 2, startDate: '2026-08-12', endDate: '2026-08-18' },
			tasks,
			'startDate',
			'endDate'
		)

		const nonOverlapping = isTaskOverlapping(
			{ id: 3, startDate: '2026-08-16', endDate: '2026-08-20' },
			tasks,
			'startDate',
			'endDate'
		)

		expect(overlapping).toBe(true)
		expect(nonOverlapping).toBe(false)
	})
})
