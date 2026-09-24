<template lang="pug">
.k-chart-wrapper(
	:class="{ 'k-chart--grabbing': isDragging, 'k-chart--pannable': canPan }"
	@wheel="onWheel"
	@mousedown="onMouseDown"
	@mousemove="onMouseMove"
	@mouseup="onMouseUp"
	@mouseleave="onMouseLeave"
)
	.k-chart-controls(v-if="zoomable")
		KButton(size="small" @click="zoomIn" title="Zoom In") +
		KButton(size="small" @click="zoomOut" title="Zoom Out") −
		KButton(size="small" @click="resetZoom" title="Reset Zoom") ↺
	.k-chart-inner(ref="containerRef")
		KLoader(:loading="isLoading" overlay)
		canvas(ref="canvasRef" v-show="!isLoading")
		svg.k-chart-svg(
			v-show="!isLoading"
			ref="svgRef"
			:width="width"
			:height="height"
		)
			defs
				clipPath(:id="'plot-clip-' + clipId")
					rect(
						:x="axes.plotLeft"
						:y="axes.plotTop"
						:width="axes.plotWidth.value"
						:height="axes.plotHeight.value"
					)
			g.k-chart-hits
			
			// Dynamic Interaction Layer
			g.k-chart-interaction(v-if="hoveredIndex !== -1" :clip-path="'url(#plot-clip-' + clipId + ')'")
				circle.k-chart-hit-proxy(
					v-for="(pt, i) in hoveredPoints"
					:key="i"
					:cx="pt.x"
					:cy="pt.y"
					:r="10"
					fill="transparent"
					@click="emit('click-point', pt.item, pt.index)"
				)
				circle(
					v-for="(pt, i) in hoveredPoints"
					:key="'v' + i"
					:cx="pt.x"
					:cy="pt.y"
					:r="5"
					:fill="pt.color"
					stroke="#fff"
					stroke-width="2"
					pointer-events="none"
				)
		.k-chart-tooltip(
			v-if="tooltipState.visible && !isLoading"
			:style="tooltipStyle"
		)
			slot(name="tooltip" :item="tooltipState.item" :index="tooltipState.index")
				span {{ tooltipState.content }}
</template>

<script lang="ts" setup>
import { ref, watch, computed, onMounted, nextTick, useId, isRef } from 'vue'
import { useChartCanvas } from '../../composables/useChartCanvas'
import { useChartSvg } from '../../composables/useChartSvg'
import { useChartData } from '../../composables/useChartData'
import { useChartAxes, parseValue } from '../../composables/useChartAxes'
import { useChartViewport } from '../../composables/useChartViewport'
import { useChartAnimation, easeOut } from '../../composables/useChartAnimation'
import { useChartExport } from '../../composables/useChartExport'
import { useChartHitTest } from '../../composables/useChartHitTest'
import { cleanNumber, safeMax } from '../../composables/chartUtils'

const clipId = useId()

const props = withDefaults(defineProps<{
	dataProvider?: any
	xField?: string
	yField?: string
	seriesField?: string
	animated?: boolean
	zoomable?: boolean
	wheelNavigation?: boolean
	maxZoom?: number
	stacked?: boolean
	colors?: string[]
	backgroundColor?: string
	showLegend?: boolean
	xAxisTitle?: string
	yAxisTitle?: string
}>(), {
	xField: 'x',
	yField: 'y',
	seriesField: 'series',
	animated: true,
	zoomable: true,
	wheelNavigation: true,
	maxZoom: 10,
	stacked: false,
	colors: () => ['#6366f1', '#22d3ee', '#f59e0b', '#10b981', '#f43f5e', '#a855f7'],
	backgroundColor: '#ffffff',
	showLegend: true,
	xAxisTitle: '',
	yAxisTitle: ''
})

const emit = defineEmits<{
	'click-point': [item: any, index: number]
	'hover-point': [item: any, index: number]
	'zoom-change': [scale: number]
	'pan-change': [offset: { x: number; y: number }]
}>()

const containerRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const svgRef = ref<SVGSVGElement | null>(null)

const { ctx, width, height, resizeTick, clear, setupCanvas } = useChartCanvas()
const { hoveredIndex, tooltipState, showTooltip, hideTooltip, setHovered } = useChartSvg()
const dataRef = computed(() => props.dataProvider)
const { items, loading: dataLoading } = useChartData(dataRef)
const { progress, animate } = useChartAnimation()
const { exportPng, exportSvg: exportSvgFile } = useChartExport()

const isLoading = computed(() => {
	const dp = props.dataProvider as any
	if (!dp) return dataLoading.value
	const rawLoading = dp.loading !== undefined ? (isRef(dp.loading) ? dp.loading.value : (dp.loading?.value ?? dp.loading)) : false
	const rawInitial = dp.initialLoad !== undefined ? (isRef(dp.initialLoad) ? dp.initialLoad.value : (dp.initialLoad?.value ?? dp.initialLoad)) : false
	return Boolean(dataLoading.value || rawLoading || rawInitial)
})

const tooltipStyle = computed(() => ({
	left: `${tooltipState.value.x}px`,
	top: `${tooltipState.value.y}px`
}))

const maxZoomRef = computed(() => props.maxZoom)
const plotWidthRef = computed(() => Math.max(0, width.value - 75))
const plotLeftRef = computed(() => 55)
const zoomableRef = computed(() => props.zoomable)
const wheelNavRef = computed(() => props.wheelNavigation)

const viewport = useChartViewport({
	maxZoom: maxZoomRef,
	plotWidth: plotWidthRef,
	plotLeft: plotLeftRef,
	zoomable: zoomableRef,
	wheelNavigation: wheelNavRef
})
const { findNearestX } = useChartHitTest()

const {
	scale, panOffset, isDragging, canPan,
	zoomIn, zoomOut, resetZoom,
	onWheel, onMouseDown, onMouseMove: onViewportMouseMove, onMouseUp, onMouseLeave: onViewportMouseLeave
} = viewport

const xFieldRef = computed(() => props.xField)
const yFieldRef = computed(() => props.yField)

const xAxisType = computed<'datetime' | 'category' | 'linear'>(() => {
	if (!items.value.length) return 'linear'
	const sample = items.value.find(r => r?.[props.xField] !== undefined && r?.[props.xField] !== null)?.[props.xField]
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
	if (xAxisType.value !== 'datetime' || !items.value.length) return false
	const checkCount = Math.min(items.value.length, 100)
	for (let i = 0; i < checkCount; i++) {
		const ts = parseValue(items.value[i][props.xField])
		const d = new Date(ts)
		if (d.getHours() !== 0 || d.getMinutes() !== 0) return false
	}
	return true
})

const categoryList = computed(() => {
	if (xAxisType.value !== 'category') return []
	const seen = new Set<string>()
	const list: string[] = []
	for (const item of items.value) {
		const val = String(item[props.xField] ?? '')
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

const resolveX = (item: any, index: number = 0): number => {
	if (!item) return index
	const raw = item[props.xField]
	if (xAxisType.value === 'category') return categoryIndexMap.value[String(raw)] ?? index
	return parseValue(raw, index)
}

// Group items by series
const seriesMap = computed(() => {
	const map = new Map<string, any[]>()
	for (const item of items.value) {
		const key = String(item[props.seriesField] ?? 'default')
		if (!map.has(key)) map.set(key, [])
		map.get(key)!.push(item)
	}
	return map
})

// Pre-sort series items
const sortedSeriesMap = computed(() => {
	const map = new Map<string, Array<{ item: any; index: number; xVal: number; yVal: number }>>()
	const itemIndexMap = new Map<any, number>()
	for (let i = 0; i < items.value.length; i++) {
		itemIndexMap.set(items.value[i], i)
	}

	for (const [key, seriesItems] of seriesMap.value) {
		const enriched = seriesItems.map((item, idx) => ({
			item,
			index: itemIndexMap.get(item) ?? idx,
			xVal: resolveX(item, idx),
			yVal: cleanNumber(item[props.yField])
		})).sort((a, b) => a.xVal - b.xVal)
		map.set(key, enriched)
	}
	return map
})

// Calculate stacked Y extents when stacked=true
const stackedMaxY = computed(() => {
	if (!props.stacked) return 0
	const xTotals = new Map<number, number>()
	for (const [, seriesItems] of sortedSeriesMap.value) {
		for (const pt of seriesItems) {
			const current = xTotals.get(pt.xVal) || 0
			xTotals.set(pt.xVal, current + Math.max(0, pt.yVal))
		}
	}
	return safeMax(Array.from(xTotals.values()), 10)
})

const axes = useChartAxes({
	items,
	xField: xFieldRef,
	yField: yFieldRef,
	width,
	height,
	scale,
	panOffset,
	padding: { top: 20, right: 20, bottom: 40, left: 55 },
	xValueGetter: (r, i) => resolveX(r, i)
})

const effectiveYMax = computed(() => {
	return props.stacked ? Math.max(stackedMaxY.value, axes.yMax.value) : axes.yMax.value
})

const toStackedY = (val: number): number => {
	const yMin = props.stacked ? 0 : axes.yMin.value
	const yMax = effectiveYMax.value
	const range = yMax - yMin
	if (range === 0) return axes.plotTop + axes.plotHeight.value
	return axes.plotTop + axes.plotHeight.value - ((val - yMin) / range) * axes.plotHeight.value
}

const draw = () => {
	if (!ctx.value) return
	clear(props.backgroundColor)
	const c = ctx.value
	const p = props.animated ? easeOut(progress.value) : 1

	// Draw grid
	c.save()
	c.strokeStyle = 'rgba(100,100,120,0.1)'
	c.lineWidth = 1
	for (let i = 0; i <= 6; i++) {
		const y = axes.plotTop + (axes.plotHeight.value / 6) * i
		c.beginPath()
		c.moveTo(axes.plotLeft, y)
		c.lineTo(axes.plotLeft + axes.plotWidth.value, y)
		c.stroke()
	}
	for (let i = 0; i <= 6; i++) {
		const x = axes.plotLeft + (axes.plotWidth.value / 6) * i
		c.beginPath()
		c.moveTo(x, axes.plotTop)
		c.lineTo(x, axes.plotTop + axes.plotHeight.value)
		c.stroke()
	}
	c.restore()

	// Axes labels & lines
	c.save()
	c.fillStyle = 'rgba(150,150,170,0.8)'
	c.font = '11px system-ui, sans-serif'
	c.textAlign = 'right'
	for (let i = 0; i <= 5; i++) {
		const val = axes.yMin.value + (effectiveYMax.value - axes.yMin.value) * (i / 5)
		c.fillText(val.toFixed(1), axes.plotLeft - 8, toStackedY(val) + 4)
	}
	
	c.textAlign = 'center'
	if (xAxisType.value === 'category') {
		const count = categoryList.value.length
		if (count > 0) {
			const xSteps = Math.min(10, count - 1)
			const stepSize = xSteps > 0 ? (count - 1) / xSteps : 1
			for (let i = 0; i <= xSteps; i++) {
				const idx = Math.round(i * stepSize)
				const x = axes.toX(idx)
				const label = categoryList.value[idx] ?? ''
				c.fillText(label, x, axes.plotTop + axes.plotHeight.value + 16)
			}
		}
	} else {
		for (let i = 0; i <= 5; i++) {
			const val = axes.xMin.value + (axes.xMax.value - axes.xMin.value) * (i / 5)
			const x = axes.toX(val)
			let label: string
			if (xAxisType.value === 'datetime') {
				label = isAllMidnight.value
					? new Date(val).toLocaleDateString([], { month: 'short', day: 'numeric' })
					: new Date(val).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
			} else {
				label = val.toFixed(1)
			}
			c.fillText(label, x, axes.plotTop + axes.plotHeight.value + 16)
		}
	}

	c.strokeStyle = 'rgba(150,150,170,0.5)'
	c.beginPath()
	c.moveTo(axes.plotLeft, axes.plotTop + axes.plotHeight.value)
	c.lineTo(axes.plotLeft + axes.plotWidth.value, axes.plotTop + axes.plotHeight.value)
	c.stroke()
	c.beginPath()
	c.moveTo(axes.plotLeft, axes.plotTop)
	c.lineTo(axes.plotLeft, axes.plotTop + axes.plotHeight.value)
	c.stroke()

	if (props.xAxisTitle) {
		c.fillStyle = 'rgba(120,120,140,0.8)'
		c.textAlign = 'center'
		c.fillText(props.xAxisTitle, axes.plotLeft + axes.plotWidth.value / 2, axes.plotTop + axes.plotHeight.value + 34)
	}
	if (props.yAxisTitle) {
		c.save()
		c.fillStyle = 'rgba(120,120,140,0.8)'
		c.translate(axes.plotLeft - 40, axes.plotTop + axes.plotHeight.value / 2)
		c.rotate(-Math.PI / 2)
		c.textAlign = 'center'
		c.fillText(props.yAxisTitle, 0, 0)
		c.restore()
	}

	c.restore()

	// Clipping for plot area
	c.save()
	c.beginPath()
	c.rect(axes.plotLeft, axes.plotTop, axes.plotWidth.value, axes.plotHeight.value)
	c.clip()

	// Track baseline for stacked mode
	const currentBaseline = new Map<number, number>()

	let seriesIdx = 0
	for (const [, seriesItems] of sortedSeriesMap.value) {
		const color = props.colors[seriesIdx % props.colors.length]
		const drawCount = Math.max(1, Math.floor(seriesItems.length * p))
		const pts = seriesItems.slice(0, drawCount)

		c.save()
		c.beginPath()

		if (props.stacked) {
			// STACKED AREA: Fill between top line and previous series baseline
			const topPoints: Array<{ x: number; y: number }> = []
			const bottomPoints: Array<{ x: number; y: number }> = []

			for (const pt of pts) {
				const x = axes.toX(pt.xVal)
				const base = currentBaseline.get(pt.xVal) || 0
				const safeVal = Math.max(0, pt.yVal)
				const top = base + safeVal
				const yTop = toStackedY(top)
				const yBottom = toStackedY(base)

				topPoints.push({ x, y: yTop })
				bottomPoints.push({ x, y: yBottom })
				currentBaseline.set(pt.xVal, top)
			}

			// Trace top points forward
			topPoints.forEach((pt, i) => {
				if (i === 0) c.moveTo(pt.x, pt.y)
				else c.lineTo(pt.x, pt.y)
			})
			// Trace bottom points backward
			for (let i = bottomPoints.length - 1; i >= 0; i--) {
				c.lineTo(bottomPoints[i].x, bottomPoints[i].y)
			}
			c.closePath()
			c.fillStyle = color + '44'
			c.fill()

			// Stroke top line
			c.beginPath()
			topPoints.forEach((pt, i) => {
				if (i === 0) c.moveTo(pt.x, pt.y)
				else c.lineTo(pt.x, pt.y)
			})
			c.strokeStyle = color
			c.lineWidth = 2
			c.stroke()
		} else {
			// SIMPLE UNSTACKED AREA: Fill to baseline 0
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

			// Line stroke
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

		seriesIdx++
	}
	c.restore()

	if (props.showLegend) {
		drawLegend(c)
	}
}

const drawLegend = (c: CanvasRenderingContext2D) => {
	c.save()
	c.font = '11px system-ui, sans-serif'
	c.textAlign = 'left'
	c.textBaseline = 'middle'
	
	const keys = Array.from(seriesMap.value.keys())
	let xOffset = axes.plotLeft
	const yPos = axes.plotTop + axes.plotHeight.value + 28

	keys.forEach((key, i) => {
		const color = props.colors[i % props.colors.length]
		c.fillStyle = color
		c.fillRect(xOffset, yPos - 4, 10, 8)
		
		c.fillStyle = 'rgba(150,150,170,0.9)'
		const label = key === 'default' ? 'Series' : key
		c.fillText(label, xOffset + 15, yPos)
		xOffset += c.measureText(label).width + 35
	})
	c.restore()
}

// React to animation ticks without deep traversal
watch(progress, draw)
// React to viewport, scale, resizeTick, and stacked mode
watch([scale, panOffset, hoveredIndex, resizeTick, width, height, () => props.stacked], draw)
// React to data changes
watch(items, () => {
	if (props.animated) animate()
	else draw()
})
watch(scale, v => emit('zoom-change', v))
watch(() => [panOffset.value.x, panOffset.value.y], ([x, y]) => emit('pan-change', { x, y }))

watch(() => items.value.length, (newLen) => {
	if (hoveredIndex.value >= newLen) {
		setHovered(-1)
	}
})

// Points for all series at current X
const hoveredPoints = computed(() => {
	if (hoveredIndex.value === -1 || hoveredIndex.value >= items.value.length) return []
	const item = items.value[hoveredIndex.value]
	if (!item) return []
	const xVal = resolveX(item)
	const xPx = axes.toX(xVal)

	const pts: any[] = []
	let seriesIdx = 0
	let cumulativeBase = 0
	for (const [, seriesList] of sortedSeriesMap.value) {
		const found = seriesList.find(pt => pt.xVal === xVal)
		if (found) {
			const safeVal = Math.max(0, found.yVal)
			const top = props.stacked ? cumulativeBase + safeVal : found.yVal
			pts.push({
				x: xPx,
				y: toStackedY(top),
				color: props.colors[seriesIdx % props.colors.length],
				item: found.item,
				index: found.index
			})
			if (props.stacked) {
				cumulativeBase += safeVal
			}
		}
		seriesIdx++
	}
	return pts
})

onMounted(async () => {
	await nextTick()
	if (containerRef.value && canvasRef.value) {
		setupCanvas(canvasRef.value)
		if (props.animated) animate()
		else draw()
	}
})

const onMouseMove = (e: MouseEvent) => {
	onViewportMouseMove(e)
	if (isDragging.value) {
		setHovered(-1)
		hideTooltip()
		return
	}

	const rect = containerRef.value?.getBoundingClientRect()
	if (!rect) return

	const mouseX = e.clientX - rect.left
	const mouseY = e.clientY - rect.top

	if (
		mouseX < axes.plotLeft ||
		mouseX > axes.plotLeft + axes.plotWidth.value ||
		mouseY < axes.plotTop ||
		mouseY > axes.plotTop + axes.plotHeight.value
	) {
		setHovered(-1)
		hideTooltip()
		return
	}

	const nearest = findNearestX(items.value, mouseX, props.xField, axes, (r, i) => resolveX(r, i))
	if (nearest) {
		setHovered(nearest.index)
		emit('hover-point', nearest.item, nearest.index)
		const xPx = axes.toX(resolveX(nearest.item, nearest.index))
		const yPx = toStackedY(cleanNumber(nearest.item[props.yField]))
		showTooltip(
			xPx,
			yPx - 10,
			`${props.xField}: ${nearest.item[props.xField]} | ${props.yField}: ${nearest.item[props.yField]}`,
			nearest.item,
			nearest.index
		)
	} else {
		setHovered(-1)
		hideTooltip()
	}
}

const onMouseLeave = (e: MouseEvent) => {
	onViewportMouseLeave(e)
	setHovered(-1)
	hideTooltip()
}

defineExpose({
	zoomIn: viewport.zoomIn,
	zoomOut: viewport.zoomOut,
	resetZoom: viewport.resetZoom,
	exportPng: () => canvasRef.value && exportPng(canvasRef.value, 'area-chart.png'),
	exportSvg: () => svgRef.value && exportSvgFile(svgRef.value, 'area-chart.svg', canvasRef.value)
})
</script>

<style lang="scss" scoped>
.k-chart-wrapper {
	position: relative;
	user-select: none;
	cursor: default;

	&.k-chart--pannable {
		cursor: grab;
	}

	&.k-chart--grabbing {
		cursor: grabbing;
	}

	.k-chart-controls {
		position: absolute;
		top: 8px;
		right: 8px;
		z-index: 10;
		display: flex;
		gap: 4px;
	}

	.k-chart-inner {
		width: 100%;
		height: 400px;
		position: relative;

		canvas, .k-chart-svg {
			position: absolute;
			top: 0;
			left: 0;
			width: 100%;
			height: 100%;
			display: block;
		}

		.k-chart-svg {
			overflow: visible;
		}
	}

	.k-chart-svg {
		pointer-events: none;

		.k-chart-hit-proxy {
			pointer-events: all;
			cursor: pointer;
		}
	}

	.k-chart-tooltip {
		position: absolute;
		background: var(--bg-color-elevated, #1e1e2e);
		color: var(--text-color-primary, #cdd6f4);
		border: 1px solid var(--border-color-medium, #45475a);
		border-radius: 8px;
		padding: 6px 10px;
		font-size: 12px;
		pointer-events: none;
		z-index: 20;
		white-space: nowrap;
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
	}
}
</style>
