<template lang="pug">
.k-chart-wrapper(
	:class="{ 'k-chart--grabbing': isDragging, 'k-chart--pannable': canPan }"
	:style="{ cursor: isDragging ? 'grabbing' : canPan ? 'grab' : 'default' }"
	@wheel.prevent="onWheel"
	@mousedown="onMouseDown"
	@mousemove="onMouseMove"
	@mouseup="onMouseUp"
	@mouseleave="onMouseLeave"
)
	.k-chart-controls(v-if="zoomable")
		KButton(size="small" @click="zoomIn" title="Zoom In") +
		KButton(size="small" @click="zoomOut" title="Zoom Out") −
		KButton(size="small" @click="resetZoom" title="Reset") ↺
	.k-chart-inner(ref="containerRef")
		canvas(ref="canvasRef")
		svg.k-chart-svg(ref="svgRef" :width="width" :height="height")
			g.k-chart-hits
				// No circles here! Distance-based hit testing now.
			
			// Dynamic Interaction Layer
			g.k-chart-interaction(v-if="hoveredIndex !== -1")
				circle.k-chart-hit-proxy(
					:cx="hoveredPoint.x"
					:cy="hoveredPoint.y"
					:r="20"
					fill="transparent"
					style="cursor: pointer"
					@click="emit('click-point', hoveredPoint.item, hoveredPoint.index)"
				)
				circle(
					:cx="hoveredPoint.x"
					:cy="hoveredPoint.y"
					:r="hoveredPoint.r + 3"
					fill="transparent"
					:stroke="color"
					stroke-width="2"
					pointer-events="none"
				)
		.k-chart-tooltip(v-if="tooltipState.visible" :style="{ left: tooltipState.x + 'px', top: tooltipState.y + 'px' }")
			slot(name="tooltip" :item="tooltipState.item" :index="tooltipState.index")
				span {{ tooltipState.content }}
</template>

<script lang="ts" setup>
import { ref, watch, computed, onMounted, nextTick } from 'vue'
import { useChartCanvas } from '../../composables/useChartCanvas'
import { useChartSvg } from '../../composables/useChartSvg'
import { useChartData } from '../../composables/useChartData'
import { useChartAxes } from '../../composables/useChartAxes'
import { useChartViewport } from '../../composables/useChartViewport'
import { useChartAnimation, easeOut } from '../../composables/useChartAnimation'
import { useChartExport } from '../../composables/useChartExport'
import { useChartHitTest } from '../../composables/useChartHitTest'

const props = withDefaults(defineProps<{
	dataProvider?: any
	xField?: string
	yField?: string
	sizeField?: string
	labelField?: string
	animated?: boolean
	zoomable?: boolean
	maxZoom?: number
	color?: string
}>(), {
	xField: 'x',
	yField: 'y',
	sizeField: 'size',
	labelField: 'label',
	animated: true,
	zoomable: true,
	maxZoom: 20,
	color: '#6366f1'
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

const { ctx, width, height, clear, setupCanvas } = useChartCanvas()
const { hoveredIndex, tooltipState, showTooltip, hideTooltip, setHovered } = useChartSvg()
const dataRef = computed(() => props.dataProvider)
const { items } = useChartData(dataRef)
const { progress, animate } = useChartAnimation()
const { exportPng, exportSvg: exportSvgFile } = useChartExport()

const maxZoomRef = computed(() => props.maxZoom)
const plotWidthRef = computed(() => Math.max(0, width.value - 75))
const viewport = useChartViewport({ maxZoom: maxZoomRef, plotWidth: plotWidthRef })
const { findNearestEuclidean } = useChartHitTest()

const { scale, panOffset, isDragging, canPan, onWheel, onMouseDown, onMouseMove: onViewportMouseMove, onMouseUp, onMouseLeave: onViewportMouseLeave } = viewport

const xFieldRef = computed(() => props.xField)
const yFieldRef = computed(() => props.yField)
const axes = useChartAxes({ items, xField: xFieldRef, yField: yFieldRef, width, height, scale, panOffset, padding: { top: 20, right: 20, bottom: 40, left: 55 } })

// hitPoints removed to save memory and DOM nodes

const maxSize = computed(() => Math.max(...items.value.map(r => Number(r[props.sizeField] ?? 1)), 1))

const hoveredPoint = computed(() => {
	if (hoveredIndex.value === -1) return null
	const item = items.value[hoveredIndex.value]
	const sizeRaw = Number(item[props.sizeField] ?? 1)
	const r = 4 + (sizeRaw / maxSize.value) * 16
	return {
		x: axes.toX(Number(item[props.xField])),
		y: axes.toY(Number(item[props.yField])),
		r,
		item,
		index: hoveredIndex.value
	}
})

const draw = () => {
	if (!ctx.value) return
	clear()
	const c = ctx.value
	const p = easeOut(progress.value)

	// Grid & axes
	c.save()
	c.strokeStyle = 'rgba(100,100,120,0.15)'; c.lineWidth = 1
	for (let i = 0; i <= 6; i++) {
		const y = axes.plotTop + (axes.plotHeight.value / 6) * i
		c.beginPath(); c.moveTo(axes.plotLeft, y); c.lineTo(axes.plotLeft + axes.plotWidth.value, y); c.stroke()
	}
	c.strokeStyle = 'rgba(150,150,170,0.6)'
	c.beginPath(); c.moveTo(axes.plotLeft, axes.plotTop + axes.plotHeight.value); c.lineTo(axes.plotLeft + axes.plotWidth.value, axes.plotTop + axes.plotHeight.value); c.stroke()
	c.fillStyle = 'rgba(150,150,170,0.9)'; c.font = '11px system-ui, sans-serif'; c.textAlign = 'right'
	for (let i = 0; i <= 5; i++) {
		const val = axes.yMin.value + (axes.yMax.value - axes.yMin.value) * (i / 5)
		c.fillText(val.toFixed(1), axes.plotLeft - 6, axes.toY(val) + 4)
	}
	c.restore()

	items.value.forEach((item, i) => {
		const x = axes.toX(Number(item[props.xField]))
		const y = axes.toY(Number(item[props.yField]))
		const sizeRaw = Number(item[props.sizeField] ?? 1)
		const r = 4 + (sizeRaw / maxSize.value) * 16
		const isHovered = hoveredIndex.value === i
		const alpha = p

		c.save()
		c.globalAlpha = alpha * (isHovered ? 1 : 0.75)
		c.beginPath()
		c.arc(x, y, isHovered ? r + 3 : r, 0, Math.PI * 2)
		c.fillStyle = props.color
		c.fill()
		c.strokeStyle = '#fff'
		c.lineWidth = 1.5
		c.stroke()
		c.restore()
	})
}

watch([items, scale, panOffset, hoveredIndex, progress], draw, { deep: true })
watch(items, () => { if (props.animated) animate() }, { deep: true })
watch(scale, v => emit('zoom-change', v))
watch(panOffset, v => emit('pan-change', v), { deep: true })

onMounted(async () => {
	await nextTick()
	if (containerRef.value && canvasRef.value) {
		containerRef.value.style.position = 'relative'
		setupCanvas(canvasRef.value)
		if (props.animated) animate(); else draw()
	}
})

const onMouseMove = (e: MouseEvent) => {
	onViewportMouseMove(e)
	if (isDragging.value) {
		hideTooltip()
		return
	}

	const rect = containerRef.value?.getBoundingClientRect()
	if (!rect) return
	const mx = e.clientX - rect.left
	const my = e.clientY - rect.top

	const nearest = findNearestEuclidean(items.value, mx, my, axes, props.xField, props.yField, 20)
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
	zoomIn: viewport.zoomIn, zoomOut: viewport.zoomOut, resetZoom: viewport.resetZoom,
	exportPng: () => canvasRef.value && exportPng(canvasRef.value, 'scatter-chart.png'),
	exportSvg: () => svgRef.value && exportSvgFile(svgRef.value, 'scatter-chart.svg')
})
</script>

<style lang="scss" scoped>
.k-chart-wrapper {
	position: relative; user-select: none;
	.k-chart-controls { position: absolute; top: 8px; right: 8px; z-index: 10; display: flex; gap: 4px; }
	.k-chart-btn { display: none; }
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
	.k-chart-tooltip { position: absolute; background: var(--bg-color-elevated, #1e1e2e); color: var(--text-color-primary, #cdd6f4); border: 1px solid var(--border-color-medium, #45475a); border-radius: 8px; padding: 6px 10px; font-size: 12px; pointer-events: none; z-index: 20; white-space: nowrap; box-shadow: 0 4px 12px rgba(0,0,0,0.3); }
}
</style>
