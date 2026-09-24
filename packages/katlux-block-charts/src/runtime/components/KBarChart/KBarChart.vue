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
		KButton(size="small" @click="resetZoom" title="Reset") ↺
	.k-chart-inner(ref="containerRef")
		KLoader(:loading="isLoading" overlay)
		canvas(ref="canvasRef" v-show="!isLoading")
		svg.k-chart-svg(v-show="!isLoading" ref="svgRef" :width="width" :height="height")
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
		.k-chart-tooltip(v-if="tooltipState.visible && !isLoading" :style="tooltipStyle")
			slot(name="tooltip" :item="tooltipState.item" :index="tooltipState.index")
				span {{ tooltipState.content }}
</template>

<script lang="ts" setup>
import { ref, watch, computed, onMounted, nextTick, useId, isRef } from 'vue'
import { useChartCanvas } from '../../composables/useChartCanvas'
import { useChartSvg } from '../../composables/useChartSvg'
import { useChartData } from '../../composables/useChartData'
import { useChartViewport } from '../../composables/useChartViewport'
import { useChartAnimation, easeOut } from '../../composables/useChartAnimation'
import { useChartExport } from '../../composables/useChartExport'
import { cleanNumber, safeMax, safeMin } from '../../composables/chartUtils'

const clipId = useId()

const props = withDefaults(defineProps<{
	dataProvider?: any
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
	const map = new Map<string, any[]>()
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

interface IBarRect { x: number; y: number; w: number; h: number; item: any; label: string }
const hitBars = ref<IBarRect[]>([])

const hoveredBar = computed(() => {
	if (hoveredIndex.value === -1) return null
	return hitBars.value[hoveredIndex.value]
})

const draw = () => {
	if (!ctx.value) return
	clear(props.backgroundColor)
	const c = ctx.value
	const p = props.animated ? easeOut(progress.value) : 1
	const bars: IBarRect[] = []

	const isHorizontal = props.orientation === 'horizontal'
	const catCount = visibleCategories.value.length
	const gCount = groups.value.length || 1

	if (isHorizontal) {
		// HORIZONTAL ORIENTATION
		const catHeight = plotHeight.value / (catCount || 1)
		let barHeight = catHeight * 0.7
		if (props.mode === 'clustered' && gCount > 1) {
			barHeight = (catHeight * 0.8) / gCount
		}

		// Grid & X labels (values on X axis)
		const xZero = plotLeft + ((0 - minValue.value) / valueRange.value) * plotWidth.value

		c.save()
		c.strokeStyle = 'rgba(100,100,120,0.1)'
		c.lineWidth = 1
		c.fillStyle = 'rgba(150,150,170,0.8)'
		c.font = '11px system-ui, sans-serif'
		c.textAlign = 'center'
		for (let i = 0; i <= 5; i++) {
			const val = minValue.value + (valueRange.value / 5) * i
			const x = plotLeft + ((val - minValue.value) / valueRange.value) * plotWidth.value
			c.beginPath(); c.moveTo(x, plotTop); c.lineTo(x, plotTop + plotHeight.value); c.stroke()
			c.fillText(val.toFixed(0), x, plotTop + plotHeight.value + 16)
		}

		if (minValue.value < 0) {
			c.strokeStyle = 'rgba(150,150,170,0.4)'
			c.beginPath(); c.moveTo(xZero, plotTop); c.lineTo(xZero, plotTop + plotHeight.value); c.stroke()
		}

		// Y axis category lines
		c.strokeStyle = 'rgba(100,100,120,0.05)'
		for (let i = 0; i <= catCount; i++) {
			const y = plotTop + i * catHeight
			c.beginPath(); c.moveTo(plotLeft, y); c.lineTo(plotLeft + plotWidth.value, y); c.stroke()
		}

		// Axis border lines
		c.strokeStyle = 'rgba(150,150,170,0.5)'
		c.beginPath(); c.moveTo(plotLeft, plotTop + plotHeight.value); c.lineTo(plotLeft + plotWidth.value, plotTop + plotHeight.value); c.stroke()
		c.beginPath(); c.moveTo(plotLeft, plotTop); c.lineTo(plotLeft, plotTop + plotHeight.value); c.stroke()
		c.restore()

		// Clipping
		c.save()
		c.beginPath()
		c.rect(plotLeft, plotTop, plotWidth.value, plotHeight.value)
		c.clip()

		visibleCategories.value.forEach((cat, catIdx) => {
			const catItems = categoryMap.value.get(cat) || []
			const catY = plotTop + catIdx * catHeight

			if (props.mode === 'stacked') {
				let xOffsetPos = 0
				let xOffsetNeg = 0
				groups.value.forEach((group, gIdx) => {
					const item = catItems.find(r => String(r[props.groupField] ?? 'default') === group)
					if (!item) return
					const rawVal = cleanNumber(item[props.valueField])
					const bw = (Math.abs(rawVal) * p / valueRange.value) * plotWidth.value
					let bx = xZero
					if (rawVal >= 0) {
						bx = xZero + (xOffsetPos * p / valueRange.value) * plotWidth.value
						xOffsetPos += rawVal
					} else {
						xOffsetNeg += Math.abs(rawVal)
						bx = xZero - (xOffsetNeg * p / valueRange.value) * plotWidth.value
					}
					const by = catY + (catHeight - barHeight) / 2
					const isHovered = hoveredIndex.value === bars.length
					const color = props.colors[gIdx % props.colors.length]
					c.fillStyle = isHovered ? color : color + 'dd'
					c.fillRect(bx, by, bw, barHeight)
					c.strokeStyle = 'rgba(255,255,255,0.3)'
					c.lineWidth = 1
					c.strokeRect(bx, by, bw, barHeight)
					bars.push({ x: bx, y: by, w: bw, h: barHeight, item, label: `${cat} (${group}): ${item[props.valueField]}` })
				})
			} else if (props.mode === 'simple') {
				const item = catItems[0]
				if (item) {
					const isHovered = hoveredIndex.value === bars.length
					const rawVal = cleanNumber(item[props.valueField])
					const bw = (Math.abs(rawVal) * p / valueRange.value) * plotWidth.value
					const bx = rawVal >= 0 ? xZero : xZero - bw
					const by = catY + (catHeight - barHeight) / 2
					const color = props.colors[0] || '#6366f1'
					c.fillStyle = isHovered ? color : color + 'dd'
					c.fillRect(bx, by, bw, barHeight)
					bars.push({ x: bx, y: by, w: bw, h: barHeight, item, label: `${cat}: ${item[props.valueField]}` })
				}
			} else {
				// Clustered
				groups.value.forEach((group, gIdx) => {
					const item = catItems.find(r => String(r[props.groupField] ?? 'default') === group)
					if (!item) return
					const isHovered = hoveredIndex.value === bars.length
					const rawVal = cleanNumber(item[props.valueField])
					const bw = (Math.abs(rawVal) * p / valueRange.value) * plotWidth.value
					const bx = rawVal >= 0 ? xZero : xZero - bw
					const gCountTotal = groups.value.length
					const totalBarsH = gCountTotal * barHeight + (gCountTotal - 1) * 2
					const startY = catY + (catHeight - totalBarsH) / 2
					const by = startY + gIdx * (barHeight + 2)
					const color = props.colors[gIdx % props.colors.length]
					c.fillStyle = isHovered ? color : color + 'dd'
					c.fillRect(bx, by, bw, barHeight)
					bars.push({ x: bx, y: by, w: bw, h: barHeight, item, label: `${cat} (${group}): ${item[props.valueField]}` })
				})
			}
		})
		c.restore()

		// Y labels (categories on Y axis)
		c.save()
		c.fillStyle = 'rgba(150,150,170,0.9)'
		c.font = '11px system-ui, sans-serif'
		c.textAlign = 'right'
		visibleCategories.value.forEach((cat, catIdx) => {
			const catY = plotTop + catIdx * catHeight
			const label = cat.length > 10 ? cat.slice(0, 10) + '…' : cat
			c.fillText(label, plotLeft - 8, catY + catHeight / 2 + 4)
		})
		c.restore()
	} else {
		// VERTICAL ORIENTATION (default)
		const catWidth = plotWidth.value / (catCount || 1)
		let barWidth = catWidth * 0.7
		if (props.mode === 'clustered' && gCount > 1) {
			barWidth = (catWidth * 0.8) / gCount
		}

		// Grid & Y labels
		const yZero = plotTop + plotHeight.value - ((0 - minValue.value) / valueRange.value) * plotHeight.value

		c.save()
		c.strokeStyle = 'rgba(100,100,120,0.1)'
		c.lineWidth = 1
		c.fillStyle = 'rgba(150,150,170,0.8)'
		c.font = '11px system-ui, sans-serif'
		c.textAlign = 'right'
		for (let i = 0; i <= 5; i++) {
			const val = minValue.value + (valueRange.value / 5) * i
			const y = plotTop + plotHeight.value - ((val - minValue.value) / valueRange.value) * plotHeight.value
			c.beginPath(); c.moveTo(plotLeft, y); c.lineTo(plotLeft + plotWidth.value, y); c.stroke()
			c.fillText(val.toFixed(0), plotLeft - 8, y + 4)
		}

		if (minValue.value < 0) {
			c.strokeStyle = 'rgba(150,150,170,0.4)'
			c.beginPath(); c.moveTo(plotLeft, yZero); c.lineTo(plotLeft + plotWidth.value, yZero); c.stroke()
		}
		
		// Vertical grid
		c.strokeStyle = 'rgba(100,100,120,0.05)'
		for (let i = 0; i <= catCount; i++) {
			const x = plotLeft + i * catWidth
			c.beginPath(); c.moveTo(x, plotTop); c.lineTo(x, plotTop + plotHeight.value); c.stroke()
		}

		// Lines
		c.strokeStyle = 'rgba(150,150,170,0.5)'
		c.beginPath(); c.moveTo(plotLeft, plotTop + plotHeight.value); c.lineTo(plotLeft + plotWidth.value, plotTop + plotHeight.value); c.stroke()
		c.beginPath(); c.moveTo(plotLeft, plotTop); c.lineTo(plotLeft, plotTop + plotHeight.value); c.stroke()
		c.restore()

		// Clipping for plot area
		c.save()
		c.beginPath()
		c.rect(plotLeft, plotTop, plotWidth.value, plotHeight.value)
		c.clip()

		// Draw bars per visible category
		visibleCategories.value.forEach((cat, catIdx) => {
			const catItems = categoryMap.value.get(cat) || []
			const catX = plotLeft + catIdx * catWidth

			if (props.mode === 'stacked') {
				let yOffsetPos = 0
				let yOffsetNeg = 0
				groups.value.forEach((group, gIdx) => {
					const item = catItems.find(r => String(r[props.groupField] ?? 'default') === group)
					if (!item) return
					const rawVal = cleanNumber(item[props.valueField])
					const bh = (Math.abs(rawVal) * p / valueRange.value) * plotHeight.value
					const bx = catX + (catWidth - barWidth) / 2
					let by = yZero
					if (rawVal >= 0) {
						yOffsetPos += rawVal
						by = yZero - (yOffsetPos * p / valueRange.value) * plotHeight.value
					} else {
						by = yZero + (yOffsetNeg * p / valueRange.value) * plotHeight.value
						yOffsetNeg += Math.abs(rawVal)
					}
					const isHovered = hoveredIndex.value === bars.length
					const color = props.colors[gIdx % props.colors.length]
					c.fillStyle = isHovered ? color : color + 'dd'
					c.fillRect(bx, by, barWidth, bh)
					
					c.strokeStyle = 'rgba(255,255,255,0.3)'
					c.lineWidth = 1
					c.strokeRect(bx, by, barWidth, bh)
					
					bars.push({ x: bx, y: by, w: barWidth, h: bh, item, label: `${cat} (${group}): ${item[props.valueField]}` })
				})
			} else if (props.mode === 'simple') {
				const item = catItems[0]
				if (item) {
					const isHovered = hoveredIndex.value === bars.length
					const rawVal = cleanNumber(item[props.valueField])
					const bh = (Math.abs(rawVal) * p / valueRange.value) * plotHeight.value
					const bx = catX + (catWidth - barWidth) / 2
					const by = rawVal >= 0 ? yZero - bh : yZero
					const color = props.colors[0] || '#6366f1'
					c.fillStyle = isHovered ? color : color + 'dd'
					c.fillRect(bx, by, barWidth, bh)
					bars.push({ x: bx, y: by, w: barWidth, h: bh, item, label: `${cat}: ${item[props.valueField]}` })
				}
			} else {
				// Clustered
				groups.value.forEach((group, gIdx) => {
					const item = catItems.find(r => String(r[props.groupField] ?? 'default') === group)
					if (!item) return
					const isHovered = hoveredIndex.value === bars.length
					const rawVal = cleanNumber(item[props.valueField])
					const bh = (Math.abs(rawVal) * p / valueRange.value) * plotHeight.value
					
					const gCountTotal = groups.value.length
					const totalBarsW = gCountTotal * barWidth + (gCountTotal - 1) * 2
					const startX = catX + (catWidth - totalBarsW) / 2
					const bx = startX + gIdx * (barWidth + 2)
					const by = rawVal >= 0 ? yZero - bh : yZero
					
					const color = props.colors[gIdx % props.colors.length]
					c.fillStyle = isHovered ? color : color + 'dd'
					c.fillRect(bx, by, barWidth, bh)
					bars.push({ x: bx, y: by, w: barWidth, h: bh, item, label: `${cat} (${group}): ${item[props.valueField]}` })
				})
			}
		})
		c.restore()

		// X labels
		c.save()
		c.fillStyle = 'rgba(150,150,170,0.9)'
		c.font = '11px system-ui, sans-serif'
		c.textAlign = 'center'
		visibleCategories.value.forEach((cat, catIdx) => {
			const catX = plotLeft + catIdx * catWidth
			const label = cat.length > 10 ? cat.slice(0, 10) + '…' : cat
			c.fillText(label, catX + catWidth / 2, plotTop + plotHeight.value + 18)
		})
		c.restore()
	}

	// Axis Titles
	c.save()
	c.fillStyle = 'rgba(120,120,140,0.8)'
	if (props.xAxisTitle) {
		c.textAlign = 'center'
		c.fillText(props.xAxisTitle, plotLeft + plotWidth.value / 2, plotTop + plotHeight.value + 38)
	}
	if (props.yAxisTitle) {
		c.translate(plotLeft - 40, plotTop + plotHeight.value / 2)
		c.rotate(-Math.PI / 2)
		c.textAlign = 'center'
		c.fillText(props.yAxisTitle, 0, 0)
	}
	c.restore()

	hitBars.value = bars
	if (props.showLegend) {
		drawLegend(c)
	}
}

const drawLegend = (c: CanvasRenderingContext2D) => {
	c.save()
	c.font = '11px system-ui, sans-serif'
	c.textAlign = 'left'
	c.textBaseline = 'middle'
	
	let xOffset = plotLeft
	const yPos = plotTop + plotHeight.value + 35

	groups.value.forEach((group, i) => {
		const color = props.colors[i % props.colors.length]
		c.fillStyle = color
		c.fillRect(xOffset, yPos - 4, 10, 8)
		
		c.fillStyle = 'rgba(150,150,170,0.9)'
		const label = group === 'default' ? 'Series' : group
		c.fillText(label, xOffset + 15, yPos)
		xOffset += c.measureText(label).width + 35
	})
	c.restore()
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
	zoomIn: viewport.zoomIn, zoomOut: viewport.zoomOut, resetZoom: viewport.resetZoom,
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
