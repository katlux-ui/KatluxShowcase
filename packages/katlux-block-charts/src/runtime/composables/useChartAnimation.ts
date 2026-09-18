import { ref, onScopeDispose, type Ref } from 'vue'

export interface IChartAnimationContext {
	progress: Ref<number>
	animate: () => void
	stop: () => void
}

export function useChartAnimation(duration = 600): IChartAnimationContext {
	const progress = ref(0)
	let rafId: number | null = null
	let startTime: number | null = null

	const animate = () => {
		stop()
		progress.value = 0
		startTime = null

		const tick = (now: number) => {
			if (startTime === null) startTime = now
			const elapsed = now - startTime
			progress.value = Math.min(elapsed / duration, 1)
			if (progress.value < 1) {
				rafId = requestAnimationFrame(tick)
			} else {
				rafId = null
			}
		}
		rafId = requestAnimationFrame(tick)
	}

	const stop = () => {
		if (rafId !== null) {
			cancelAnimationFrame(rafId)
			rafId = null
		}
	}

	try {
		onScopeDispose(() => {
			stop()
		})
	} catch {
		// Outside effect scope (e.g. tests)
	}

	return { progress, animate, stop }
}

/** Easing function: ease-out cubic */
export function easeOut(t: number): number {
	return 1 - Math.pow(1 - t, 3)
}
