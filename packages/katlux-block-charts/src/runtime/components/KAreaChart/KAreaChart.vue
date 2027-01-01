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
		KButton(size="small" @click="resetZoom" title="Reset Zoom") ↺
	.k-chart-inner(ref="containerRef")
		KLoader(:loading="isLoading" overlay)
		.k-chart-error(v-if="!isLoading && dataError" role="alert")
			slot(name="error" :error="dataError" :reload="reload")
				.k-chart-error-state
					KIcon(iconname="warning" :width="18" :height="18")
					span.k-chart-error-message {{ dataError }}
					KButton(size="small" type="light" @click="reload") {{ t('Retry') }}
		canvas(ref="canvasRef" v-show="!isLoading && !dataError")
		svg.k-chart-svg(
			v-show="!isLoading && !dataError"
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
			v-if="tooltipState.visible && !isLoading && !dataError"
			:style="tooltipStyle"
		)
			slot(name="tooltip" :item="tooltipState.item" :index="tooltipState.index")
				span {{ tooltipState.content }}
</template>

<script lang="ts" setup>
import { ref, watch, computed, onMounted, nextTick, useId } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useChartCanvas } from '../../composables/useChartCanvas'
import { useChartSvg } from '../../composables/useChartSvg'
import { useChartData } from '../../composables/useChartData'
import { useChartAxes } from '../../composables/useChartAxes'
import { useChartViewport } from '../../composables/useChartViewport'
import { useChartAnimation, easeOut } from '../../composables/useChartAnimation'
import { useChartExport } from '../../composables/useChartExport'
import { useChartHitTest } from '../../composables/useChartHitTest'
import { cleanNumber, safeMax } from '../../composables/chartUtils'
import {
	isChartProviderLoading,
	drawChartGrid,
	drawChartLegend,
	drawXYSeriesAxes
} from '../../utils/canvasDrawHelpers'
import { useXYSeriesData, drawAreaSeries } from '../../utils/xySeriesHelpers'
import type { IChartHoveredSeriesPoint, TChartDataProviderInput, TChartRecord } from '../../../../types'

const clipId = useId()

const props = withDefaults(defineProps<{
	dataProvider?: TChartDataProviderInput
	fetchAll?: boolean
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
	fetchAll: true,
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
const { findNearestX } = useChartHitTest()

const {
	scale, panOffset, isDragging, canPan,
	zoomIn, zoomOut, resetZoom,
	onWheel, onMouseDown, onMouseMove: onViewportMouseMove, onMouseUp, onMouseLeave: onViewportMouseLeave
} = viewport

const xFieldRef = computed(() => props.xField)
const yFieldRef = computed(() => props.yField)
const seriesFieldRef = computed(() => props.seriesField)

const {
	xAxisType,
	isAllMidnight,
	categoryList,
	resolveX,
	seriesMap,
	sortedSeriesMap
} = useXYSeriesData({
	items,
	xField: xFieldRef,
	yField: yFieldRef,
	seriesField: seriesFieldRef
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

	drawChartGrid(c, axes.plotLeft, axes.plotTop, axes.plotWidth.value, axes.plotHeight.value)
	drawXYSeriesAxes(c, {
		axes,
		xAxisType: xAxisType.value,
		isAllMidnight: isAllMidnight.value,
		categoryList: categoryList.value,
		yMin: axes.yMin.value,
		yMax: effectiveYMax.value,
		toY: toStackedY,
		xAxisTitle: props.xAxisTitle,
		yAxisTitle: props.yAxisTitle
	})

	// Clipping for plot area
	c.save()
	c.beginPath()
	c.rect(axes.plotLeft, axes.plotTop, axes.plotWidth.value, axes.plotHeight.value)
	c.clip()

	const currentBaseline = new Map<number, number>()
	let seriesIdx = 0
	for (const [, seriesItems] of sortedSeriesMap.value) {
		const color = props.colors[seriesIdx % props.colors.length]
		drawAreaSeries(c, seriesItems, axes, toStackedY, color, p, props.stacked, currentBaseline)
		seriesIdx++
	}
	c.restore()

	if (props.showLegend) {
		drawChartLegend(
			c,
			Array.from(seriesMap.value.keys()),
			props.colors,
			axes.plotLeft,
			axes.plotTop + axes.plotHeight.value + 28,
			'rect'
		)
	}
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

	const pts: IChartHoveredSeriesPoint[] = []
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
	reload,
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
