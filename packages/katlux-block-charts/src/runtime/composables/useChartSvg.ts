import { ref, type Ref } from 'vue'
import type { TChartRecord } from '../types/chart'

export interface ITooltipState<T = TChartRecord> {
	visible: boolean
	x: number
	y: number
	content: string
	item: T | null
	index: number
}

export interface IChartSvgContext<T = TChartRecord> {
	hoveredIndex: Ref<number>
	tooltipState: Ref<ITooltipState<T>>
	showTooltip: (x: number, y: number, content: string, item: T | null, index: number) => void
	hideTooltip: () => void
	setHovered: (index: number) => void
}

export function useChartSvg<T = TChartRecord>(): IChartSvgContext<T> {
	const hoveredIndex = ref<number>(-1)

	const tooltipState = ref<ITooltipState<T>>({
		visible: false,
		x: 0,
		y: 0,
		content: '',
		item: null,
		index: -1
	}) as Ref<ITooltipState<T>>

	const showTooltip = (x: number, y: number, content: string, item: T | null, index: number) => {
		tooltipState.value = { visible: true, x, y, content, item, index }
	}

	const hideTooltip = () => {
		tooltipState.value.visible = false
	}

	const setHovered = (index: number) => {
		hoveredIndex.value = index
	}

	return { hoveredIndex, tooltipState, showTooltip, hideTooltip, setHovered }
}
