import { isRef, type Ref } from 'vue'
import type { IChartAxesContext } from '../composables/useChartAxes'

export type TXAxisType = 'datetime' | 'category' | 'linear'

/**
 * Resolves combined loading state from composable loading and optional provider flags.
 */
export function resolveChartLoadingState(dataProvider: any, dataLoading: boolean): boolean {
	if (!dataProvider) return dataLoading
	const rawLoading = dataProvider.loading !== undefined
		? (isRef(dataProvider.loading) ? dataProvider.loading.value : (dataProvider.loading?.value ?? dataProvider.loading))
		: false
	const rawInitial = dataProvider.initialLoad !== undefined
		? (isRef(dataProvider.initialLoad) ? dataProvider.initialLoad.value : (dataProvider.initialLoad?.value ?? dataProvider.initialLoad))
		: false
	return Boolean(dataLoading || rawLoading || rawInitial)
}

/**
 * Resolves loading from a Ref wrapper cleanly inside computed properties.
 */
export function isChartProviderLoading(dataProvider: any, dataLoadingRef: Ref<boolean>): boolean {
	return resolveChartLoadingState(dataProvider, dataLoadingRef.value)
}

export function drawChartGrid(
	c: CanvasRenderingContext2D,
	plotLeft: number,
	plotTop: number,
	plotWidth: number,
	plotHeight: number,
	steps = 6
): void {
	c.save()
	c.strokeStyle = 'rgba(100,100,120,0.1)'
	c.lineWidth = 1

	for (let i = 0; i <= steps; i++) {
		const y = plotTop + (plotHeight / steps) * i
		c.beginPath()
		c.moveTo(plotLeft, y)
		c.lineTo(plotLeft + plotWidth, y)
		c.stroke()
	}

	for (let i = 0; i <= steps; i++) {
		const x = plotLeft + (plotWidth / steps) * i
		c.beginPath()
		c.moveTo(x, plotTop)
		c.lineTo(x, plotTop + plotHeight)
		c.stroke()
	}
	c.restore()
}

export function drawAxisBorderLines(
	c: CanvasRenderingContext2D,
	plotLeft: number,
	plotTop: number,
	plotWidth: number,
	plotHeight: number
): void {
	c.beginPath()
	c.moveTo(plotLeft, plotTop + plotHeight)
	c.lineTo(plotLeft + plotWidth, plotTop + plotHeight)
	c.stroke()

	c.beginPath()
	c.moveTo(plotLeft, plotTop)
	c.lineTo(plotLeft, plotTop + plotHeight)
	c.stroke()
}

export function drawAxisTitles(
	c: CanvasRenderingContext2D,
	plotLeft: number,
	plotTop: number,
	plotWidth: number,
	plotHeight: number,
	xAxisTitle?: string,
	yAxisTitle?: string,
	xTitleOffset = 34
): void {
	if (!xAxisTitle && !yAxisTitle) return
	c.save()
	c.fillStyle = 'rgba(120,120,140,0.8)'
	if (xAxisTitle) {
		c.textAlign = 'center'
		c.fillText(xAxisTitle, plotLeft + plotWidth / 2, plotTop + plotHeight + xTitleOffset)
	}
	if (yAxisTitle) {
		c.save()
		c.translate(plotLeft - 40, plotTop + plotHeight / 2)
		c.rotate(-Math.PI / 2)
		c.textAlign = 'center'
		c.fillText(yAxisTitle, 0, 0)
		c.restore()
	}
	c.restore()
}

export function drawChartLegend(
	c: CanvasRenderingContext2D,
	keys: string[],
	colors: string[],
	xStart: number,
	yPos: number,
	shape: 'rect' | 'circle' = 'rect'
): void {
	c.save()
	c.font = '11px system-ui, sans-serif'
	c.textAlign = 'left'
	c.textBaseline = 'middle'

	let xOffset = xStart
	keys.forEach((key, i) => {
		const color = colors[i % colors.length]
		c.fillStyle = color
		if (shape === 'circle') {
			c.beginPath()
			c.arc(xOffset + 5, yPos, 4, 0, Math.PI * 2)
			c.fill()
		} else {
			c.fillRect(xOffset, yPos - 4, 10, 8)
		}

		c.fillStyle = 'rgba(150,150,170,0.9)'
		const label = key === 'default' ? 'Series' : key
		c.fillText(label, xOffset + 15, yPos)
		xOffset += c.measureText(label).width + 35
	})
	c.restore()
}

export interface IXYAxesDrawParams {
	axes: IChartAxesContext
	xAxisType: TXAxisType
	isAllMidnight: boolean
	categoryList: string[]
	yMin: number
	yMax: number
	toY: (val: number) => number
	xAxisTitle?: string
	yAxisTitle?: string
}

export function drawXYSeriesAxes(c: CanvasRenderingContext2D, params: IXYAxesDrawParams): void {
	const { axes, xAxisType, isAllMidnight, categoryList, yMin, yMax, toY, xAxisTitle, yAxisTitle } = params
	const plotLeft = axes.plotLeft
	const plotTop = axes.plotTop
	const plotWidth = axes.plotWidth.value
	const plotHeight = axes.plotHeight.value

	c.save()
	c.strokeStyle = 'rgba(150,150,170,0.5)'
	c.lineWidth = 1
	c.fillStyle = 'rgba(150,150,170,0.8)'
	c.font = '11px system-ui, sans-serif'

	// Y axis labels
	c.textAlign = 'right'
	const ySteps = 5
	for (let i = 0; i <= ySteps; i++) {
		const val = yMin + (yMax - yMin) * (i / ySteps)
		c.fillText(val.toFixed(1), plotLeft - 8, toY(val) + 4)
	}

	// X axis labels
	c.textAlign = 'center'
	if (xAxisType === 'category') {
		const count = categoryList.length
		if (count > 0) {
			const xSteps = Math.min(10, count - 1)
			const stepSize = xSteps > 0 ? (count - 1) / xSteps : 1
			for (let i = 0; i <= xSteps; i++) {
				const idx = Math.round(i * stepSize)
				const x = axes.toX(idx)
				const label = categoryList[idx] ?? ''
				c.fillText(label, x, plotTop + plotHeight + 16)
			}
		}
	} else {
		const xSteps = 5
		const xMin = axes.xMin.value
		const xMax = axes.xMax.value
		for (let i = 0; i <= xSteps; i++) {
			const val = xMin + (xMax - xMin) * (i / xSteps)
			const x = axes.toX(val)

			let label: string
			if (xAxisType === 'datetime') {
				label = isAllMidnight
					? new Date(val).toLocaleDateString([], { month: 'short', day: 'numeric' })
					: new Date(val).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
			} else {
				label = val.toFixed(1)
			}

			c.fillText(label, x, plotTop + plotHeight + 16)
		}
	}

	drawAxisBorderLines(c, plotLeft, plotTop, plotWidth, plotHeight)
	drawAxisTitles(c, plotLeft, plotTop, plotWidth, plotHeight, xAxisTitle, yAxisTitle, 34)
	c.restore()
}

