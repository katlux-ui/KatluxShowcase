import { ref, computed, type Ref } from 'vue'

export interface ITooltipState {
	visible: boolean
	x: number
	y: number
	content: string
	item: any
	index: number
}

export interface IChartSvgContext {
	hoveredIndex: Ref<number>
	tooltipState: Ref<ITooltipState>
	showTooltip: (x: number, y: number, content: string, item: any, index: number) => void
	hideTooltip: () => void
	setHovered: (index: number) => void
}

export function useChartSvg(): IChartSvgContext {
	const hoveredIndex = ref<number>(-1)

	const tooltipState = ref<ITooltipState>({
		visible: false,
		x: 0,
		y: 0,
		content: '',
		item: null,
		index: -1
	})

	const showTooltip = (x: number, y: number, content: string, item: any, index: number) => {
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
