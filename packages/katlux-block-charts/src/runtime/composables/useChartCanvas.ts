import { ref, onMounted, onUnmounted, type Ref } from 'vue'

export interface IChartCanvasContext {
	canvas: Ref<HTMLCanvasElement | null>
	ctx: Ref<CanvasRenderingContext2D | null>
	width: Ref<number>
	height: Ref<number>
	dpr: Ref<number>
	clear: (color?: string) => void
	setupCanvas: (el: HTMLCanvasElement) => void
}

export function useChartCanvas(): IChartCanvasContext {
	const canvas = ref<HTMLCanvasElement | null>(null)
	const ctx = ref<CanvasRenderingContext2D | null>(null)
	const width = ref(0)
	const height = ref(0)
	const dpr = ref(window?.devicePixelRatio ?? 1)

	let resizeObserver: ResizeObserver | null = null

	const applySize = (el: HTMLCanvasElement, w: number, h: number) => {
		const ratio = window.devicePixelRatio ?? 1
		dpr.value = ratio
		el.width = w * ratio
		el.height = h * ratio
		ctx.value?.scale(ratio, ratio)
		width.value = w
		height.value = h
	}

	const setupCanvas = (el: HTMLCanvasElement) => {
		canvas.value = el
		ctx.value = el.getContext('2d')

		const rect = el.getBoundingClientRect()
		applySize(el, rect.width, rect.height)

		resizeObserver = new ResizeObserver((entries) => {
			for (const entry of entries) {
				const { width: w, height: h } = entry.contentRect
				if (canvas.value && ctx.value) {
					// Re-get context after resize to reset transform
					ctx.value = canvas.value.getContext('2d')
					applySize(canvas.value, w, h)
				}
			}
		})
		resizeObserver.observe(el)
	}

	const clear = (color?: string) => {
		if (ctx.value && canvas.value) {
			ctx.value.clearRect(0, 0, width.value, height.value)
			if (color && color !== 'transparent') {
				ctx.value.fillStyle = color
				ctx.value.fillRect(0, 0, width.value, height.value)
			}
		}
	}

	onUnmounted(() => {
		resizeObserver?.disconnect()
	})

	return { canvas, ctx, width, height, dpr, clear, setupCanvas }
}
