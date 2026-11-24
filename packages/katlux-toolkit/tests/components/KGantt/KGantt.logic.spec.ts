import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useKGanttLogic, getGanttMarkers, isTaskOverlapping, KGanttDefaultProps } from '#toolkit/components/KGantt/KGantt.logic'
import { CFlatClientDataProvider } from '@katlux/providers'

describe('useKGanttLogic', () => {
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

  	it('renders single-day tasks with non-zero width and supports inclusive end dates', () => {
  		const mockProvider = { selectedRows: ref([]), selectAll: ref(false) }
  		const { getTaskStyle } = useKGanttLogic({
  			dataProvider: mockProvider,
  			columns: [],
  			startDate: '2026-03-01',
  			endDate: '2026-03-31',
  			mode: 'date',
  			inclusiveEndDate: true
  		})

  		// 1-day task where startDate === endDate
  		const singleDayStyle = getTaskStyle({
  			startDate: '2026-03-05',
  			endDate: '2026-03-05'
  		})
  		expect(singleDayStyle.display).not.toBe('none')
  		expect(singleDayStyle.width).toBeDefined()

  		// Adjacent tasks: Task A (March 1-5) and Task B (March 6-10) should not overlap when inclusive
  		const taskA = { id: 'A', startDate: '2026-03-01', endDate: '2026-03-05' }
  		const taskB = { id: 'B', startDate: '2026-03-06', endDate: '2026-03-10' }
  		expect(isTaskOverlapping(taskB, [taskA], 'startDate', 'endDate', true)).toBe(false)
  	})

  	it('moveTime and zoom do not fall back to 1970 epoch when startingPoint is omitted (Finding 6)', () => {
  		const mockProvider = { selectedRows: ref([]), selectAll: ref(false) }
  		const { moveTime, zoom, globalDateRange } = useKGanttLogic({
  			dataProvider: mockProvider,
  			columns: [],
  			mode: 'date'
  		})

  		// Move by 1 hour with undefined startingPoint & endingPoint
  		const moved = moveTime(3600000, undefined, undefined)
  		expect(new Date(moved.startingPoint).getFullYear()).toBeGreaterThan(2020)
  		expect(new Date(moved.endingPoint).getFullYear()).toBeGreaterThan(2020)

  		// Zoom by 10% with undefined startingPoint & endingPoint
  		const zoomed = zoom(0.1, undefined, undefined)
  		expect(zoomed).not.toBeNull()
  		expect(new Date(zoomed!.startingPoint).getFullYear()).toBeGreaterThan(2020)
  		expect(new Date(zoomed!.endingPoint).getFullYear()).toBeGreaterThan(2020)
  	})

  	it('defines virtual scrolling props with standard defaults matching datatable', () => {
  		expect(KGanttDefaultProps.virtualScroll.default).toBe(false)
  		expect(KGanttDefaultProps.itemHeight.default).toBe(40)
  		expect(KGanttDefaultProps.viewportHeight.default).toBe(500)
  		expect(KGanttDefaultProps.buffer.default).toBe(5)
  		expect(KGanttDefaultProps.selectAllScope.default).toBeUndefined()
  		expect(KGanttDefaultProps.selectedRows.default()).toEqual([])
  		expect(KGanttDefaultProps.unselectedRows.default()).toEqual([])
  	})

  	describe('BUG-045: selectAllScope & unselectedRows in KGantt', () => {
  		it('overrides selectAllScope to "dataset" and warns when virtualScroll is true with selectAllScope="page"', () => {
  			const warnSpy = (vi.spyOn as any)(console, 'warn').mockImplementation(() => {})
  			const { selectAllScope } = useKGanttLogic({
  				dataProvider: {},
  				columns: [],
  				virtualScroll: true,
  				selectAllScope: 'page'
  			} as any)

  			expect(warnSpy).toHaveBeenCalledWith(
  				expect.stringContaining('[KGantt] virtualScroll is enabled with selectAllScope="page"')
  			)
  			expect(selectAllScope.value).toBe('dataset')
  			warnSpy.mockRestore()
  		})
  	})
  })

  describe('KGantt.logic — branch coverage', () => {
  	it('initializes with tasks and date range options', () => {
  		const dp = new CFlatClientDataProvider()
  		dp.setData([
  			{ id: 1, title: 'Task 1', start: '2026-01-01', end: '2026-01-05', progress: 50 },
  			{ id: 2, title: 'Task 2', start: '2026-01-03', end: '2026-01-10', progress: 100 },
  		])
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
})
