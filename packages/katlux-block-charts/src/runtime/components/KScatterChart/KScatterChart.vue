<template lang="pug">
.k-chart-wrapper(
	:class="{ 'k-chart--grabbing': isDragging, 'k-chart--pannable': canPan }"
	:data-zoom-scale="scale.toFixed(2)"
	:data-pan-x="panOffset.x.toFixed(2)"
	:data-wheel-navigation="String(props.wheelNavigation)"
	:data-point-count="items.length"
	@wheel="onWheel"
	@mousedown="onMouseDown"
	@mousemove="onMouseMove"
	@mouseup="onMouseUp"
	@mouseleave="onMouseLeave"
)
	.k-chart-controls(v-if="zoomable && !dataError")
		KButton(size="small" @click="zoomIn" title="Zoom In") +
		KButton(size="small" @click="zoomOut" title="Zoom Out") −
		KButton(size="small" @click="resetZoom" title="Reset") ↺
	.k-chart-inner(ref="containerRef")
		KLoader(:loading="isLoading" overlay)
		.k-chart-error(v-if="!isLoading && dataError" role="alert")
			slot(name="error" :error="dataError" :reload="reload")
				.k-chart-error-state
					KIcon(iconname="warning" :width="18" :height="18")
					span.k-chart-error-message {{ dataError }}
					KButton(size="small" type="light" @click="reload") {{ t('Retry') }}
		canvas(ref="canvasRef" v-show="!isLoading && !dataError")
		svg.k-chart-svg(v-show="!isLoading && !dataError" ref="svgRef" :width="width" :height="height")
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
			g.k-chart-interaction(v-if="hoveredIndex !== -1 && !isLoading && hoveredPoint" :clip-path="'url(#plot-clip-' + clipId + ')'")
				circle.k-chart-hit-proxy(
					:cx="hoveredPoint.x"
					:cy="hoveredPoint.y"
					:r="20"
					fill="transparent"
					@click="emit('click-point', hoveredPoint.item, hoveredPoint.index)"
				)
				circle(
					:cx="hoveredPoint.x"
					:cy="hoveredPoint.y"
					:r="hoveredPoint.r + 3"
					fill="transparent"
					:stroke="hoveredPoint.color"
					stroke-width="2"
					pointer-events="none"
				)
		.k-chart-tooltip(v-if="tooltipState.visible && !isLoading && !dataError" :style="tooltipStyle")
			slot(name="tooltip" :item="tooltipState.item" :index="tooltipState.index")
				span {{ tooltipState.content }}
</template>

<script lang="ts" setup>
import { ref, watch, computed, onMounted, nextTick, useId } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useChartCanvas } from '../../composables/useChartCanvas'
import { useChartSvg } from '../../composables/useChartSvg'
import { useChartData } from '../../composables/useChartData'
import { useChartAxes, parseValue } from '../../composables/useChartAxes'
import { useChartViewport } from '../../composables/useChartViewport'
import { useChartAnimation, easeOut } from '../../composables/useChartAnimation'
import { useChartExport } from '../../composables/useChartExport'
import { useChartHitTest } from '../../composables/useChartHitTest'
import { cleanNumber, safeMax } from '../../composables/chartUtils'
import { isChartProviderLoading } from '../../utils/canvasDrawHelpers'
import type { TChartDataProviderInput, TChartRecord } from '../../../../types'

const clipId = useId()

const props = withDefaults(defineProps<{
	dataProvider?: TChartDataProviderInput
	fetchAll?: boolean
	xField?: string
	yField?: string
	seriesField?: string
	sizeField?: string
	labelField?: string
	animated?: boolean
	zoomable?: boolean
	wheelNavigation?: boolean
	maxZoom?: number
	colors?: string[]
	backgroundColor?: string
	showLegend?: boolean
	xAxisTitle?: string
	yAxisTitle?: string
}>(), {
	fetchAll: true,
	xField: 'x',
	yField: 'y',
	seriesField: 'series',
	sizeField: 'size',
	labelField: 'label',
	animated: true,
	zoomable: true,
	wheelNavigation: true,
	maxZoom: 20,
	colors: () => ['#6366f1', '#22d3ee', '#f59e0b', '#10b981', '#f43f5e', '#a855f7', '#14b8a6', '#fb923c'],
	backgroundColor: '#ffffff',
	showLegend: true,
	xAxisTitle: '',
	yAxisTitle: ''
})

const emit = defineEmits<{
	'click-point': [item: TChartRecord, index: number]
	'hover-point': [item: TChartRecord, index: number]
	'zoom-change': [scale: number]
	'pan-change': [offset: { x: number; y: number }]
	'error': [error: string | null]
}>()

const { t } = useKatluxI18n()

const containerRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const svgRef = ref<SVGSVGElement | null>(null)

const { ctx, width, height, resizeTick, clear, setupCanvas } = useChartCanvas()
const { hoveredIndex, tooltipState, showTooltip, hideTooltip, setHovered } = useChartSvg()
const dataRef = computed(() => props.dataProvider)
const { items, loading: dataLoading, error: dataError, reload } = useChartData(dataRef, {
	fetchAll: () => props.fetchAll,
	onError: (err) => emit('error', err)
})
const { progress, animate } = useChartAnimation()
const { exportPng, exportSvg: exportSvgFile } = useChartExport()

const isLoading = computed(() => isChartProviderLoading(props.dataProvider, dataLoading))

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
const { findNearestEuclidean } = useChartHitTest()

const {
	scale, panOffset, isDragging, canPan,
	zoomIn, zoomOut, resetZoom,
	onWheel, onMouseDown, onMouseMove: onViewportMouseMove, onMouseUp, onMouseLeave: onViewportMouseLeave
} = viewport

const xFieldRef = computed(() => props.xField)
const yFieldRef = computed(() => props.yField)

// Detect x-axis mode
const xAxisType = computed<'numeric' | 'datetime' | 'category'>(() => {
	if (!items.value.length) return 'numeric'
	const sample = items.value.find(r => r?.[props.xField] !== undefined && r?.[props.xField] !== null)?.[props.xField]
	if (sample === undefined || sample === null) return 'numeric'
	if (typeof sample === 'number') return 'numeric'
	if (typeof sample === 'string') {
		const cleaned = cleanNumber(sample, NaN)
		if (Number.isFinite(cleaned)) return 'numeric'
		const ts = Date.parse(sample)
		if (!isNaN(ts) && !/^\d+$/.test(sample.trim()) && /[-/T:]|[A-Za-z]/.test(sample)) return 'datetime'
		return 'category'
	}
	return 'numeric'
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
	return [...new Set(items.value.map(r => String(r[props.xField])))]
})

const categoryIndexMap = computed(() => {
	const map: Record<string, number> = {}
	categoryList.value.forEach((cat, i) => { map[cat] = i })
	return map
})

const resolveX = (item: TChartRecord | null | undefined, index: number = 0): number => {
	if (!item) return index
	const raw = item[props.xField]
	if (xAxisType.value === 'category') return categoryIndexMap.value[String(raw)] ?? index
	return parseValue(raw, index)
}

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

const maxSize = computed(() => safeMax(items.value.map(r => cleanNumber(r[props.sizeField] ?? 1, 1)), 1))

interface IScatterPoint {
	item: TChartRecord
	index: number
	xVal: number
	yVal: number
	sizeRaw: number
	r: number
}

// Group items by series with pre-calculated coordinates to eliminate Date.parse() in animation loops
const seriesMap = computed(() => {
	const map = new Map<string, IScatterPoint[]>()
	const maxS = maxSize.value || 1
	items.value.forEach((item, idx) => {
		const key = String(item[props.seriesField] ?? 'default')
		let list = map.get(key)
		if (!list) {
			list = []
			map.set(key, list)
		}
		const sizeRaw = cleanNumber(item[props.sizeField] ?? 1, 1)
		const r = 4 + (sizeRaw / maxS) * 16
		list.push({
			item,
			index: idx,
			xVal: resolveX(item, idx),
			yVal: parseValue(item[props.yField]),
			sizeRaw,
			r
		})
	})
	return map
})

const hoveredPoint = computed(() => {
	if (hoveredIndex.value === -1) return null
	const item = items.value[hoveredIndex.value]
	if (!item) return null
	const sizeRaw = cleanNumber(item[props.sizeField] ?? 1, 1)
	const r = 4 + (sizeRaw / (maxSize.value || 1)) * 16

	// Find color for this item
	const seriesKey = String(item[props.seriesField] ?? 'default')
	const seriesKeys = Array.from(seriesMap.value.keys())
	const seriesIdx = seriesKeys.indexOf(seriesKey)
	const color = props.colors[seriesIdx % props.colors.length]

	return {
		x: axes.toX(resolveX(item, hoveredIndex.value)),
		y: axes.toY(parseValue(item[props.yField])),
		r,
		color,
		item,
		index: hoveredIndex.value
	}
})

const draw = () => {
	if (!ctx.value) return
	clear(props.backgroundColor)
	const c = ctx.value
	const p = props.animated ? easeOut(progress.value) : 1

	// Grid & axes
	c.save()
	c.strokeStyle = 'rgba(100,100,120,0.1)'; c.lineWidth = 1
	// Horizontal grid
	for (let i = 0; i <= 6; i++) {
		const y = axes.plotTop + (axes.plotHeight.value / 6) * i
		c.beginPath(); c.moveTo(axes.plotLeft, y); c.lineTo(axes.plotLeft + axes.plotWidth.value, y); c.stroke()
	}
	// Vertical grid
	for (let i = 0; i <= 6; i++) {
		const x = axes.plotLeft + (axes.plotWidth.value / 6) * i
		c.beginPath(); c.moveTo(x, axes.plotTop); c.lineTo(x, axes.plotTop + axes.plotHeight.value); c.stroke()
	}
	c.restore()

	// Labels
	c.save()
	c.fillStyle = 'rgba(150,150,170,0.8)'; c.font = '11px system-ui, sans-serif'
	c.textAlign = 'right'
	for (let i = 0; i <= 5; i++) {
		const val = axes.yMin.value + (axes.yMax.value - axes.yMin.value) * (i / 5)
		c.fillText(val.toFixed(1), axes.plotLeft - 8, axes.toY(val) + 4)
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
			let label: string
			if (xAxisType.value === 'datetime') {
				label = isAllMidnight.value
					? new Date(val).toLocaleDateString([], { month: 'short', day: 'numeric' })
					: new Date(val).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
			} else {
				label = val.toFixed(1)
			}
			c.fillText(label, axes.toX(val), axes.plotTop + axes.plotHeight.value + 16)
		}
	}

	// Border
	c.strokeStyle = 'rgba(150,150,170,0.5)'
	c.beginPath(); c.moveTo(axes.plotLeft, axes.plotTop + axes.plotHeight.value); c.lineTo(axes.plotLeft + axes.plotWidth.value, axes.plotTop + axes.plotHeight.value); c.stroke()
	c.beginPath(); c.moveTo(axes.plotLeft, axes.plotTop); c.lineTo(axes.plotLeft, axes.plotTop + axes.plotHeight.value); c.stroke()
	
	// Axis Titles
	c.fillStyle = 'rgba(120,120,140,0.8)'
	if (props.xAxisTitle) {
		c.textAlign = 'center'
		c.fillText(props.xAxisTitle, axes.plotLeft + axes.plotWidth.value / 2, axes.plotTop + axes.plotHeight.value + 34)
	}
	if (props.yAxisTitle) {
		c.save()
		c.translate(axes.plotLeft - 40, axes.plotTop + axes.plotHeight.value / 2)
		c.rotate(-Math.PI / 2)
		c.textAlign = 'center'
		c.fillText(props.yAxisTitle, 0, 0)
		c.restore()
	}

	c.restore()

	// Plot area clipping
	c.save()
	c.beginPath()
	c.rect(axes.plotLeft, axes.plotTop, axes.plotWidth.value, axes.plotHeight.value)
	c.clip()

	// Draw points using pre-calculated coordinates
	let seriesIdx = 0
	for (const [, points] of seriesMap.value) {
		const color = props.colors[seriesIdx % props.colors.length]
		
		points.forEach((pt) => {
			const x = axes.toX(pt.xVal)
			const y = axes.toY(pt.yVal)
			const r = pt.r
			
			const isHovered = items.value[hoveredIndex.value] === pt.item
			const alpha = p

			c.save()
			c.globalAlpha = alpha * (isHovered ? 1 : 0.75)
			c.beginPath()
			c.arc(x, y, isHovered ? r + 3 : r, 0, Math.PI * 2)
			c.fillStyle = color
			c.fill()
			c.strokeStyle = '#fff'
			c.lineWidth = 1.5
			c.stroke()
			c.restore()
		})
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
	
	let xOffset = axes.plotLeft
	const yPos = axes.plotTop + axes.plotHeight.value + 28

	let seriesIdx = 0
	for (const [key] of seriesMap.value) {
		const color = props.colors[seriesIdx % props.colors.length]
		
		c.fillStyle = color
		c.beginPath(); c.arc(xOffset + 5, yPos, 4, 0, Math.PI * 2); c.fill()
		
		c.fillStyle = 'rgba(150,150,170,0.9)'
		const label = key === 'default' ? 'Series' : key
		c.fillText(label, xOffset + 15, yPos)
		
		const metrics = c.measureText(label)
		xOffset += metrics.width + 35
		seriesIdx++
	}
	c.restore()
}

// React to animation ticks without deep traversal
watch(progress, draw)
// React to viewport, scale, hover, resizeTick
watch([scale, panOffset, hoveredIndex, resizeTick, width, height], draw)
// React to data changes
watch(items, () => {
	if (props.animated) animate()
	else draw()
})
watch(scale, v => emit('zoom-change', v))
watch(() => [panOffset.value.x, panOffset.value.y], ([x, y]) => emit('pan-change', { x, y }))

onMounted(async () => {
	await nextTick()
	if (containerRef.value && canvasRef.value) {
		setupCanvas(canvasRef.value)
		if (props.animated) animate(); else draw()
	}
})

const onMouseMove = (e: MouseEvent) => {
	if (dataError.value) {
		setHovered(-1)
		hideTooltip()
		return
	}
	onViewportMouseMove(e)
	if (isDragging.value) {
		setHovered(-1)
		hideTooltip()
		return
	}

	const rect = containerRef.value?.getBoundingClientRect()
	if (!rect) return
	const mx = e.clientX - rect.left
	const my = e.clientY - rect.top

	const nearest = findNearestEuclidean(items.value, mx, my, axes, props.xField, props.yField, 20, (item, i) => resolveX(item, i))
	if (nearest) {
		setHovered(nearest.index)
		showTooltip(mx + 10, my - 10, `${nearest.item[props.xField]}: ${nearest.item[props.yField]}`, nearest.item, nearest.index)
		emit('hover-point', nearest.item, nearest.index)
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
	zoomIn: viewport.zoomIn, zoomOut: viewport.zoomOut, resetZoom: viewport.resetZoom, reload,
	exportPng: () => canvasRef.value && exportPng(canvasRef.value, 'scatter-chart.png'),
	exportSvg: () => svgRef.value && exportSvgFile(svgRef.value, 'scatter-chart.svg', canvasRef.value)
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

	.k-chart-btn {
		display: none;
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

	.k-chart-error {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: var(--gap-md, 16px);
		z-index: 15;

		.k-chart-error-state {
			display: flex;
			align-items: center;
			justify-content: center;
			gap: var(--gap-sm, 8px);
			padding: var(--gap-sm, 8px) var(--gap-md, 16px);
			border-radius: var(--border-radius-md, 8px);
			border: 1px solid var(--error-color, #ef4444);
			background-color: var(--error-color-light, #fef2f2);
			color: var(--error-color, #ef4444);
			flex-wrap: wrap;
			max-width: 100%;
		}

		.k-chart-error-message {
			font-size: var(--font-size-sm, 0.875rem);
			word-break: break-word;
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
		background: var(--background-color-dark, #1e1e2e);
		color: var(--font-color-light, #cdd6f4);
		border: 1px solid var(--border-color-medium, #45475a);
		border-radius: var(--border-radius-sm, 8px);
		padding: 6px 10px;
		font-size: var(--font-size-xs, 12px);
		pointer-events: none;
		z-index: 20;
		white-space: nowrap;
		box-shadow: var(--shadow-md, 0 4px 12px rgba(0, 0, 0, 0.3));
	}
}
</style>
