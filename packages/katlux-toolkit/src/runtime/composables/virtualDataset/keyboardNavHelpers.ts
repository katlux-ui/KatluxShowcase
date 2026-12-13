/**
 * Resolves measured `<thead>` height from the scroll container DOM or falls back to configured offset.
 */
export function resolveDomTheadOffset(container: HTMLElement | null, fallbackOffset: number): number {
	if (container) {
		const thead = container.querySelector('thead') as HTMLElement | null
		if (thead && thead.offsetHeight > 0) {
			return thead.offsetHeight
		}
	}
	return fallbackOffset
}

/**
 * Resolves rendered row height in pixels from DOM measurement or static numeric option.
 */
export function resolveDomItemHeight<T = unknown>(
	container: HTMLElement | null,
	optionHeight: number | ((item: T, index: number) => number) | undefined
): number {
	if (container) {
		const rowEl = container.querySelector('tbody tr, [role="row"]') as HTMLElement | null
		if (rowEl && rowEl.offsetHeight > 0) {
			return rowEl.offsetHeight
		}
	}
	if (typeof optionHeight === 'function') return 40
	return typeof optionHeight === 'number' && optionHeight > 0 ? optionHeight : 40
}

/**
 * Resolves effective viewport height in pixels from container DOM measurement, reactive height, or options.
 */
export function resolveDomViewportHeight(
	container: HTMLElement | null,
	measuredHeight: number,
	optionHeight: number | undefined
): number {
	if (container && container.clientHeight > 0) {
		return container.clientHeight
	}
	if (measuredHeight > 0) {
		return measuredHeight
	}
	return typeof optionHeight === 'number' && optionHeight > 0 ? optionHeight : 500
}

/**
 * Computes next focused row index for virtualized Arrow/PageUp/PageDown/Home/End navigation keys.
 */
export function computeNextKeyboardFocusIndex(params: {
	key: string
	currentFocus: number
	total: number
	firstInView: number
	lastInView: number
	pageStep: number
}): { nextIndex: number; scrollMode: 'ensureVisible' | 'home' | 'end' } | null {
	const { key, currentFocus, total, firstInView, lastInView, pageStep } = params
	const outOfView = currentFocus < firstInView || currentFocus > lastInView

	switch (key) {
		case 'ArrowDown':
			return {
				nextIndex: outOfView ? Math.min(total - 1, firstInView) : Math.min(total - 1, currentFocus + 1),
				scrollMode: 'ensureVisible'
			}
		case 'ArrowUp':
			return {
				nextIndex: outOfView ? Math.max(0, lastInView) : Math.max(0, currentFocus - 1),
				scrollMode: 'ensureVisible'
			}
		case 'PageDown':
			return {
				nextIndex: outOfView ? Math.min(total - 1, firstInView + pageStep) : Math.min(total - 1, currentFocus + pageStep),
				scrollMode: 'ensureVisible'
			}
		case 'PageUp':
			return {
				nextIndex: outOfView ? Math.max(0, lastInView - pageStep) : Math.max(0, currentFocus - pageStep),
				scrollMode: 'ensureVisible'
			}
		case 'Home':
			return { nextIndex: 0, scrollMode: 'home' }
		case 'End':
			return { nextIndex: total - 1, scrollMode: 'end' }
		default:
			return null
	}
}

