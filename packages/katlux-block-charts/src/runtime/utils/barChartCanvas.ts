import { cleanNumber, readChartField } from '../composables/chartUtils'
import { drawAxisBorderLines, drawAxisTitles, drawChartLegend } from './canvasDrawHelpers'
import type { TChartRecord } from '../types/chart'

export interface IBarRect<T = TChartRecord> {
	x: number
	y: number
	w: number
	h: number
	item: T
	label: string
}

export interface IBarChartDrawParams<T = TChartRecord> {
	ctx: CanvasRenderingContext2D
	plotLeft: number
	plotTop: number
	plotWidth: number
	plotHeight: number
	progress: number
	orientation: 'vertical' | 'horizontal'
	mode: 'simple' | 'stacked' | 'clustered'
	visibleCategories: string[]
	groups: string[]
	categoryMap: Map<string, T[]>
	groupField: string
	valueField: string
	minValue: number
	valueRange: number
	colors: string[]
	hoveredIndex: number
	showLegend: boolean
	xAxisTitle?: string
	yAxisTitle?: string
}

function paintBar(
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	color: string,
	isHovered: boolean,
	withStroke: boolean
): void {
	c.fillStyle = isHovered ? color : color + 'dd'
	c.fillRect(x, y, w, h)
	if (withStroke) {
		c.strokeStyle = 'rgba(255,255,255,0.3)'
		c.lineWidth = 1
		c.strokeRect(x, y, w, h)
	}
}

function formatCategoryLabel(cat: string): string {
	return cat.length > 10 ? cat.slice(0, 10) + '…' : cat
}

function drawHorizontalBarChart<T = TChartRecord>(p: IBarChartDrawParams<T>, bars: IBarRect<T>[]): void {
	const {
		ctx: c, plotLeft, plotTop, plotWidth, plotHeight, progress, mode,
		visibleCategories, groups, categoryMap, groupField, valueField,
		minValue, valueRange, colors, hoveredIndex
	} = p

	const catCount = visibleCategories.length
	const gCount = groups.length || 1
	const catHeight = plotHeight / (catCount || 1)
	let barHeight = catHeight * 0.7
	if (mode === 'clustered' && gCount > 1) {
		barHeight = (catHeight * 0.8) / gCount
	}

	const xZero = plotLeft + ((0 - minValue) / valueRange) * plotWidth

	c.save()
	c.strokeStyle = 'rgba(100,100,120,0.1)'
	c.lineWidth = 1
	c.fillStyle = 'rgba(150,150,170,0.8)'
	c.font = '11px system-ui, sans-serif'
	c.textAlign = 'center'
	for (let i = 0; i <= 5; i++) {
		const val = minValue + (valueRange / 5) * i
		const x = plotLeft + ((val - minValue) / valueRange) * plotWidth
		c.beginPath(); c.moveTo(x, plotTop); c.lineTo(x, plotTop + plotHeight); c.stroke()
		c.fillText(val.toFixed(0), x, plotTop + plotHeight + 16)
	}

	if (minValue < 0) {
		c.strokeStyle = 'rgba(150,150,170,0.4)'
		c.beginPath(); c.moveTo(xZero, plotTop); c.lineTo(xZero, plotTop + plotHeight); c.stroke()
	}

	c.strokeStyle = 'rgba(100,100,120,0.05)'
	for (let i = 0; i <= catCount; i++) {
		const y = plotTop + i * catHeight
		c.beginPath(); c.moveTo(plotLeft, y); c.lineTo(plotLeft + plotWidth, y); c.stroke()
	}

	c.strokeStyle = 'rgba(150,150,170,0.5)'
	drawAxisBorderLines(c, plotLeft, plotTop, plotWidth, plotHeight)
	c.restore()

	c.save()
	c.beginPath()
	c.rect(plotLeft, plotTop, plotWidth, plotHeight)
	c.clip()

	visibleCategories.forEach((cat, catIdx) => {
		const catItems = categoryMap.get(cat) || []
		const catY = plotTop + catIdx * catHeight

		if (mode === 'stacked') {
			let xOffsetPos = 0
			let xOffsetNeg = 0
			groups.forEach((group, gIdx) => {
				const item = catItems.find(r => String(readChartField(r, groupField) ?? 'default') === group)
				if (!item) return
				const rawVal = cleanNumber(readChartField(item, valueField))
				const bw = (Math.abs(rawVal) * progress / valueRange) * plotWidth
				let bx = xZero
				if (rawVal >= 0) {
					bx = xZero + (xOffsetPos * progress / valueRange) * plotWidth
					xOffsetPos += rawVal
				} else {
					xOffsetNeg += Math.abs(rawVal)
					bx = xZero - (xOffsetNeg * progress / valueRange) * plotWidth
				}
				const by = catY + (catHeight - barHeight) / 2
				const color = colors[gIdx % colors.length]
				paintBar(c, bx, by, bw, barHeight, color, hoveredIndex === bars.length, true)
				bars.push({ x: bx, y: by, w: bw, h: barHeight, item, label: `${cat} (${group}): ${readChartField(item, valueField)}` })
			})
		} else if (mode === 'simple') {
			const item = catItems[0]
			if (item) {
				const rawVal = cleanNumber(readChartField(item, valueField))
				const bw = (Math.abs(rawVal) * progress / valueRange) * plotWidth
				const bx = rawVal >= 0 ? xZero : xZero - bw
				const by = catY + (catHeight - barHeight) / 2
				const color = colors[0] || '#6366f1'
				paintBar(c, bx, by, bw, barHeight, color, hoveredIndex === bars.length, false)
				bars.push({ x: bx, y: by, w: bw, h: barHeight, item, label: `${cat}: ${readChartField(item, valueField)}` })
			}
		} else {
			groups.forEach((group, gIdx) => {
				const item = catItems.find(r => String(readChartField(r, groupField) ?? 'default') === group)
				if (!item) return
				const rawVal = cleanNumber(readChartField(item, valueField))
				const bw = (Math.abs(rawVal) * progress / valueRange) * plotWidth
				const bx = rawVal >= 0 ? xZero : xZero - bw
				const gCountTotal = groups.length
				const totalBarsH = gCountTotal * barHeight + (gCountTotal - 1) * 2
				const startY = catY + (catHeight - totalBarsH) / 2
				const by = startY + gIdx * (barHeight + 2)
				const color = colors[gIdx % colors.length]
				paintBar(c, bx, by, bw, barHeight, color, hoveredIndex === bars.length, false)
				bars.push({ x: bx, y: by, w: bw, h: barHeight, item, label: `${cat} (${group}): ${readChartField(item, valueField)}` })
			})
		}
	})
	c.restore()

	c.save()
	c.fillStyle = 'rgba(150,150,170,0.9)'
	c.font = '11px system-ui, sans-serif'
	c.textAlign = 'right'
	visibleCategories.forEach((cat, catIdx) => {
		const catY = plotTop + catIdx * catHeight
		c.fillText(formatCategoryLabel(cat), plotLeft - 8, catY + catHeight / 2 + 4)
	})
	c.restore()
}

function drawVerticalBarChart<T = TChartRecord>(p: IBarChartDrawParams<T>, bars: IBarRect<T>[]): void {
	const {
		ctx: c, plotLeft, plotTop, plotWidth, plotHeight, progress, mode,
		visibleCategories, groups, categoryMap, groupField, valueField,
		minValue, valueRange, colors, hoveredIndex
	} = p

	const catCount = visibleCategories.length
	const gCount = groups.length || 1
	const catWidth = plotWidth / (catCount || 1)
	let barWidth = catWidth * 0.7
	if (mode === 'clustered' && gCount > 1) {
		barWidth = (catWidth * 0.8) / gCount
	}

	const yZero = plotTop + plotHeight - ((0 - minValue) / valueRange) * plotHeight

	c.save()
	c.strokeStyle = 'rgba(100,100,120,0.1)'
	c.lineWidth = 1
	c.fillStyle = 'rgba(150,150,170,0.8)'
	c.font = '11px system-ui, sans-serif'
	c.textAlign = 'right'
	for (let i = 0; i <= 5; i++) {
		const val = minValue + (valueRange / 5) * i
		const y = plotTop + plotHeight - ((val - minValue) / valueRange) * plotHeight
		c.beginPath(); c.moveTo(plotLeft, y); c.lineTo(plotLeft + plotWidth, y); c.stroke()
		c.fillText(val.toFixed(0), plotLeft - 8, y + 4)
	}

	if (minValue < 0) {
		c.strokeStyle = 'rgba(150,150,170,0.4)'
		c.beginPath(); c.moveTo(plotLeft, yZero); c.lineTo(plotLeft + plotWidth, yZero); c.stroke()
	}

	c.strokeStyle = 'rgba(100,100,120,0.05)'
	for (let i = 0; i <= catCount; i++) {
		const x = plotLeft + i * catWidth
		c.beginPath(); c.moveTo(x, plotTop); c.lineTo(x, plotTop + plotHeight); c.stroke()
	}

	c.strokeStyle = 'rgba(150,150,170,0.5)'
	drawAxisBorderLines(c, plotLeft, plotTop, plotWidth, plotHeight)
	c.restore()

	c.save()
	c.beginPath()
	c.rect(plotLeft, plotTop, plotWidth, plotHeight)
	c.clip()

	visibleCategories.forEach((cat, catIdx) => {
		const catItems = categoryMap.get(cat) || []
		const catX = plotLeft + catIdx * catWidth

		if (mode === 'stacked') {
			let yOffsetPos = 0
			let yOffsetNeg = 0
			groups.forEach((group, gIdx) => {
				const item = catItems.find(r => String(readChartField(r, groupField) ?? 'default') === group)
				if (!item) return
				const rawVal = cleanNumber(readChartField(item, valueField))
				const bh = (Math.abs(rawVal) * progress / valueRange) * plotHeight
				const bx = catX + (catWidth - barWidth) / 2
				let by = yZero
				if (rawVal >= 0) {
					yOffsetPos += rawVal
					by = yZero - (yOffsetPos * progress / valueRange) * plotHeight
				} else {
					by = yZero + (yOffsetNeg * progress / valueRange) * plotHeight
					yOffsetNeg += Math.abs(rawVal)
				}
				const color = colors[gIdx % colors.length]
				paintBar(c, bx, by, barWidth, bh, color, hoveredIndex === bars.length, true)
				bars.push({ x: bx, y: by, w: barWidth, h: bh, item, label: `${cat} (${group}): ${readChartField(item, valueField)}` })
			})
		} else if (mode === 'simple') {
			const item = catItems[0]
			if (item) {
				const rawVal = cleanNumber(readChartField(item, valueField))
				const bh = (Math.abs(rawVal) * progress / valueRange) * plotHeight
				const bx = catX + (catWidth - barWidth) / 2
				const by = rawVal >= 0 ? yZero - bh : yZero
				const color = colors[0] || '#6366f1'
				paintBar(c, bx, by, barWidth, bh, color, hoveredIndex === bars.length, false)
				bars.push({ x: bx, y: by, w: barWidth, h: bh, item, label: `${cat}: ${readChartField(item, valueField)}` })
			}
		} else {
			groups.forEach((group, gIdx) => {
				const item = catItems.find(r => String(readChartField(r, groupField) ?? 'default') === group)
				if (!item) return
				const rawVal = cleanNumber(readChartField(item, valueField))
				const bh = (Math.abs(rawVal) * progress / valueRange) * plotHeight
				const gCountTotal = groups.length
				const totalBarsW = gCountTotal * barWidth + (gCountTotal - 1) * 2
				const startX = catX + (catWidth - totalBarsW) / 2
				const bx = startX + gIdx * (barWidth + 2)
				const by = rawVal >= 0 ? yZero - bh : yZero
				const color = colors[gIdx % colors.length]
				paintBar(c, bx, by, barWidth, bh, color, hoveredIndex === bars.length, false)
				bars.push({ x: bx, y: by, w: barWidth, h: bh, item, label: `${cat} (${group}): ${readChartField(item, valueField)}` })
			})
		}
	})
	c.restore()

	c.save()
	c.fillStyle = 'rgba(150,150,170,0.9)'
	c.font = '11px system-ui, sans-serif'
	c.textAlign = 'center'
	visibleCategories.forEach((cat, catIdx) => {
		const catX = plotLeft + catIdx * catWidth
		c.fillText(formatCategoryLabel(cat), catX + catWidth / 2, plotTop + plotHeight + 18)
	})
	c.restore()
}

export function drawBarChartScene<T = TChartRecord>(params: IBarChartDrawParams<T>): IBarRect<T>[] {
	const bars: IBarRect<T>[] = []
	if (params.orientation === 'horizontal') {
		drawHorizontalBarChart(params, bars)
	} else {
		drawVerticalBarChart(params, bars)
	}

	drawAxisTitles(
		params.ctx,
		params.plotLeft,
		params.plotTop,
		params.plotWidth,
		params.plotHeight,
		params.xAxisTitle,
		params.yAxisTitle,
		38
	)

	if (params.showLegend) {
		drawChartLegend(
			params.ctx,
			params.groups,
			params.colors,
			params.plotLeft,
			params.plotTop + params.plotHeight + 35,
			'rect'
		)
	}

	return bars
}

