import { computed, isRef, ref, watch, type PropType } from 'vue'
import type { IKDatatableAction, IDataFilter } from '@katlux/providers'
import type { ITreeViewColumn } from '../KTreeView/KTreeView.logic'
import { useDataProvider } from '../../composables/useDataProvider'

/**
 * A single task (time block) assigned to a resource.
 * Resources can have multiple tasks displayed as bars on the timeline.
 */
export interface IGanttTask {
	id: string | number
	title: string
	startDate: Date | string | number
	endDate: Date | string | number
	color?: string
	appearance?: 'filled' | 'bordered' | 'dashed' | 'shaded'
	[key: string]: any
}

/**
 * A resource is a row in the Gantt chart (e.g., a person, machine, team).
 * It can optionally have child resources (nested) and has a `tasks` array
 * representing the work assigned to it.
 */
export interface IGanttResource {
	[key: string]: any
}

/**
 * Mapping configuration for where to find task fields in the resource data.
 */
export interface IGanttTaskMapping {
	/** Field on the resource that contains the tasks array (default: 'tasks') */
	tasksField?: string
	/** Field on each task for start date (default: 'startDate') */
	startDate?: string
	/** Field on each task for end date (default: 'endDate') */
	endDate?: string
	/** Field on each task for display color (default: 'color') */
	color?: string
	/** Field on each task for display title (default: 'title') */
	title?: string
	/** Field on each task for its type constraints (default: 'type') */
	taskTypeField?: string
	/** Field on each task for its visual appearance (default: 'appearance') */
	appearanceField?: string
}

export interface KGanttProps {
	dataProvider: any
	columns: ITreeViewColumn[]
	treeColumnIndex?: number
	bulkActions?: IKDatatableAction[]
	rowActions?: IKDatatableAction[]

	// Date range for the visible timeline. If not provided, defaults to ±15/+45 days
	startDate?: Date | string | number
	endDate?: Date | string | number
	/** @deprecated use startingPoint and endingPoint */
	startingPoint?: Date | string | number
	endingPoint?: Date | string | number

	// Field mapping for tasks
	taskMapping?: IGanttTaskMapping

	// Editable props
	editable?: boolean
	snapTo?: string
	resourceTypeField?: string
	taskTypeField?: string

	/** 'date' (Standard calendar) or 'numeric' (Plain numbers) */
	mode?: 'date' | 'numeric'

	/** When true in date mode, date-only string end dates span the full day (+24h) and single-day tasks remain visible */
	inclusiveEndDate?: boolean

	// Virtual scrolling props
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number

	// Selection props
	selectedRows?: any[]
	selectAll?: boolean
	selectAllScope?: 'page' | 'dataset'
	unselectedRows?: any[]
	filter?: IDataFilter | null
}

export const KGanttDefaultProps = {
	dataProvider: {
		type: Object,
		required: true,
	},
	columns: {
		type: Array,
		required: true,
	},
	treeColumnIndex: {
		type: Number,
		default: 0,
	},
	bulkActions: {
		type: Array,
		default: () => [],
	},
	rowActions: {
		type: Array,
		default: () => [],
	},
	startDate: {
		type: [Date, String, Number],
		default: null,
	},
	endDate: {
		type: [Date, String, Number],
		default: null,
	},
	startingPoint: {
		type: [Date, String, Number],
		default: null,
	},
	endingPoint: {
		type: [Date, String, Number],
		default: null,
	},
	taskMapping: {
		type: Object,
		default: (): IGanttTaskMapping => ({
			tasksField: 'tasks',
			startDate: 'startDate',
			endDate: 'endDate',
			color: 'color',
			title: 'title',
			taskTypeField: 'type',
			appearanceField: 'appearance',
		})
	},
	editable: {
		type: Boolean,
		default: false,
	},
	snapTo: {
		type: String,
		default: 'day', // '15m', '30m', 'hour', 'day', 'week'
	},
	resourceTypeField: {
		type: String,
		default: 'type',
	},
	taskTypeField: {
		type: String,
		default: 'type',
	},
	mode: {
		type: String,
		default: 'date', // 'date' | 'numeric'
	},
	inclusiveEndDate: {
		type: Boolean,
		default: true,
	},
	cellSlots: {
		type: Object,
		default: () => ({})
	},
	headerSlots: {
		type: Object,
		default: () => ({})
	},
	virtualScroll: {
		type: Boolean,
		default: false,
	},
	itemHeight: {
		type: Number,
		default: 40,
	},
	viewportHeight: {
		type: Number,
		default: 500,
	},
	buffer: {
		type: Number,
		default: 5,
	},
	selectedRows: {
		type: Array as PropType<any[]>,
		default: () => []
	},
	selectAll: {
		type: Boolean,
		default: false
	},
	selectAllScope: {
		type: String as PropType<'page' | 'dataset'>,
		default: undefined
	},
	unselectedRows: {
		type: Array as PropType<any[]>,
		default: () => []
	},
	filter: {
		type: null as any,
		default: undefined
	}
}

export function useKGanttLogic(props: KGanttProps) {
	// Stable reference timestamp initialized once at component setup, avoiding SSR hydration mismatch
	const baseNow = Date.now()

	const globalDateRange = computed(() => {
		const now = baseNow
		const msInDay = 24 * 60 * 60 * 1000

		const start = props.startingPoint !== null && props.startingPoint !== undefined ? props.startingPoint : props.startDate
		const end = props.endingPoint !== null && props.endingPoint !== undefined ? props.endingPoint : props.endDate

		return {
			start: (start !== null && start !== undefined) ? new Date(start).getTime() : now - (15 * msInDay),
			end: (end !== null && end !== undefined) ? new Date(end).getTime() : now + (45 * msInDay)
		}
	})

	const totalDuration = computed(() => {
		return globalDateRange.value.end - globalDateRange.value.start
	})

	const resolvedMapping = computed(() => ({
		tasksField: 'tasks',
		startDate: 'startDate',
		endDate: 'endDate',
		color: 'color',
		title: 'title',
		taskTypeField: 'type',
		appearanceField: 'appearance',
		...(props.taskMapping || {})
	}))

	const getTasksForRow = (row: any): IGanttTask[] => {
		if (!row) return []
		const field = resolvedMapping.value.tasksField || 'tasks'
		return (row[field] as IGanttTask[]) || []
	}

	const getTaskStyle = (task: any) => {
		const m = resolvedMapping.value
		const isDate = props.mode === 'date'
		const rawStart = task[m.startDate!]
		const rawEnd = task[m.endDate!]
		const startMs = isDate ? new Date(rawStart).getTime() : Number(rawStart)
		let endMs = isDate ? new Date(rawEnd).getTime() : Number(rawEnd)

		const isDateOnly = typeof rawEnd === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawEnd)
		const inclusive = props.inclusiveEndDate !== false
		if (isDate && inclusive && (isDateOnly || endMs === startMs)) {
			endMs += 24 * 60 * 60 * 1000
		}

		const rangeStart = globalDateRange.value.start
		const totalMs = totalDuration.value

		if (totalMs <= 0) return { display: 'none' }

		let leftPct = ((startMs - rangeStart) / totalMs) * 100
		let widthPct = ((endMs - startMs) / totalMs) * 100

		if (leftPct < 0) { widthPct += leftPct; leftPct = 0 }
		if (leftPct + widthPct > 100) { widthPct = 100 - leftPct }
		if (widthPct <= 0 || leftPct >= 100) return { display: 'none' }

		return {
			left: `${leftPct}%`,
			width: `calc(${widthPct}% - 1px)`,
			'--task-color': task[m.color!] || 'var(--primary-color, #3b82f6)'
		}
	}

	/**
	 * Moves the timeline by a given amount.
	 * @param delta - Amount to move (ms for date mode, units for numeric)
	 */
	const moveTime = (delta: number, startingPoint: any, endingPoint: any) => {
		const isDate = props.mode === 'date'
		const currentStart = (startingPoint !== null && startingPoint !== undefined)
			? (isDate ? new Date(startingPoint).getTime() : Number(startingPoint))
			: globalDateRange.value.start
		const currentEnd = (endingPoint !== null && endingPoint !== undefined)
			? (isDate ? new Date(endingPoint).getTime() : Number(endingPoint))
			: globalDateRange.value.end

		if (isDate) {
			const newStart = new Date(currentStart + delta).toISOString()
			const newEnd = new Date(currentEnd + delta).toISOString()
			return { startingPoint: newStart, endingPoint: newEnd }
		} else {
			const newStart = currentStart + delta
			const newEnd = currentEnd + delta
			return { startingPoint: newStart, endingPoint: newEnd }
		}
	}

	/**
	 * Zooms the timeline by a given factor.
	 */
	const zoom = (factor: number, startingPoint: any, endingPoint: any) => {
		const isDate = props.mode === 'date'
		const start = (startingPoint !== null && startingPoint !== undefined)
			? (isDate ? new Date(startingPoint).getTime() : Number(startingPoint))
			: globalDateRange.value.start
		const end = (endingPoint !== null && endingPoint !== undefined)
			? (isDate ? new Date(endingPoint).getTime() : Number(endingPoint))
			: globalDateRange.value.end
		const duration = end - start

		const change = duration * factor
		const newStart = start + change
		const newEnd = end - change
		const newDuration = newEnd - newStart

		const minDuration = isDate ? 1000 : 1 // 1 sec or 1 unit
		const maxDuration = isDate ? 10 * 365 * 24 * 60 * 60 * 1000 : 1000000

		if (factor > 0 && newDuration < minDuration) return null
		if (factor < 0 && newDuration > maxDuration) return null

		if (isDate) {
			return {
				startingPoint: new Date(newStart).toISOString(),
				endingPoint: newEnd > 0 ? new Date(newEnd).toISOString() : new Date(0).toISOString()
			}
		} else {
			return {
				startingPoint: newStart,
				endingPoint: newEnd
			}
		}
	}

	const selectedRows = ref(props.selectedRows || [])
	const selectAll = ref(props.selectAll || false)
	const unselectedRows = ref(props.unselectedRows || [])

	const rawScope = isRef(props.selectAllScope) ? (props.selectAllScope as any).value : props.selectAllScope
	if (props.virtualScroll && rawScope === 'page') {
		console.warn('[KGantt] virtualScroll is enabled with selectAllScope="page". Overriding selectAllScope to "dataset" because page-scoped selection is incompatible with virtual scrolling.')
	}

	const selectAllScope = computed<'page' | 'dataset'>(() => {
		if (props.virtualScroll) {
			return 'dataset'
		}
		return props.selectAllScope || 'page'
	})

	watch(() => props.selectedRows, (val) => {
		if (val !== undefined && val !== selectedRows.value) {
			selectedRows.value = val
		}
	})

	watch(() => props.selectAll, (val) => {
		if (val !== undefined && val !== selectAll.value) {
			selectAll.value = val
		}
	})

	watch(() => props.unselectedRows, (val) => {
		if (val !== undefined && val !== unselectedRows.value) {
			unselectedRows.value = val
		}
	})

	return {
		globalDateRange,
		totalDuration,
		resolvedMapping,
		getTasksForRow,
		getTaskStyle,
		moveTime,
		zoom,
		selectedRows,
		selectAll,
		selectAllScope,
		unselectedRows
	}
}

export interface IGanttMarker {
	label: string
	position: number // percent 0-100
}

/**
 * Generates ruler/grid markers based on a range.
 * Supports both Date objects/timestamps and raw numbers.
 */
export function getGanttMarkers(start: number, end: number, mode: 'date' | 'numeric' = 'date'): IGanttMarker[] {
	const duration = end - start
	if (duration <= 0) return []

	const result: IGanttMarker[] = []

	if (mode === 'numeric') {
		// Numeric mode: Divide into ~10-15 tidy steps
		const idealSteps = 10
		let stepSize = duration / idealSteps

		// Round to nearest power of 10 or 5-multiple
		const magnitude = Math.pow(10, Math.floor(Math.log10(stepSize)))
		const normalized = stepSize / magnitude
		if (normalized < 1.5) stepSize = magnitude
		else if (normalized < 3) stepSize = 2 * magnitude
		else if (normalized < 7) stepSize = 5 * magnitude
		else stepSize = 10 * magnitude

		let current = Math.ceil(start / stepSize) * stepSize
		while (current < end) {
			result.push({
				label: current.toString(),
				position: ((current - start) / duration) * 100
			})
			current += stepSize
		}
		return result
	}

	// Date mode: Calendar units
	const durationDays = duration / (1000 * 60 * 60 * 24)
	const durationHours = duration / (1000 * 60 * 60)
	const durationMinutes = duration / (1000 * 60)

	const d = new Date(start)
	let stepUnit: 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' = 'month'

	if (durationMinutes <= 2) {
		stepUnit = 'second'
		d.setMilliseconds(0)
	} else if (durationHours <= 1) {
		stepUnit = 'minute'
		d.setSeconds(0, 0)
	} else if (durationDays <= 1) {
		stepUnit = 'hour'
		d.setMinutes(0, 0, 0)
	} else if (durationDays <= 31) {
		stepUnit = 'day'
		d.setHours(0, 0, 0, 0)
	} else if (durationDays <= 180) {
		stepUnit = 'week'
		d.setHours(0, 0, 0, 0)
		d.setDate(d.getDate() - d.getDay())
	} else {
		stepUnit = 'month'
		d.setHours(0, 0, 0, 0)
		d.setDate(1)
	}

	while (d.getTime() < end) {
		const pct = ((d.getTime() - start) / duration) * 100
		if (pct >= 0 && pct <= 100) {
			let label = ''
			const options: Intl.DateTimeFormatOptions = {}

			if (stepUnit === 'second') {
				label = d.toLocaleTimeString('en', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
			} else if (stepUnit === 'minute') {
				label = d.toLocaleTimeString('en', { hour12: false, hour: '2-digit', minute: '2-digit' })
			} else if (stepUnit === 'hour') {
				label = d.toLocaleTimeString('en', { hour12: false, hour: '2-digit', minute: '2-digit' })
			} else if (stepUnit === 'day' || stepUnit === 'week') {
				label = d.toLocaleDateString('en', { month: 'short', day: 'numeric' })
			} else {
				label = d.toLocaleDateString('en', { month: 'short', year: '2-digit' })
			}

			result.push({ label, position: pct })
		}

		// Increment
		if (stepUnit === 'second') d.setSeconds(d.getSeconds() + 1)
		else if (stepUnit === 'minute') d.setMinutes(d.getMinutes() + 1)
		else if (stepUnit === 'hour') d.setHours(d.getHours() + 1)
		else if (stepUnit === 'day') d.setDate(d.getDate() + 1)
		else if (stepUnit === 'week') d.setDate(d.getDate() + 7)
		else d.setMonth(d.getMonth() + 1)

		// Safety break to prevent infinite loops if something goes wrong with Date
		if (result.length > 1000) break
	}

	return result
}

/**
 * Calculates the minimum width of the Gantt timeline based on markers and min marker width.
 */
export function calculateGanttMinWidth(startMs: number, endMs: number, minMarkerWidth: number = 80, mode: 'date' | 'numeric' = 'date'): string {
	const markers = getGanttMarkers(startMs, endMs, mode)
	if (markers.length <= 1) return '100%'
	// The total width should be at least (markers.length) * minMarkerWidth
	const minWidthPx = (markers.length) * minMarkerWidth
	return `${minWidthPx}px`
}

export function getSnapMs(snapTo: string): number {
	const min = 60 * 1000
	const hr = 60 * min
	const day = 24 * hr
	switch (snapTo) {
		case 'second': return 1000
		case 'minute': return min
		case '15m': return 15 * min
		case '30m': return 30 * min
		case 'hour': return hr
		case 'day': return day
		case 'week': return 7 * day
		case 'none': return 0.001
		default: return 1
	}
}

export function isTaskOverlapping(
	task: any,
	tasks: any[],
	startDateField: string,
	endDateField: string,
	inclusiveEndDate: boolean = false
): boolean {
	const isDateOnly = (val: any) => typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)
	const getMs = (val: any, isEnd: boolean) => {
		const ms = new Date(val).getTime()
		if (inclusiveEndDate && isEnd && isDateOnly(val)) {
			return ms + 24 * 60 * 60 * 1000
		}
		return ms
	}
	const tStart = getMs(task[startDateField], false)
	const tEnd = getMs(task[endDateField], true)

	return tasks.some(other => {
		if (other.id === task.id) return false
		const oStart = getMs(other[startDateField], false)
		const oEnd = getMs(other[endDateField], true)
		return tStart < oEnd && tEnd > oStart // Strict overlap
	})
}
