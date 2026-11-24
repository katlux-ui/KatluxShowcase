import { describe, it, expect } from 'vitest'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useKGanttLogic } from './KGantt.logic'

describe('KGantt.logic — branch coverage', () => {
	it('initializes with tasks and date range options', () => {
		const dp = new CFlatClientDataProvider({
			data: [
				{ id: 1, title: 'Task 1', start: '2026-01-01', end: '2026-01-05', progress: 50 },
				{ id: 2, title: 'Task 2', start: '2026-01-03', end: '2026-01-10', progress: 100 },
			],
		})
		const logic = useKGanttLogic({
			dataProvider: dp,
			mode: 'date',
			tasks: [
				{ id: 1, title: 'Task 1', startDate: '2026-01-01', endDate: '2026-01-05', color: '#ff0000' },
				{ id: 2, title: 'Task 2', startDate: '2026-01-03', endDate: '2026-01-10' },
			],
		} as any)
		expect(logic).toBeDefined()
		expect(logic.globalDateRange.value).toBeDefined()
		expect(logic.totalDuration.value).toBeGreaterThan(0)
		expect(logic.getTaskStyle({ id: 1, title: 'Task 1', startDate: '2026-01-01', endDate: '2026-01-05' })).toBeDefined()
		expect(logic.moveTime(86400000, '2026-01-01', '2026-01-10')).toBeDefined()
		expect(logic.zoom(0.5, '2026-01-01', '2026-01-10')).toBeDefined()

		const numLogic = useKGanttLogic({
			dataProvider: dp,
			mode: 'number',
			startingPoint: 0,
			endingPoint: 100,
			tasks: [{ id: 1, title: 'N1', startDate: 10, endDate: 50 }],
		} as any)
		expect(numLogic.moveTime(10, 0, 100)).toEqual({ startingPoint: 10, endingPoint: 110 })
		expect(numLogic.zoom(0.5, 0, 100)).toBeDefined()
	})
})
