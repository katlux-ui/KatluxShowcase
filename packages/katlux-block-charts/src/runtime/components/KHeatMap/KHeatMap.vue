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
		svg.k-chart-svg(
			v-show="!isLoading && !dataError"
			ref="svgRef"
			:width="width"
			:height="height"
		)
			// Dynamic Interaction Layer
			g.k-chart-interaction(v-if="hoveredIndex !== -1 && hoveredCell")
				rect.k-chart-hit-proxy(
					:x="hoveredCell.x"
					:y="hoveredCell.y"
					:width="hoveredCell.w"
					:height="hoveredCell.h"
					fill="transparent"
					@click="emit('click-point', hoveredCell.item, hoveredIndex)"
				)
				rect(
					:x="hoveredCell.x - 1"
					:y="hoveredCell.y - 1"
					:width="hoveredCell.w + 2"
					:height="hoveredCell.h + 2"
					fill="transparent"
					stroke="#fff"
					stroke-width="1.5"
					rx="2"
					pointer-events="none"
				)
			
			// Labels remain in SVG for sharpness and easy styling
		.k-chart-tooltip(v-if="tooltipState.visible && !isLoading && !dataError" :style="tooltipStyle")
			slot(name="tooltip" :item="tooltipState.item" :index="tooltipState.index")
				span {{ tooltipState.content }}
</template>

<script lang="ts" setup>
import { ref, watch, computed, onMounted, nextTick } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useChartSvg } from '../../composables/useChartSvg'
import { useChartData } from '../../composables/useChartData'
import { useChartCanvas } from '../../composables/useChartCanvas'
import { useChartExport } from '../../composables/useChartExport'
import { cleanNumber, safeMax, safeMin } from '../../composables/chartUtils'
import { isChartProviderLoading } from '../../utils/canvasDrawHelpers'
import type { TChartDataProviderInput, TChartRecord } from '../../../../types'

const props = withDefaults(defineProps<{
	dataProvider?: TChartDataProviderInput
	fetchAll?: boolean
	rowField?: string
	columnField?: string
	valueField?: string
	colorLow?: string
	colorHigh?: string
	colors?: string[]
	backgroundColor?: string
	showLegend?: boolean
	xAxisTitle?: string
	yAxisTitle?: string
}>(), {
	fetchAll: true,
	rowField: 'row',
	columnField: 'column',
	valueField: 'value',
	colorLow: '#1e1e2e',
	colorHigh: '#6366f1',
	colors: () => ['#1e1e2e', '#313244', '#45475a', '#585b70', '#cba6f7', '#f5c2e7', '#eba0ac', '#f38ba8'],
	backgroundColor: '#ffffff',
	showLegend: true,
	xAxisTitle: '',
	yAxisTitle: ''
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
const { exportPng, exportSvg: exportSvgFile } = useChartExport()

const isLoading = computed(() => isChartProviderLoading(props.dataProvider, dataLoading))

const tooltipStyle = computed(() => ({
	left: `${tooltipState.value.x}px`,
	top: `${tooltipState.value.y}px`
}))

const padLeft = 80
const padTop = 30
const padRight = 20
const padBottom = 20

const rows = computed(() => [...new Set(items.value.map(r => String(r[props.rowField])))])
const cols = computed(() => [...new Set(items.value.map(r => String(r[props.columnField])))])

const rowIndexMap = computed(() => {
	const map = new Map<string, number>()
	rows.value.forEach((r, i) => map.set(r, i))
	return map
})

const colIndexMap = computed(() => {
	const map = new Map<string, number>()
	cols.value.forEach((c, i) => map.set(c, i))
	return map
})

const cellW = computed(() => Math.max(8, (width.value - padLeft - padRight) / (cols.value.length || 1)))
const cellH = computed(() => Math.max(8, (height.value - padTop - padBottom) / (rows.value.length || 1)))

const maxVal = computed(() => safeMax(items.value.map(r => cleanNumber(r[props.valueField])), 1))
const minVal = computed(() => safeMin(items.value.map(r => cleanNumber(r[props.valueField])), 0))

const hoveredCell = computed(() => {
	if (hoveredIndex.value === -1) return null
	return renderedCells.value[hoveredIndex.value]
})

const parseHexColor = (colorStr: string, fallback: string) => {
	let hex = (colorStr || fallback).replace('#', '').trim()
	if (hex.length === 3) {
		hex = hex.split('').map(c => c + c).join('')
	}
	const num = parseInt(hex.padEnd(6, '0').slice(0, 6), 16)
	return isNaN(num) ? parseInt(fallback.replace('#', ''), 16) : num
}

const lerp = (t: number) => {
	const low = parseHexColor(props.colorLow, '1e1e2e')
	const high = parseHexColor(props.colorHigh, '6366f1')
	const lr = (low >> 16) & 0xff; const lg = (low >> 8) & 0xff; const lb = low & 0xff
	const hr = (high >> 16) & 0xff; const hg = (high >> 8) & 0xff; const hb = high & 0xff
	const r = Math.round(lr + (hr - lr) * t)
	const g = Math.round(lg + (hg - lg) * t)
	const b = Math.round(lb + (hb - lb) * t)
	return `rgb(${r},${g},${b})`
}

interface ICell { x: number; y: number; w: number; h: number; color: string; item: TChartRecord; label: string }

const renderedCells = computed<ICell[]>(() => {
	const range = maxVal.value - minVal.value || 1
	return items.value.map(item => {
		const ri = rowIndexMap.value.get(String(item[props.rowField])) ?? 0
		const ci = colIndexMap.value.get(String(item[props.columnField])) ?? 0
		const val = cleanNumber(item[props.valueField])
		const t = Math.max(0, Math.min(1, (val - minVal.value) / range))
		return {
			x: padLeft + ci * cellW.value,
			y: padTop + ri * cellH.value,
			w: cellW.value - 1,
			h: cellH.value - 1,
			color: lerp(t),
			item,
			label: `${item[props.rowField]} × ${item[props.columnField]}: ${val}`
		}
	})
})

const draw = () => {
	if (!ctx.value) return
	clear(props.backgroundColor)
	const c = ctx.value

	drawAxes(c)

	renderedCells.value.forEach((cell, i) => {
		c.fillStyle = cell.color
		c.fillRect(cell.x, cell.y, cell.w, cell.h)

		if (hoveredIndex.value === i) {
			c.strokeStyle = '#fff'
			c.lineWidth = 2
			c.strokeRect(cell.x + 1, cell.y + 1, cell.w - 2, cell.h - 2)
		}
	})

	if (props.showLegend) drawLegend(c)
}

const drawAxes = (c: CanvasRenderingContext2D) => {
	c.save()
	c.fillStyle = 'rgba(120,120,140,0.8)'
	c.font = '11px system-ui, sans-serif'
	
	const plotW = width.value - padLeft - padRight
	const plotH = height.value - padTop - padBottom

	// Row labels (Y)
	c.textAlign = 'right'
	rows.value.forEach((label, i) => {
		const y = padTop + i * cellH.value + cellH.value / 2 + 4
		c.fillText(label, padLeft - 8, y)
	})

	// Col labels (X)
	c.textAlign = 'center'
	cols.value.forEach((label, i) => {
		const x = padLeft + i * cellW.value + cellW.value / 2
		c.fillText(label, x, padTop + plotH + 16)
	})

	// Titles
	if (props.xAxisTitle) {
		c.fillText(props.xAxisTitle, padLeft + plotW / 2, padTop + plotH + 34)
	}
	if (props.yAxisTitle) {
		c.save()
		c.translate(padLeft - 55, padTop + plotH / 2)
		c.rotate(-Math.PI / 2)
		c.textAlign = 'center'
		c.fillText(props.yAxisTitle, 0, 0)
		c.restore()
	}
	c.restore()
}

const drawLegend = (c: CanvasRenderingContext2D) => {
	c.save()
	const gradW = 120
	const gradH = 10
	const x = width.value - padRight - gradW
	const y = height.value - padBottom + 10
	
	const grad = c.createLinearGradient(x, 0, x + gradW, 0)
	grad.addColorStop(0, props.colorLow || '#1e1e2e')
	grad.addColorStop(1, props.colorHigh || '#6366f1')
	
	c.fillStyle = grad
	c.fillRect(x, y, gradW, gradH)
	
	c.fillStyle = 'rgba(150,150,170,0.9)'
	c.font = '10px system-ui, sans-serif'
	c.textAlign = 'left'
	c.fillText(minVal.value.toString(), x, y + gradH + 10)
	c.textAlign = 'right'
	c.fillText(maxVal.value.toString(), x + gradW, y + gradH + 10)
	c.restore()
}

// React to cell updates, resizeTicks, dimensions, hover (shallow)
watch([renderedCells, hoveredIndex, width, height, resizeTick], draw)
watch(items, draw)

watch(isLoading, (val) => {
	if (!val) {
		nextTick(() => {
			if (canvasRef.value) {
				setupCanvas(canvasRef.value)
				draw()
			}
		})
	}
})

onMounted(async () => {
	await nextTick()
	if (containerRef.value && canvasRef.value) {
		setupCanvas(canvasRef.value)
		draw()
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
	const mx = e.clientX - rect.left
	const my = e.clientY - rect.top

	const idx = renderedCells.value.findIndex(c => 
		mx >= c.x && mx <= c.x + c.w && 
		my >= c.y && my <= c.y + c.h
	)

	if (idx !== -1) {
		const cell = renderedCells.value[idx]
		setHovered(idx)
		showTooltip(mx + 10, my - 10, cell.label, cell.item, idx)
		emit('hover-point', cell.item, idx)
	} else {
		setHovered(-1)
		hideTooltip()
	}
}

const onMouseLeave = () => {
	setHovered(-1)
	hideTooltip()
}

defineExpose({
	reload,
	exportPng: () => canvasRef.value && exportPng(canvasRef.value, 'heatmap.png'),
	exportSvg: () => svgRef.value && exportSvgFile(svgRef.value, 'heatmap.svg', canvasRef.value)
})
</script>

<style lang="scss" scoped>
.k-chart-wrapper {
	position: relative;
	user-select: none;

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
			pointer-events: none;

			.k-chart-hit-proxy {
				pointer-events: all;
				cursor: pointer;
			}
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
