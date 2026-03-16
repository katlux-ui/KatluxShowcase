import { ref, watch, type Ref } from 'vue'

export interface IViewportState {
	scale: Ref<number>
	panOffset: Ref<{ x: number; y: number }>
	isDragging: Ref<boolean>
	canPan: Ref<boolean>
}

export interface IChartViewportContext extends IViewportState {
	zoomIn: () => void
	zoomOut: () => void
	resetZoom: () => void
	onWheel: (e: WheelEvent) => void
	onMouseDown: (e: MouseEvent) => void
	onMouseMove: (e: MouseEvent) => void
	onMouseUp: (e: MouseEvent) => void
	onMouseLeave: (e: MouseEvent) => void
}

const ZOOM_STEP = 0.25
const MIN_SCALE = 1
const PAN_CLAMP_THRESHOLD = 0.01

export function useChartViewport(
	options: {
		maxZoom?: Ref<number>
		plotWidth: Ref<number>
	}
): IChartViewportContext {
	const maxZoom = options.maxZoom ?? ref(10)
	const scale = ref(1)
	const panOffset = ref({ x: 0, y: 0 })
	const isDragging = ref(false)
	const canPan = ref(false)
	let dragStart = { x: 0, y: 0 }
	let panStart = { x: 0, y: 0 }

	// Clamp panOffset so the viewport doesn't go out of data bounds
	const clampPan = () => {
		const maxPanX = plotWidth() * (1 - 1 / scale.value)
		panOffset.value.x = Math.max(0, Math.min(panOffset.value.x, maxPanX))
		panOffset.value.y = 0 // Only horizontal pan for now
	}

	const plotWidth = () => options.plotWidth.value

	const updateCanPan = () => {
		canPan.value = scale.value > MIN_SCALE + PAN_CLAMP_THRESHOLD
	}

	const resetPan = () => {
		panOffset.value = { x: 0, y: 0 }
	}

	const zoomTo = (newScale: number, anchorX?: number) => {
		const prev = scale.value
		const clamped = Math.min(Math.max(newScale, MIN_SCALE), maxZoom.value)

		if (anchorX !== undefined && prev !== clamped) {
			// Keep the data point under cursor fixed
			// panOffset.x represents how far (in px) we've shifted
			// New panOffset = anchorX * (clamped/prev - 1) + panOffset * (clamped/prev)
			const ratio = clamped / prev
			panOffset.value.x = panOffset.value.x * ratio + anchorX * (ratio - 1)
		}

		scale.value = clamped
		if (scale.value <= MIN_SCALE) resetPan()
		else clampPan()
		updateCanPan()
	}

	const zoomIn = () => zoomTo(scale.value + ZOOM_STEP)
	const zoomOut = () => zoomTo(scale.value - ZOOM_STEP)
	const resetZoom = () => {
		scale.value = MIN_SCALE
		resetPan()
		updateCanPan()
	}

	// Ctrl + scroll to zoom
	const onWheel = (e: WheelEvent) => {
		if (!e.ctrlKey) return
		e.preventDefault()

		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
		const anchorX = e.clientX - rect.left

		const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP
		zoomTo(scale.value + delta, anchorX)
	}

	// Mouse drag for pan
	const onMouseDown = (e: MouseEvent) => {
		if (!canPan.value) return
		isDragging.value = true
		dragStart = { x: e.clientX, y: e.clientY }
		panStart = { x: panOffset.value.x, y: panOffset.value.y }
	}

	const onMouseMove = (e: MouseEvent) => {
		if (!isDragging.value || !canPan.value) return
		const dx = -(e.clientX - dragStart.x)
		panOffset.value.x = panStart.x + dx
		clampPan()
	}

	const onMouseUp = (_e: MouseEvent) => {
		isDragging.value = false
	}

	const onMouseLeave = (_e: MouseEvent) => {
		isDragging.value = false
	}

	return {
		scale,
		panOffset,
		isDragging,
		canPan,
		zoomIn,
		zoomOut,
		resetZoom,
		onWheel,
		onMouseDown,
		onMouseMove,
		onMouseUp,
		onMouseLeave
	}
}
