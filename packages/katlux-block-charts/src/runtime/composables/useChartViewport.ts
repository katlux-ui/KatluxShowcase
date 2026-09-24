import { ref, watch, isRef, type Ref } from 'vue'

export interface IViewportState {
	scale: Ref<number>
	panOffset: Ref<{ x: number; y: number }>
	isDragging: Ref<boolean>
	canPan: Ref<boolean>
}

export interface IChartViewportContext extends IViewportState {
	zoomTo: (newScale: number, anchorX?: number) => void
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
		plotLeft?: Ref<number>
		zoomable?: Ref<boolean> | boolean
		wheelNavigation?: Ref<boolean> | boolean
	}
): IChartViewportContext {
	const maxZoom = options.maxZoom ?? ref(10)
	const scale = ref(1)

	const isZoomable = () => {
		if (options.zoomable === undefined) return true
		return isRef(options.zoomable) ? options.zoomable.value : options.zoomable
	}

	const isWheelNavEnabled = () => {
		if (options.wheelNavigation !== undefined) {
			return isRef(options.wheelNavigation) ? options.wheelNavigation.value : options.wheelNavigation
		}
		return isZoomable()
	}
	const panOffset = ref({ x: 0, y: 0 })
	const isDragging = ref(false)
	const canPan = ref(false)
	let dragStart = { x: 0, y: 0 }
	let panStart = { x: 0, y: 0 }

	// Clamp panOffset so the viewport doesn't go out of data bounds
	const clampPan = () => {
		const maxPanX = plotWidth() * (1 - 1 / scale.value)
		const clampedX = Math.max(0, Math.min(panOffset.value.x, maxPanX))
		// Only update if values changed to avoid spurious re-renders
		if (clampedX !== panOffset.value.x) {
			panOffset.value = { x: clampedX, y: 0 }
		} else if (panOffset.value.y !== 0) {
			panOffset.value = { ...panOffset.value, y: 0 }
		}
	}

	const plotWidth = () => options.plotWidth.value

	const updateCanPan = () => {
		canPan.value = scale.value > MIN_SCALE + PAN_CLAMP_THRESHOLD
	}

	const resetPan = () => {
		panOffset.value = { x: 0, y: 0 }
	}

	const zoomTo = (newScale: number, anchorX?: number) => {
		if (!isZoomable()) return
		const prev = scale.value
		const clamped = Math.min(Math.max(newScale, MIN_SCALE), maxZoom.value)

		if (anchorX !== undefined && prev !== clamped) {
			// Keep the data point under cursor fixed
			// anchorX is relative to chart plot area
			panOffset.value = {
				...panOffset.value,
				x: panOffset.value.x + anchorX * (1 / prev - 1 / clamped)
			}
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

	// Ctrl + scroll to zoom, Shift + scroll to pan
	const onWheel = (e: WheelEvent) => {
		if (!isWheelNavEnabled()) {
			return
		}

		if (e.ctrlKey) {
			if (!isZoomable()) return
			e.preventDefault()

			const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
			const plotLeft = options.plotLeft?.value ?? 0
			const anchorX = e.clientX - rect.left - plotLeft

			const delta = e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP
			zoomTo(scale.value + delta, anchorX)
		} else if (e.shiftKey) {
			if (!canPan.value) return
			e.preventDefault()

			const delta = e.deltaX !== 0 ? e.deltaX : e.deltaY
			const dx = delta / scale.value
			panOffset.value = { ...panOffset.value, x: panOffset.value.x + dx }
			clampPan()
		}
	}

	// Mouse drag for pan
	const onMouseDown = (e: MouseEvent) => {
		if (e.button !== 0 || !canPan.value) return
		isDragging.value = true
		dragStart = { x: e.clientX, y: e.clientY }
		panStart = { x: panOffset.value.x, y: panOffset.value.y }
	}

	const onMouseMove = (e: MouseEvent) => {
		if (!isDragging.value || !canPan.value) return
		const dx = -(e.clientX - dragStart.x) / scale.value
		panOffset.value = { ...panOffset.value, x: panStart.x + dx }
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
		zoomTo,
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
