import { type Ref } from 'vue'
import { parseValue, type IChartAxesContext } from './useChartAxes'

export function useChartHitTest() {
	/**
	 * Finds the nearest item based on X-coordinate.
	 * Optimized for Line and Area charts where points are usually ordered by X.
	 */
	const findNearestX = (
		items: any[],
		mouseX: number,
		xField: string,
		axes: IChartAxesContext,
		xValueGetter?: (item: any, index?: number) => number
	): { item: any; index: number } | null => {
		if (!items.length) return null

		// Convert pixel mouseX to data-space
		const dataX = axes.fromX(mouseX)
		const getX = xValueGetter ?? ((item: any, i?: number) => parseValue(item[xField], i))

		let nearestIdx = 0
		let minDiff = Math.abs(getX(items[0], 0) - dataX)

		// Basic linear search
		for (let i = 1; i < items.length; i++) {
			const val = getX(items[i], i)
			const diff = Math.abs(val - dataX)
			if (diff < minDiff) {
				minDiff = diff
				nearestIdx = i
			}
		}

		return { item: items[nearestIdx], index: nearestIdx }
	}

	/**
	 * Finds the nearest item based on Euclidean distance.
	 * Used for Scatter and Bubble charts.
	 */
	const findNearestEuclidean = (
		items: any[],
		mouseX: number,
		mouseY: number,
		axes: IChartAxesContext,
		xField: string,
		yField: string,
		threshold: number = 20,
		xValueGetter?: (item: any, index: number) => number
	): { item: any; index: number } | null => {
		if (!items.length) return null

		let nearestIdx = -1
		let minDistanceSq = threshold * threshold

		items.forEach((item, i) => {
			const xVal = xValueGetter ? xValueGetter(item, i) : parseValue(item[xField], i)
			const px = axes.toX(xVal)
			const py = axes.toY(parseValue(item[yField]))

			const dx = mouseX - px
			const dy = mouseY - py
			const distSq = dx * dx + dy * dy

			if (distSq < minDistanceSq) {
				minDistanceSq = distSq
				nearestIdx = i
			}
		})

		return nearestIdx !== -1 ? { item: items[nearestIdx], index: nearestIdx } : null
	}

	return {
		findNearestX,
		findNearestEuclidean
	}
}
