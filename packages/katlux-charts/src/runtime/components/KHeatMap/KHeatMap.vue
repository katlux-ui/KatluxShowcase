<template lang="pug">
.k-chart-wrapper
	.k-chart-inner(
		ref="containerRef"
		@mousemove="onMouseMove"
		@mouseleave="onMouseLeave"
	)
		canvas(ref="canvasRef")
		svg.k-chart-svg(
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
					style="cursor: pointer"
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
			g.k-chart-labels
			// Row labels
			text(
				v-for="(row, i) in rows"
				:key="'r' + i"
				:x="padLeft - 6"
				:y="padTop + i * cellH + cellH / 2 + 4"
				text-anchor="end"
				font-size="11"
				fill="rgba(150,150,170,0.9)"
			) {{ row }}
			// Column labels
			text(
				v-for="(col, i) in cols"
				:key="'c' + i"
				:x="padLeft + i * cellW + cellW / 2"
				:y="padTop - 6"
				text-anchor="middle"
				font-size="11"
				fill="rgba(150,150,170,0.9)"
			) {{ col.length > 5 ? col.slice(0, 5) + '…' : col }}
		.k-chart-tooltip(v-if="tooltipState.visible" :style="{ left: tooltipState.x + 'px', top: tooltipState.y + 'px' }")
			slot(name="tooltip" :item="tooltipState.item" :index="tooltipState.index")
				span {{ tooltipState.content }}
</template>

<script lang="ts" setup>
import { ref, watch, computed, onMounted, nextTick } from 'vue'
import { useChartSvg } from '../../composables/useChartSvg'
import { useChartData } from '../../composables/useChartData'
import { useChartCanvas } from '../../composables/useChartCanvas'
import { useChartExport } from '../../composables/useChartExport'

const props = withDefaults(defineProps<{
	dataProvider?: any
	rowField?: string
	columnField?: string
	valueField?: string
	colorLow?: string
	colorHigh?: string
}>(), {
	rowField: 'row',
	columnField: 'column',
	valueField: 'value',
	colorLow: '#1e1e2e',
	colorHigh: '#6366f1'
})

const emit = defineEmits<{
	'click-point': [item: any, index: number]
	'hover-point': [item: any, index: number]
}>()

const containerRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const svgRef = ref<SVGSVGElement | null>(null)

const { ctx, width, height, clear, setupCanvas } = useChartCanvas()

const { hoveredIndex, tooltipState, showTooltip, hideTooltip, setHovered } = useChartSvg()
const dataRef = computed(() => props.dataProvider)
const { items } = useChartData(dataRef)
const { exportPng, exportSvg: exportSvgFile } = useChartExport()

const padLeft = 80
const padTop = 30
const padRight = 20
const padBottom = 20

const rows = computed(() => [...new Set(items.value.map(r => String(r[props.rowField])))])
const cols = computed(() => [...new Set(items.value.map(r => String(r[props.columnField])))])

const cellW = computed(() => Math.max(8, (width.value - padLeft - padRight) / (cols.value.length || 1)))
const cellH = computed(() => Math.max(8, (height.value - padTop - padBottom) / (rows.value.length || 1)))

const maxVal = computed(() => Math.max(...items.value.map(r => Number(r[props.valueField])), 1))

const hoveredCell = computed(() => {
	if (hoveredIndex.value === -1) return null
	return renderedCells.value[hoveredIndex.value]
})

const minVal = computed(() => Math.min(...items.value.map(r => Number(r[props.valueField])), 0))

const lerp = (t: number) => {
	const low = parseInt(props.colorLow.replace('#', ''), 16)
	const high = parseInt(props.colorHigh.replace('#', ''), 16)
	const lr = (low >> 16) & 0xff; const lg = (low >> 8) & 0xff; const lb = low & 0xff
	const hr = (high >> 16) & 0xff; const hg = (high >> 8) & 0xff; const hb = high & 0xff
	const r = Math.round(lr + (hr - lr) * t)
	const g = Math.round(lg + (hg - lg) * t)
	const b = Math.round(lb + (hb - lb) * t)
	return `rgb(${r},${g},${b})`
}

interface ICell { x: number; y: number; w: number; h: number; color: string; item: any; label: string }

const renderedCells = computed<ICell[]>(() => {
	const range = maxVal.value - minVal.value || 1
	return items.value.map(item => {
		const ri = rows.value.indexOf(String(item[props.rowField]))
		const ci = cols.value.indexOf(String(item[props.columnField]))
		const t = (Number(item[props.valueField]) - minVal.value) / range
		return {
			x: padLeft + ci * cellW.value,
			y: padTop + ri * cellH.value,
			w: cellW.value - 1,
			h: cellH.value - 1,
			color: lerp(t),
			item,
			label: `${item[props.rowField]} × ${item[props.columnField]}: ${item[props.valueField]}`
		}
	})
})

const draw = () => {
	if (!ctx.value) return
	clear()
	const c = ctx.value

	renderedCells.value.forEach((cell, i) => {
		const isHovered = hoveredIndex.value === i
		c.fillStyle = cell.color
		c.beginPath()
		// Simple rounded rect or square
		c.roundRect(cell.x, cell.y, cell.w, cell.h, 2)
		c.fill()
		
		if (isHovered) {
			c.strokeStyle = '#fff'
			c.lineWidth = 2
			c.stroke()
		}
	})
}

watch([renderedCells, hoveredIndex, width, height], draw)

onMounted(async () => {
	await nextTick()
	if (containerRef.value && canvasRef.value) {
		setupCanvas(canvasRef.value)
		draw()
	}
})

const onMouseMove = (e: MouseEvent) => {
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
	exportPng: () => canvasRef.value && exportPng(canvasRef.value, 'heatmap.png'),
	exportSvg: () => svgRef.value && exportSvgFile(svgRef.value, 'heatmap.svg')
})
</script>

<style lang="scss" scoped>
.k-chart-wrapper {
	position: relative; user-select: none;
	.k-chart-inner {
		width: 100%;
		height: 400px;
		position: relative;
		.k-chart-svg {
			pointer-events: none;
			position: absolute;
			top: 0;
			left: 0;
			width: 100%;
			height: 100%;
			display: block;
			overflow: visible;
			.k-chart-hit-proxy {
				pointer-events: all;
				cursor: pointer;
			}
		}
	}
	.k-chart-tooltip { position: absolute; background: var(--bg-color-elevated, #1e1e2e); color: var(--text-color-primary, #cdd6f4); border: 1px solid var(--border-color-medium, #45475a); border-radius: 8px; padding: 6px 10px; font-size: 12px; pointer-events: none; z-index: 20; white-space: nowrap; box-shadow: 0 4px 12px rgba(0,0,0,0.3); }
}
</style>
