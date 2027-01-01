<template lang="pug">
.k-chart-wrapper
	.k-chart-inner(
		ref="containerRef"
		@mousemove="onMouseMove"
		@mouseleave="onMouseLeave"
	)
		KLoader(:loading="isLoading" overlay)
		.k-chart-error(v-if="!isLoading && dataError" role="alert")
			slot(name="error" :error="dataError" :reload="reload")
				.k-chart-error-state
					KIcon(iconname="warning" :width="18" :height="18")
					span.k-chart-error-message {{ dataError }}
					KButton(size="small" type="light" @click="reload") {{ t('Retry') }}
		canvas(ref="canvasRef" v-show="!isLoading && !dataError")
		svg.k-chart-svg(v-show="!isLoading && !dataError" ref="svgRef" :width="width" :height="height")
			g.k-chart-hits
				// Hit detection handled via angle calculation in onMouseMove
			
			// Dynamic Interaction Layer
			g.k-chart-interaction(v-if="hoveredIndex !== -1 && hoveredSeg")
				path.k-chart-hit-proxy(
					:d="hoveredSeg.d"
					fill="transparent"
					@click="emit('click-point', hoveredSeg.item, hoveredIndex)"
				)
				path(
					:d="hoveredSeg.d"
					fill="transparent"
					stroke="#fff"
					stroke-width="3"
					pointer-events="none"
				)
		.k-chart-tooltip(v-if="tooltipState.visible && !isLoading && !dataError" :style="tooltipStyle")
			slot(name="tooltip" :item="tooltipState.item" :index="tooltipState.index")
				span {{ tooltipState.content }}
</template>

<script lang="ts" setup>
import { ref, watch, computed, onMounted, nextTick } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useChartCanvas } from '../../composables/useChartCanvas'
import { useChartSvg } from '../../composables/useChartSvg'
import { useChartData } from '../../composables/useChartData'
import { useChartAnimation, easeOut } from '../../composables/useChartAnimation'
import { useChartExport } from '../../composables/useChartExport'
import { cleanNumber } from '../../composables/chartUtils'
import { isChartProviderLoading } from '../../utils/canvasDrawHelpers'
import type { TChartDataProviderInput, TChartRecord } from '../../../../types'

const props = withDefaults(defineProps<{
	dataProvider?: TChartDataProviderInput
	fetchAll?: boolean
	labelField?: string
	valueField?: string
	donut?: boolean
	animated?: boolean
	colors?: string[]
	backgroundColor?: string
	showLegend?: boolean
	title?: string
}>(), {
	fetchAll: true,
	labelField: 'label',
	valueField: 'value',
	donut: false,
	animated: true,
	colors: () => ['#6366f1', '#22d3ee', '#f59e0b', '#10b981', '#f43f5e', '#a855f7', '#14b8a6', '#fb923c'],
	backgroundColor: '#ffffff',
	showLegend: true,
	title: ''
})

const emit = defineEmits<{
	'click-point': [item: TChartRecord, index: number]
	'hover-point': [item: TChartRecord, index: number]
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

interface ISegment { d: string; cx: number; cy: number; item: TChartRecord; label: string; startAngle: number; endAngle: number }
const hitSegments = ref<ISegment[]>([])

// Clamp negative values to 0 and parse strings with cleanNumber
const total = computed(() => items.value.reduce((s, r) => s + Math.max(0, cleanNumber(r[props.valueField])), 0))

const hoveredSeg = computed(() => {
	if (hoveredIndex.value === -1) return null
	return hitSegments.value[hoveredIndex.value]
})

const arcPath = (cx: number, cy: number, r: number, startAngle: number, endAngle: number): string => {
	const x1 = cx + r * Math.cos(startAngle)
	const y1 = cy + r * Math.sin(startAngle)
	const x2 = cx + r * Math.cos(endAngle)
	const y2 = cy + r * Math.sin(endAngle)
	const large = endAngle - startAngle > Math.PI ? 1 : 0
	if (props.donut) {
		const ri = r * 0.5
		const xi1 = cx + ri * Math.cos(endAngle)
		const yi1 = cy + ri * Math.sin(endAngle)
		const xi2 = cx + ri * Math.cos(startAngle)
		const yi2 = cy + ri * Math.sin(startAngle)
		return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${xi1} ${yi1} A ${ri} ${ri} 0 ${large} 0 ${xi2} ${yi2} Z`
	}
	return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`
}

const draw = () => {
	if (!ctx.value) return
	clear(props.backgroundColor)
	const c = ctx.value
	const p = props.animated ? easeOut(progress.value) : 1
	const segs: ISegment[] = []

	const cx = width.value / 2
	const cy = props.showLegend ? (height.value - 50) / 2 : height.value / 2
	const r = Math.min(width.value - 40, props.showLegend ? height.value - 100 : height.value - 40) / 2

	let startAngle = -Math.PI / 2
	const tot = total.value || 1

	items.value.forEach((item, i) => {
		const val = Math.max(0, cleanNumber(item[props.valueField]))
		const slice = (val / tot) * Math.PI * 2 * p
		const endAngle = startAngle + slice
		const color = props.colors[i % props.colors.length]
		const isHovered = hoveredIndex.value === i
		const rr = isHovered ? r + 8 : r

		c.save()
		c.beginPath()
		c.moveTo(cx, cy)
		c.arc(cx, cy, rr, startAngle, endAngle)
		c.closePath()
		c.fillStyle = color
		c.fill()
		c.restore()

		// Label
		const midAngle = startAngle + slice / 2
		const lr = r * 0.7
		const lx = cx + lr * Math.cos(midAngle)
		const ly = cy + lr * Math.sin(midAngle)
		if (p > 0.5 && val > 0) {
			c.save()
			c.fillStyle = '#fff'
			c.font = 'bold 11px system-ui, sans-serif'
			c.textAlign = 'center'
			c.textBaseline = 'middle'
			const pct = ((val / tot) * 100).toFixed(0) + '%'
			c.fillText(pct, lx, ly)
			c.restore()
		}

		segs.push({
			d: arcPath(cx, cy, rr, startAngle, endAngle),
			cx: cx + r * 0.75 * Math.cos(startAngle + slice / 2),
			cy: cy + r * 0.75 * Math.sin(startAngle + slice / 2),
			item, label: `${item[props.labelField]}: ${val}`,
			startAngle, endAngle
		})
		startAngle = endAngle
	})
	
	// Cut out donut center
	if (props.donut) {
		const ri = r * 0.5
		c.save()
		c.beginPath()
		c.arc(cx, cy, ri, 0, Math.PI * 2)
		c.fillStyle = props.backgroundColor || '#ffffff'
		c.fill()
		c.restore()
	}

	hitSegments.value = segs
	if (props.showLegend) {
		drawLegend(c)
	}
}

const drawLegend = (c: CanvasRenderingContext2D) => {
	c.save()
	c.font = '11px system-ui, sans-serif'
	c.textAlign = 'left'
	c.textBaseline = 'middle'
	
	const keys = items.value.map(r => String(r[props.labelField]))
	let xOffset = 20
	let yOffset = height.value - 25

	keys.forEach((key, i) => {
		const color = props.colors[i % props.colors.length]
		c.fillStyle = color
		c.fillRect(xOffset, yOffset - 4, 10, 8)
		
		c.fillStyle = 'rgba(150,150,170,0.9)'
		c.fillText(key, xOffset + 15, yOffset)
		
		const textWidth = c.measureText(key).width
		xOffset += textWidth + 35
		if (xOffset > width.value - 50) {
			xOffset = 20
			yOffset -= 15
		}
	})
	c.restore()
}

// React to animation ticks without deep traversal
watch(progress, draw)
// React to viewport, resizeTicks, and donut prop
watch([hoveredIndex, resizeTick, width, height, () => props.donut], draw)
// React to dataset changes
watch(items, () => {
	if (props.animated) animate()
	else draw()
})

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
	const rect = containerRef.value?.getBoundingClientRect()
	if (!rect) return
	
	const cx = width.value / 2
	const cy = props.showLegend ? (height.value - 50) / 2 : height.value / 2
	const r = Math.min(width.value - 40, props.showLegend ? height.value - 100 : height.value - 40) / 2

	const mx = e.clientX - rect.left
	const my = e.clientY - rect.top
	
	const dx = mx - cx
	const dy = my - cy
	const dist = Math.sqrt(dx * dx + dy * dy)
	
	// Check if within outer radius and (if donut) outside inner radius
	const inRadius = dist <= r + 10 && (!props.donut || dist >= r * 0.5 - 5)
	
	if (inRadius) {
		let angle = Math.atan2(dy, dx)
		if (angle < -Math.PI / 2) angle += Math.PI * 2
		
		const idx = hitSegments.value.findIndex(seg => angle >= seg.startAngle && angle < seg.endAngle)
		if (idx !== -1) {
			const seg = hitSegments.value[idx]
			setHovered(idx)
			showTooltip(mx + 10, my - 10, seg.label, seg.item, idx)
			emit('hover-point', seg.item, idx)
			return
		}
	}
	
	setHovered(-1)
	hideTooltip()
}

const onMouseLeave = () => {
	setHovered(-1)
	hideTooltip()
}

defineExpose({
	reload,
	exportPng: () => canvasRef.value && exportPng(canvasRef.value, 'pie-chart.png'),
	exportSvg: () => svgRef.value && exportSvgFile(svgRef.value, 'pie-chart.svg', canvasRef.value)
})
</script>

<style lang="scss" scoped>
.k-chart-wrapper {
	position: relative;
	user-select: none;
	cursor: default;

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
