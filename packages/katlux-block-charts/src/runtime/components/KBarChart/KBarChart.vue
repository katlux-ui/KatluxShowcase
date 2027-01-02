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
						:x="plotLeft"
						:y="plotTop"
						:width="plotWidth.value"
						:height="plotHeight.value"
					)
			g.k-chart-hits
				// Hit detection is handled by calculation in onMouseMove
			
			// Dynamic Interaction Layer
			g.k-chart-interaction(v-if="hoveredIndex !== -1 && hoveredBar" :clip-path="'url(#plot-clip-' + clipId + ')'")
				rect.k-chart-hit-proxy(
					:x="hoveredBar.x"
					:y="hoveredBar.y"
					:width="hoveredBar.w"
					:height="hoveredBar.h"
					fill="transparent"
					@click="emit('click-point', hoveredBar.item, hoveredIndex)"
				)
				rect(
					:x="hoveredBar.x - 2"
					:y="hoveredBar.y - 2"
					:width="hoveredBar.w + 4"
					:height="hoveredBar.h + 4"
					fill="transparent"
					stroke="#fff"
					stroke-width="2"
					stroke-dasharray="4,2"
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
import { useChartViewport } from '../../composables/useChartViewport'
import { useChartAnimation, easeOut } from '../../composables/useChartAnimation'
import { useChartExport } from '../../composables/useChartExport'
import { cleanNumber, safeMax, safeMin } from '../../composables/chartUtils'
import { isChartProviderLoading } from '../../utils/canvasDrawHelpers'
import { drawBarChartScene } from '../../utils/barChartCanvas'
import type { IBarRect, TChartDataProviderInput, TChartRecord } from '../../../../types'

const clipId = useId()

const props = withDefaults(defineProps<{
	dataProvider?: TChartDataProviderInput
	fetchAll?: boolean
	categoryField?: string
	valueField?: string
	groupField?: string
	orientation?: 'vertical' | 'horizontal'
	mode?: 'simple' | 'clustered' | 'stacked'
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
	categoryField: 'category',
	valueField: 'value',
	groupField: 'group',
	orientation: 'vertical',
	mode: 'clustered',
	animated: true,
	zoomable: true,
	wheelNavigation: true,
	maxZoom: 8,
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
const {
	scale, panOffset, isDragging, canPan,
	zoomIn, zoomOut, resetZoom,
	onWheel, onMouseDown, onMouseMove: onViewportMouseMove, onMouseUp, onMouseLeave: onViewportMouseLeave
} = viewport

const PAD = { top: 20, right: 20, bottom: 50, left: 55 }

const plotLeft = PAD.left
const plotTop = PAD.top
const plotWidth = computed(() => Math.max(0, width.value - PAD.left - PAD.right))
const plotHeight = computed(() => Math.max(0, height.value - PAD.top - PAD.bottom))

// Gather unique categories and groups
const categories = computed(() => [...new Set(items.value.map(r => String(r[props.categoryField])))])
const groups = computed(() => [...new Set(items.value.map(r => String(r[props.groupField] ?? 'default')))])

// Fast O(1) category lookup map to avoid O(C * N) filtering in draw frames
const categoryMap = computed(() => {
	const map = new Map<string, TChartRecord[]>()
	for (const item of items.value) {
		const cat = String(item[props.categoryField])
		let list = map.get(cat)
		if (!list) {
			list = []
			map.set(cat, list)
		}
		list.push(item)
	}
	return map
})

const minValue = computed(() => {
	if (props.mode === 'stacked') {
		const negSums = categories.value.map(cat => {
			const catItems = categoryMap.value.get(cat) || []
			return catItems.reduce((acc, r) => acc + Math.min(0, cleanNumber(r[props.valueField])), 0)
		})
		const min = Math.min(0, safeMin(negSums, 0))
		return isFinite(min) ? min : 0
	}
	const vals = items.value.map(r => cleanNumber(r[props.valueField]))
	const min = Math.min(0, safeMin(vals, 0))
	return isFinite(min) ? min : 0
})

const maxValue = computed(() => {
	if (props.mode === 'stacked') {
		const sums = categories.value.map(cat => {
			const catItems = categoryMap.value.get(cat) || []
			return catItems.reduce((acc, r) => acc + Math.max(0, cleanNumber(r[props.valueField])), 0)
		})
		return safeMax(sums, 10)
	}
	const vals = items.value.map(r => cleanNumber(r[props.valueField]))
	return Math.max(0, safeMax(vals, 10))
})

const valueRange = computed(() => {
	const span = maxValue.value - minValue.value
	return span > 0 ? span : 10
})

// Apply zoom/pan to visible categories
const visibleCatCount = computed(() => Math.max(1, Math.ceil(categories.value.length / scale.value)))
const panCatOffset = computed(() => {
	const maxPan = categories.value.length - visibleCatCount.value
	const ratio = panOffset.value.x / (plotWidth.value || 1)
	return Math.round(Math.min(Math.max(ratio * categories.value.length, 0), maxPan))
})
const visibleCategories = computed(() =>
	categories.value.slice(panCatOffset.value, panCatOffset.value + visibleCatCount.value)
)

const hitBars = ref<IBarRect[]>([])

const hoveredBar = computed(() => {
	if (hoveredIndex.value === -1) return null
	return hitBars.value[hoveredIndex.value]
})

const draw = () => {
	if (!ctx.value) return
	clear(props.backgroundColor)
	const p = props.animated ? easeOut(progress.value) : 1
	hitBars.value = drawBarChartScene({
		ctx: ctx.value,
		plotLeft,
		plotTop,
		plotWidth: plotWidth.value,
		plotHeight: plotHeight.value,
		progress: p,
		orientation: props.orientation,
		mode: props.mode,
		visibleCategories: visibleCategories.value,
		groups: groups.value,
		categoryMap: categoryMap.value,
		groupField: props.groupField,
		valueField: props.valueField,
		minValue: minValue.value,
		valueRange: valueRange.value,
		colors: props.colors,
		hoveredIndex: hoveredIndex.value,
		showLegend: props.showLegend,
		xAxisTitle: props.xAxisTitle,
		yAxisTitle: props.yAxisTitle
	})
}

// React to animation ticks without deep traversal
watch(progress, draw)
// React to viewport, resizeTicks, and mode/orientation
watch([scale, panOffset, hoveredIndex, resizeTick, width, height, () => props.mode, () => props.orientation], draw)
// React to dataset changes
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

	// Find if mouse is within a bar
	const hovered = hitBars.value.find(b => 
		mouseX >= b.x && mouseX <= b.x + b.w && 
		mouseY >= b.y && mouseY <= b.y + b.h
	)

	if (hovered) {
		const idx = hitBars.value.indexOf(hovered)
		setHovered(idx)
		showTooltip(mouseX + 10, mouseY - 10, hovered.label, hovered.item, idx)
		emit('hover-point', hovered.item, idx)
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
	exportPng: () => canvasRef.value && exportPng(canvasRef.value, 'bar-chart.png'),
	exportSvg: () => svgRef.value && exportSvgFile(svgRef.value, 'bar-chart.svg', canvasRef.value)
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
