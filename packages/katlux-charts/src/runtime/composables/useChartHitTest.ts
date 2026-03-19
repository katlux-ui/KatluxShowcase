import { type Ref } from 'vue'
import { parseValue, type IChartAxesContext } from './useChartAxes'

export function useChartHitTest() {
	/**
	 * Finds the nearest item based on X-coordinate.
	 * Optimized for Line and Area charts where points are usually ordered by X.
	 */
	const findNearestX = (items: any[], mouseX: number, xField: string, axes: IChartAxesContext): { item: any; index: number } | null => {
		if (!items.length) return null

		// Convert pixel mouseX to data-space
		const dataX = axes.fromX(mouseX)

		let nearestIdx = 0
		let minDiff = Math.abs(parseValue(items[0][xField]) - dataX)

		// Basic linear search (could be binary search if we guarantee sorting, 
		// but simple enough for a few thousands)
		for (let i = 1; i < items.length; i++) {
			const val = parseValue(items[i][xField])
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
		threshold: number = 20
	): { item: any; index: number } | null => {
		if (!items.length) return null

		let nearestIdx = -1
		let minDistanceSq = threshold * threshold

		items.forEach((item, i) => {
			const px = axes.toX(parseValue(item[xField]))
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
