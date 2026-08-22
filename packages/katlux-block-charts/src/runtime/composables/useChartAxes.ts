import { computed, type Ref, type ComputedRef } from 'vue'

export type TScaleMode = 'linear' | 'logarithmic' | 'time'

export interface IChartAxesOptions {
	items: Ref<any[]>
	xField: Ref<string>
	yField: Ref<string>
	width: Ref<number>
	height: Ref<number>
	scale: Ref<number>
	panOffset: Ref<{ x: number; y: number }>
	padding?: { top: number; right: number; bottom: number; left: number }
	scaleMode?: TScaleMode
	xValueGetter?: (item: any, index: number) => number
}

export interface IChartAxesContext {
	xMin: ComputedRef<number>
	xMax: ComputedRef<number>
	yMin: ComputedRef<number>
	yMax: ComputedRef<number>
	plotLeft: number
	plotTop: number
	plotWidth: ComputedRef<number>
	plotHeight: ComputedRef<number>
	toX: (value: number) => number
	toY: (value: number) => number
	fromX: (px: number) => number
}

/**
 * Robustly parses a value into a number.
 * Handles: numbers, numeric strings, ISO date strings, and falls back to array index for unparseable category strings.
 */
export function parseValue(val: any, fallbackIndex?: number): number {
	if (val === null || val === undefined) return fallbackIndex ?? 0
	if (typeof val === 'number') return isNaN(val) ? (fallbackIndex ?? 0) : val
	const n = Number(val)
	if (!isNaN(n)) return n
	if (typeof val === 'string') {
		const d = Date.parse(val)
		if (!isNaN(d)) return d
	}
	return fallbackIndex ?? 0
}

export function useChartAxes(opts: IChartAxesOptions): IChartAxesContext {
	const pad = opts.padding ?? { top: 20, right: 20, bottom: 40, left: 55 }

	const plotLeft = pad.left
	const plotTop = pad.top

	const plotWidth = computed(() => Math.max(0, opts.width.value - pad.left - pad.right))
	const plotHeight = computed(() => Math.max(0, opts.height.value - pad.top - pad.bottom))

	const getXVal = (r: any, i: number) => {
		if (opts.xValueGetter) return opts.xValueGetter(r, i)
		return parseValue(r[opts.xField.value], i)
	}

	// Domain extents from data
	const rawXMin = computed(() => {
		const vals = opts.items.value.map((r, i) => getXVal(r, i))
		return vals.length ? Math.min(...vals) : 0
	})
	const rawXMax = computed(() => {
		const vals = opts.items.value.map((r, i) => getXVal(r, i))
		return vals.length ? Math.max(...vals) : 1
	})
	const yMin = computed(() => {
		const vals = opts.items.value.map((r, i) => parseValue(r[opts.yField.value], i))
		return vals.length ? Math.min(...vals) : 0
	})
	const yMax = computed(() => {
		const vals = opts.items.value.map((r, i) => parseValue(r[opts.yField.value], i))
		return vals.length ? Math.max(...vals) : 1
	})

	// Apply zoom + pan to X domain
	// panOffset.x is in pixel-space; convert back to domain
	const xRange = computed(() => rawXMax.value - rawXMin.value)
	const visibleXRange = computed(() => xRange.value / opts.scale.value)

	const panOffsetDomain = computed(() => {
		const pxRange = plotWidth.value
		if (pxRange === 0) return 0
		return (opts.panOffset.value.x / pxRange) * xRange.value
	})

	const xMin = computed(() => rawXMin.value + panOffsetDomain.value)
	const xMax = computed(() => xMin.value + visibleXRange.value)

	const toX = (value: number): number => {
		const range = xMax.value - xMin.value
		if (range === 0) return plotLeft
		return plotLeft + ((value - xMin.value) / range) * plotWidth.value
	}

	const toY = (value: number): number => {
		const range = yMax.value - yMin.value
		if (range === 0) return plotTop + plotHeight.value
		return plotTop + plotHeight.value - ((value - yMin.value) / range) * plotHeight.value
	}

	const fromX = (px: number): number => {
		const range = xMax.value - xMin.value
		return xMin.value + ((px - plotLeft) / plotWidth.value) * range
	}

	return { xMin, xMax, yMin, yMax, plotLeft, plotTop, plotWidth, plotHeight, toX, toY, fromX }
}
