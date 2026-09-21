import { ref, computed, unref, isRef, watch, getCurrentScope, onScopeDispose, type Ref, type ComputedRef } from 'vue'

export interface IUseVirtualScrollOptions<T> {
	/** Reactive array, computed ref, or getter function for items */
	items: Ref<T[]> | ComputedRef<T[]> | (() => T[])
	/** Height of each item in px (default: 40) */
	itemHeight?: number | Ref<number> | ((item: T, index: number) => number)
	/** Viewport height of the scroll container in px (default: 400) */
	containerHeight?: number | Ref<number> | ComputedRef<number> | (() => number)
	/** Number of buffer items above and below the visible window (default: 5) */
	buffer?: number | Ref<number>
	/** Parametric opt-in flag. When false, returns all items with 0 spacers (default: false) */
	virtualScroll?: boolean | Ref<boolean>
	/** Number of columns for grid virtualization (default: 1) */
	columns?: number | Ref<number>
	/** Distance from bottom in px to trigger infinite/streaming load (default: 100) */
	scrollThreshold?: number
	/** Callback fired when user scrolls near the bottom */
	onThresholdReach?: () => void
}

export interface IUseVirtualScrollReturn<T> {
	startIndex: ComputedRef<number>
	endIndex: ComputedRef<number>
	visibleItems: ComputedRef<T[]>
	topSpacerHeight: ComputedRef<number>
	bottomSpacerHeight: ComputedRef<number>
	totalHeight: ComputedRef<number>
	scrollTop: Ref<number>
	viewportHeight: Ref<number>
	containerRef: Ref<HTMLElement | null>
	onScroll: (e: Event | UIEvent) => void
	scrollToIndex: (index: number, behavior?: ScrollBehavior) => void
	containerCssVars: ComputedRef<Record<string, string>>
}

export function useVirtualScroll<T = any>(options: IUseVirtualScrollOptions<T>): IUseVirtualScrollReturn<T> {
	const containerRef = ref<HTMLElement | null>(null)
	const scrollTop = ref(0)

	const resolveItems = (): T[] => {
		if (typeof options.items === 'function') {
			return options.items()
		}
		return unref(options.items) || []
	}

	const allItems = computed<T[]>(() => resolveItems())
	const totalCount = computed(() => allItems.value.length)

	const isVirtual = computed(() => {
		if (options.virtualScroll === undefined) return false
		return unref(options.virtualScroll) === true
	})

	const colCount = computed(() => {
		const c = unref(options.columns)
		return typeof c === 'number' && c > 1 ? c : 1
	})

	const buf = computed(() => {
		const b = unref(options.buffer)
		return typeof b === 'number' ? b : 5
	})

	const defaultHeight = 40
	const getItemHeight = (item: T, index: number): number => {
		if (typeof options.itemHeight === 'function') {
			return options.itemHeight(item, index)
		}
		const h = unref(options.itemHeight)
		return typeof h === 'number' && h > 0 ? h : defaultHeight
	}

	const baseItemHeight = computed(() => {
		const h = unref(options.itemHeight)
		if (typeof h === 'number' && h > 0) return h
		return defaultHeight
	})

	const resolveContainerHeight = (): number => {
		if (typeof options.containerHeight === 'function') {
			return options.containerHeight() || 400
		}
		const val = unref(options.containerHeight)
		return typeof val === 'number' && val > 0 ? val : 400
	}

	const viewportHeight = ref<number>(resolveContainerHeight())

	watch(
		() => resolveContainerHeight(),
		(newH) => {
			if (typeof newH === 'number' && newH > 0) {
				viewportHeight.value = newH
			}
		}
	)

	watch(containerRef, (el, oldEl) => {
		if (typeof window === 'undefined' || typeof ResizeObserver === 'undefined') return
		if (oldEl && (oldEl as any).__vsObserver) {
			(oldEl as any).__vsObserver.disconnect()
			delete (oldEl as any).__vsObserver
		}
		if (el) {
			const ro = new ResizeObserver((entries) => {
				for (const entry of entries) {
					const h = Math.round(entry.contentRect.height || el.clientHeight)
					if (h > 0 && h !== viewportHeight.value) {
						viewportHeight.value = h
					}
				}
			})
			ro.observe(el)
			;(el as any).__vsObserver = ro
		}
	})

	if (getCurrentScope()) {
		onScopeDispose(() => {
			if (containerRef.value && (containerRef.value as any).__vsObserver) {
				(containerRef.value as any).__vsObserver.disconnect()
				delete (containerRef.value as any).__vsObserver
			}
		})
	}

	// Total virtual rows in grid or list
	const totalRows = computed(() => {
		if (colCount.value <= 1) return totalCount.value
		return Math.ceil(totalCount.value / colCount.value)
	})

	// Row-based index calculations
	const startRowIndex = computed(() => {
		if (!isVirtual.value) return 0
		const rawRow = Math.floor(scrollTop.value / baseItemHeight.value)
		return Math.max(0, rawRow - buf.value)
	})

	const visibleRowsCount = computed(() => {
		if (!isVirtual.value) return totalRows.value
		const rowsInView = Math.ceil(viewportHeight.value / baseItemHeight.value)
		return rowsInView + 2 * buf.value + 1
	})

	const endRowIndex = computed(() => {
		if (!isVirtual.value) return totalRows.value
		return Math.min(totalRows.value, startRowIndex.value + visibleRowsCount.value)
	})

	// Item-level start and end indices
	const startIndex = computed(() => {
		if (!isVirtual.value) return 0
		return Math.max(0, startRowIndex.value * colCount.value)
	})

	const endIndex = computed(() => {
		if (!isVirtual.value) return totalCount.value
		return Math.min(totalCount.value, endRowIndex.value * colCount.value)
	})

	const visibleItems = computed<T[]>(() => {
		if (!isVirtual.value) return allItems.value
		return allItems.value.slice(startIndex.value, endIndex.value)
	})

	const topSpacerHeight = computed(() => {
		if (!isVirtual.value) return 0
		return Math.max(0, startRowIndex.value * baseItemHeight.value)
	})

	const bottomSpacerHeight = computed(() => {
		if (!isVirtual.value) return 0
		const remainingRows = Math.max(0, totalRows.value - endRowIndex.value)
		return remainingRows * baseItemHeight.value
	})

	const totalHeight = computed(() => {
		return totalRows.value * baseItemHeight.value
	})

	watch(totalHeight, (newTotal) => {
		if (scrollTop.value > newTotal) {
			scrollTop.value = Math.max(0, newTotal - viewportHeight.value)
			if (containerRef.value) {
				containerRef.value.scrollTop = scrollTop.value
			}
		}
	})

	const containerCssVars = computed<Record<string, string>>(() => ({
		'--virtual-spacer-top': `${topSpacerHeight.value}px`,
		'--virtual-spacer-bottom': `${bottomSpacerHeight.value}px`,
		'--virtual-total-height': `${totalHeight.value}px`,
		'--virtual-item-height': `${baseItemHeight.value}px`,
		'--virtual-container-height': `${viewportHeight.value}px`,
	}))

	const scrollThreshold = options.scrollThreshold ?? 100

	const onScroll = (e: Event | UIEvent) => {
		const target = e.target as HTMLElement
		if (!target) return
		scrollTop.value = target.scrollTop

		if (target.clientHeight && target.clientHeight !== viewportHeight.value) {
			viewportHeight.value = target.clientHeight
		}

		const distanceToBottom = target.scrollHeight - (target.scrollTop + target.clientHeight)
		if (distanceToBottom <= scrollThreshold && typeof options.onThresholdReach === 'function') {
			options.onThresholdReach()
		}
	}

	const scrollToIndex = (index: number, behavior: ScrollBehavior = 'auto') => {
		const targetRow = colCount.value <= 1 ? index : Math.floor(index / colCount.value)
		const targetScrollTop = targetRow * baseItemHeight.value
		scrollTop.value = targetScrollTop
		if (containerRef.value) {
			containerRef.value.scrollTo({
				top: targetScrollTop,
				behavior
			})
		}
	}

	return {
		startIndex,
		endIndex,
		visibleItems,
		topSpacerHeight,
		bottomSpacerHeight,
		totalHeight,
		scrollTop,
		viewportHeight,
		containerRef,
		onScroll,
		scrollToIndex,
		containerCssVars,
	}
}
