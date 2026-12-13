import { computed, type Ref } from 'vue'
import { cleanNumber, readChartField } from '../composables/chartUtils'
import { parseValue, type IChartAxesContext } from '../composables/useChartAxes'
import type { TXAxisType } from './canvasDrawHelpers'
import type { TChartRecord } from '../types/chart'

export interface ISortedSeriesPoint<T = TChartRecord> {
	item: T
	index: number
	xVal: number
	yVal: number
}

export interface IXYSeriesOptions<T = TChartRecord> {
	items: Ref<T[]>
	xField: Ref<string>
	yField: Ref<string>
	seriesField: Ref<string>
}

/**
 * Shared reactive XY series classifier, sorter, and coordinate resolver
 * used by KLineChart and KAreaChart.
 */
export function useXYSeriesData<T = TChartRecord>(opts: IXYSeriesOptions<T>) {
	const xAxisType = computed<TXAxisType>(() => {
		const list = opts.items.value
		if (!list.length) return 'linear'
		const field = opts.xField.value
		const sampleRow = list.find(r => {
			const val = readChartField(r, field)
			return val !== undefined && val !== null
		})
		const sample = readChartField(sampleRow, field)
		if (sample === undefined || sample === null) return 'linear'
		if (typeof sample === 'number') return 'linear'
		if (typeof sample === 'string') {
			const cleaned = cleanNumber(sample, NaN)
			if (Number.isFinite(cleaned)) return 'linear'
			const parsed = Date.parse(sample)
			if (!isNaN(parsed) && !/^\d+$/.test(sample.trim()) && /[-/T:]|[A-Za-z]/.test(sample)) return 'datetime'
			return 'category'
		}
		return 'linear'
	})

	const isAllMidnight = computed(() => {
		const list = opts.items.value
		if (xAxisType.value !== 'datetime' || !list.length) return false
		const checkCount = Math.min(list.length, 100)
		const field = opts.xField.value
		for (let i = 0; i < checkCount; i++) {
			const ts = parseValue(readChartField(list[i], field))
			const d = new Date(ts)
			if (d.getHours() !== 0 || d.getMinutes() !== 0) return false
		}
		return true
	})

	const categoryList = computed(() => {
		if (xAxisType.value !== 'category') return []
		const seen = new Set<string>()
		const list: string[] = []
		const field = opts.xField.value
		for (const item of opts.items.value) {
			const val = String(readChartField(item, field) ?? '')
			if (!seen.has(val)) {
				seen.add(val)
				list.push(val)
			}
		}
		return list
	})

	const categoryIndexMap = computed(() => {
		const map: Record<string, number> = {}
		categoryList.value.forEach((cat, i) => { map[cat] = i })
		return map
	})

	const resolveX = (item: T | null | undefined, index = 0): number => {
		if (!item) return index
		const raw = readChartField(item, opts.xField.value)
		if (xAxisType.value === 'category') return categoryIndexMap.value[String(raw)] ?? index
		return parseValue(raw, index)
	}

	const seriesMap = computed(() => {
		const map = new Map<string, T[]>()
		const field = opts.seriesField.value
		for (const item of opts.items.value) {
			const key = String(readChartField(item, field) ?? 'default')
			if (!map.has(key)) map.set(key, [])
			map.get(key)!.push(item)
		}
		return map
	})

	const sortedSeriesMap = computed(() => {
		const map = new Map<string, ISortedSeriesPoint<T>[]>()
		const itemIndexMap = new Map<T, number>()
		const list = opts.items.value
		for (let i = 0; i < list.length; i++) {
			itemIndexMap.set(list[i], i)
		}

		const yField = opts.yField.value
		for (const [key, seriesItems] of seriesMap.value) {
			const enriched = seriesItems.map((item, idx) => ({
				item,
				index: itemIndexMap.get(item) ?? idx,
				xVal: resolveX(item, idx),
				yVal: cleanNumber(readChartField(item, yField))
			})).sort((a, b) => a.xVal - b.xVal)
			map.set(key, enriched)
		}
		return map
	})

	return {
		xAxisType,
		isAllMidnight,
		categoryList,
		categoryIndexMap,
		resolveX,
		seriesMap,
		sortedSeriesMap
	}
}

export function drawLineSeries<T = TChartRecord>(
	c: CanvasRenderingContext2D,
	data: ISortedSeriesPoint<T>[],
	axes: IChartAxesContext,
	yField: string,
	color: string,
	progress: number,
	currentHoveredIdx: number
): void {
	if (!data.length) return
	const drawCount = Math.max(1, Math.floor(data.length * progress))

	c.save()
	c.strokeStyle = color
	c.lineWidth = 2.5
	c.lineJoin = 'round'
	c.lineCap = 'round'
	c.beginPath()
	for (let i = 0; i < drawCount; i++) {
		const pt = data[i]
		const x = axes.toX(pt.xVal)
		const y = axes.toY(parseValue(readChartField(pt.item, yField)))
		if (i === 0) c.moveTo(x, y)
		else c.lineTo(x, y)
	}
	c.stroke()

	for (let i = 0; i < drawCount; i++) {
		const pt = data[i]
		const x = axes.toX(pt.xVal)
		const y = axes.toY(parseValue(readChartField(pt.item, yField)))
		const isHovered = currentHoveredIdx !== -1 && pt.index === currentHoveredIdx
		c.beginPath()
		c.arc(x, y, isHovered ? 5 : 3, 0, Math.PI * 2)
		c.fillStyle = isHovered ? '#fff' : color
		c.strokeStyle = color
		c.lineWidth = 2
		c.fill()
		c.stroke()
	}
	c.restore()
}

export function drawAreaSeries<T = TChartRecord>(
	c: CanvasRenderingContext2D,
	seriesItems: ISortedSeriesPoint<T>[],
	axes: IChartAxesContext,
	toStackedY: (val: number) => number,
	color: string,
	progress: number,
	stacked: boolean,
	currentBaseline: Map<number, number>
): void {
	const drawCount = Math.max(1, Math.floor(seriesItems.length * progress))
	const pts = seriesItems.slice(0, drawCount)

	c.save()
	c.beginPath()

	if (stacked) {
		const topPoints: Array<{ x: number; y: number }> = []
		const bottomPoints: Array<{ x: number; y: number }> = []

		for (const pt of pts) {
			const x = axes.toX(pt.xVal)
			const base = currentBaseline.get(pt.xVal) || 0
			const safeVal = Math.max(0, pt.yVal)
			const top = base + safeVal
			topPoints.push({ x, y: toStackedY(top) })
			bottomPoints.push({ x, y: toStackedY(base) })
			currentBaseline.set(pt.xVal, top)
		}

		topPoints.forEach((pt, i) => {
			if (i === 0) c.moveTo(pt.x, pt.y)
			else c.lineTo(pt.x, pt.y)
		})
		for (let i = bottomPoints.length - 1; i >= 0; i--) {
			c.lineTo(bottomPoints[i].x, bottomPoints[i].y)
		}
		c.closePath()
		c.fillStyle = color + '44'
		c.fill()

		c.beginPath()
		topPoints.forEach((pt, i) => {
			if (i === 0) c.moveTo(pt.x, pt.y)
			else c.lineTo(pt.x, pt.y)
		})
		c.strokeStyle = color
		c.lineWidth = 2
		c.stroke()
	} else {
		pts.forEach((pt, i) => {
			const x = axes.toX(pt.xVal)
			const y = toStackedY(pt.yVal)
			if (i === 0) c.moveTo(x, y)
			else c.lineTo(x, y)
		})

		if (pts.length > 0) {
			const lastX = axes.toX(pts[pts.length - 1].xVal)
			const firstX = axes.toX(pts[0].xVal)
			const baselineY = axes.plotTop + axes.plotHeight.value
			c.lineTo(lastX, baselineY)
			c.lineTo(firstX, baselineY)
			c.closePath()
		}
		c.fillStyle = color + '33'
		c.fill()

		c.beginPath()
		pts.forEach((pt, i) => {
			const x = axes.toX(pt.xVal)
			const y = toStackedY(pt.yVal)
			if (i === 0) c.moveTo(x, y)
			else c.lineTo(x, y)
		})
		c.strokeStyle = color
		c.lineWidth = 2
		c.lineJoin = 'round'
		c.stroke()
	}

	c.restore()
}

