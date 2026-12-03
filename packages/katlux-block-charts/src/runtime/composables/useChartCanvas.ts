import { ref, onUnmounted, getCurrentInstance, type Ref } from 'vue'

export interface IChartCanvasContext {
	canvas: Ref<HTMLCanvasElement | null>
	ctx: Ref<CanvasRenderingContext2D | null>
	width: Ref<number>
	height: Ref<number>
	dpr: Ref<number>
	resizeTick: Ref<number>
	clear: (color?: string) => void
	setupCanvas: (el: HTMLCanvasElement) => void
}

export function useChartCanvas(): IChartCanvasContext {
	const canvas = ref<HTMLCanvasElement | null>(null)
	const ctx = ref<CanvasRenderingContext2D | null>(null)
	const width = ref(0)
	const height = ref(0)
	const dpr = ref(typeof window !== 'undefined' ? (window.devicePixelRatio ?? 1) : 1)
	const resizeTick = ref(0)

	let resizeObserver: ResizeObserver | null = null

	const applySize = (el: HTMLCanvasElement, w: number, h: number) => {
		const ratio = typeof window !== 'undefined' ? (window.devicePixelRatio ?? 1) : 1
		const newPixelW = Math.round(w * ratio)
		const newPixelH = Math.round(h * ratio)

		dpr.value = ratio

		let sizeChanged = false
		if (el.width !== newPixelW || el.height !== newPixelH) {
			el.width = newPixelW
			el.height = newPixelH
			ctx.value = el.getContext('2d')
			ctx.value?.scale(ratio, ratio)
			sizeChanged = true
		}

		if (width.value !== w || height.value !== h || sizeChanged) {
			width.value = w
			height.value = h
			resizeTick.value++
		}
	}

	let dprMediaQuery: MediaQueryList | null = null

	const handleDprChange = () => {
		if (canvas.value) {
			const rect = canvas.value.getBoundingClientRect()
			const w = rect.width || canvas.value.clientWidth || width.value
			const h = rect.height || canvas.value.clientHeight || height.value
			applySize(canvas.value, w, h)
		}
		updateDprWatcher()
	}

	const updateDprWatcher = () => {
		if (typeof window === 'undefined' || !window.matchMedia) return
		dprMediaQuery?.removeEventListener?.('change', handleDprChange)
		dprMediaQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio ?? 1}dppx)`)
		dprMediaQuery.addEventListener?.('change', handleDprChange)
	}

	const setupCanvas = (el: HTMLCanvasElement) => {
		canvas.value = el
		ctx.value = el.getContext('2d')

		const rect = el.getBoundingClientRect()
		const initialW = rect.width || el.clientWidth || 400
		const initialH = rect.height || el.clientHeight || 400
		applySize(el, initialW, initialH)

		updateDprWatcher()

		if (typeof ResizeObserver !== 'undefined') {
			resizeObserver?.disconnect()
			resizeObserver = new ResizeObserver((entries) => {
				for (const entry of entries) {
					const { width: w, height: h } = entry.contentRect
					if (canvas.value && w > 0 && h > 0) {
						applySize(canvas.value, w, h)
					}
				}
			})
			resizeObserver.observe(el)
		}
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

	if (getCurrentInstance()) {
		onUnmounted(() => {
			resizeObserver?.disconnect()
			dprMediaQuery?.removeEventListener?.('change', handleDprChange)
		})
	}

	return { canvas, ctx, width, height, dpr, resizeTick, clear, setupCanvas }
}
