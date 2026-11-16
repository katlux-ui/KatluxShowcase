import { ref, computed, unref, toValue, watch, getCurrentScope, onScopeDispose, type Ref, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { resolveElement } from '../utils/dom'

export interface IUseVirtualScrollOptions<T> {
	/** Reactive array, computed ref, or getter function for items (optional if totalCount is provided) */
	items?: MaybeRefOrGetter<T[]>
	/** Total count of items for virtualization (takes precedence over items.length if provided) */
	totalCount?: MaybeRefOrGetter<number | undefined>
	/** Optional on-demand item resolver callback for index */
	getItem?: (index: number) => T
	/** Height of each item in px (default: 40) or dynamic calculation function */
	itemHeight?: MaybeRefOrGetter<number | ((item: T, index: number) => number) | undefined>
	/** Viewport height of the scroll container in px (default: 400) */
	containerHeight?: MaybeRefOrGetter<number | undefined>
	/** Number of buffer items above and below the visible window (default: 5) */
	buffer?: MaybeRefOrGetter<number | undefined>
	/** Parametric opt-in flag. When false, returns all items with 0 spacers (default: false) */
	virtualScroll?: MaybeRefOrGetter<boolean | undefined>
	/** Number of columns for grid virtualization (default: 1) */
	columns?: MaybeRefOrGetter<number | undefined>
	/** Distance from bottom in px to trigger infinite/streaming load (default: 100) */
	scrollThreshold?: MaybeRefOrGetter<number | undefined>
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
	scrollToIndex: (index: number, behavior?: ScrollBehavior, offset?: number) => void
	containerCssVars: ComputedRef<Record<string, string>>
}

export function useVirtualScroll<T = any>(options: IUseVirtualScrollOptions<T>): IUseVirtualScrollReturn<T> {
	const containerRef = ref<HTMLElement | null>(null)
	const scrollTop = ref(0)

	const resolveItems = (): T[] => {
		return toValue(options.items) || []
	}

	const allItems = computed<T[]>(() => resolveItems())

	const resolveTotalCount = (): number => {
		if (options.totalCount !== undefined) {
			const val = toValue(options.totalCount)
			return typeof val === 'number' && val >= 0 ? val : 0
		}
		return allItems.value.length
	}

	const totalCount = computed(() => resolveTotalCount())

	const isVirtual = computed(() => {
		if (options.virtualScroll === undefined) return false
		return toValue(options.virtualScroll) === true
	})

	const colCount = computed(() => {
		const c = toValue(options.columns)
		return typeof c === 'number' && c > 1 ? c : 1
	})

	const buf = computed(() => {
		const b = toValue(options.buffer)
		return typeof b === 'number' && Number.isFinite(b) && b >= 0 ? b : 5
	})

	const defaultHeight = 40
	// Avoid invoking dynamic height callbacks `(item, index) => number` as 0-arg Vue getters via toValue()
	const resolveItemHeightOption = (): number | ((item: T, index: number) => number) | undefined => {
		const raw = unref(options.itemHeight)
		if (typeof raw === 'function' && raw.length === 0) {
			return (raw as () => number | ((item: T, index: number) => number))()
		}
		return raw as number | ((item: T, index: number) => number) | undefined
	}

	const getItemHeight = (item: T, index: number): number => {
		const raw = resolveItemHeightOption()
		if (typeof raw === 'function') {
			const h = raw(item, index)
			return typeof h === 'number' && Number.isFinite(h) && h > 0 ? h : defaultHeight
		}
		return typeof raw === 'number' && raw > 0 ? raw : defaultHeight
	}

	const baseItemHeight = computed(() => {
		const h = resolveItemHeightOption()
		if (typeof h === 'number' && h > 0) return h
		return defaultHeight
	})

	const resolveContainerHeight = (): number => {
		const val = toValue(options.containerHeight)
		return typeof val === 'number' && val > 0 ? val : 400
	}

	const configuredContainerHeight = computed(() => resolveContainerHeight())
	const viewportHeight = ref<number>(resolveContainerHeight())

	watch(
		() => resolveContainerHeight(),
		(newH) => {
			if (typeof newH === 'number' && newH > 0) {
				viewportHeight.value = newH
			}
		}
	)

	watch([containerRef, isVirtual], ([el, virtual], [oldEl]) => {
		if (typeof window === 'undefined' || typeof ResizeObserver === 'undefined') return
		const prevEl = resolveElement(oldEl) ?? oldEl
		if (prevEl && (prevEl as any).__vsObserver) {
			;(prevEl as any).__vsObserver.disconnect()
			delete (prevEl as any).__vsObserver
		}
		const targetEl = resolveElement(el) ?? el
		if (targetEl && virtual && typeof Element !== 'undefined' && targetEl instanceof Element) {
			const ro = new ResizeObserver((entries) => {
				for (const entry of entries) {
					const h = Math.round(entry.contentRect.height || targetEl.clientHeight)
					if (h > 0 && h !== viewportHeight.value) {
						viewportHeight.value = h
					}
				}
			})
			ro.observe(targetEl)
			;(targetEl as any).__vsObserver = ro
		}
	})

	if (getCurrentScope()) {
		onScopeDispose(() => {
			const targetEl = resolveElement(containerRef.value) ?? containerRef.value
			if (targetEl && (targetEl as any).__vsObserver) {
				;(targetEl as any).__vsObserver.disconnect()
				delete (targetEl as any).__vsObserver
			}
		})
	}

	const isDynamicHeight = computed(() => typeof resolveItemHeightOption() === 'function')

	// Dynamic height prefix-sums when itemHeight is a function
	const rowOffsets = computed<(number)[]>(() => {
		if (!isDynamicHeight.value || colCount.value > 1) return []
		const count = totalCount.value
		const items = allItems.value
		const offsets: number[] = new Array(count + 1)
		offsets[0] = 0
		let current = 0
		for (let i = 0; i < count; i++) {
			const item = items[i] ?? (typeof options.getItem === 'function' ? options.getItem(i) : (undefined as any))
			current += getItemHeight(item, i)
			offsets[i + 1] = current
		}
		return offsets
	})

	// Total virtual rows in grid or list
	const totalRows = computed(() => {
		if (colCount.value <= 1) return totalCount.value
		return Math.ceil(totalCount.value / colCount.value)
	})

	// Row-based index calculations
	const startRowIndex = computed(() => {
		if (!isVirtual.value) return 0
		if (isDynamicHeight.value && colCount.value <= 1) {
			const offsets = rowOffsets.value
			const top = Math.max(0, scrollTop.value)
			// Binary search for row containing top
			let low = 0
			let high = totalRows.value - 1
			let idx = 0
			while (low <= high) {
				const mid = (low + high) >> 1
				if (offsets[mid + 1] > top) {
					idx = mid
					high = mid - 1
				} else {
					low = mid + 1
				}
			}
			return Math.max(0, idx - buf.value)
		}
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
		if (isDynamicHeight.value && colCount.value <= 1) {
			const offsets = rowOffsets.value
			const bottom = scrollTop.value + viewportHeight.value
			let low = startRowIndex.value
			let high = totalRows.value - 1
			let idx = totalRows.value
			while (low <= high) {
				const mid = (low + high) >> 1
				if (offsets[mid] >= bottom) {
					idx = mid
					high = mid - 1
				} else {
					low = mid + 1
				}
			}
			return Math.min(totalRows.value, idx + buf.value)
		}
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
		if (typeof options.getItem === 'function') {
			const start = startIndex.value
			const end = endIndex.value
			const count = Math.max(0, end - start)
			const res = new Array<T>(count)
			for (let i = 0; i < count; i++) {
				res[i] = options.getItem(start + i)
			}
			return res
		}
		return allItems.value.slice(startIndex.value, endIndex.value)
	})

	const topSpacerHeight = computed(() => {
		if (!isVirtual.value) return 0
		if (isDynamicHeight.value && colCount.value <= 1) {
			return rowOffsets.value[startRowIndex.value] || 0
		}
		return Math.max(0, startRowIndex.value * baseItemHeight.value)
	})

	const totalHeight = computed(() => {
		if (isDynamicHeight.value && colCount.value <= 1) {
			const offsets = rowOffsets.value
			return offsets.length > 0 ? offsets[offsets.length - 1] : 0
		}
		return totalRows.value * baseItemHeight.value
	})

	const bottomSpacerHeight = computed(() => {
		if (!isVirtual.value) return 0
		if (isDynamicHeight.value && colCount.value <= 1) {
			const endOffset = rowOffsets.value[endRowIndex.value] || totalHeight.value
			return Math.max(0, totalHeight.value - endOffset)
		}
		const remainingRows = Math.max(0, totalRows.value - endRowIndex.value)
		return remainingRows * baseItemHeight.value
	})

	watch([totalHeight, viewportHeight], ([newTotal, newVp]) => {
		const maxScroll = Math.max(0, newTotal - newVp)
		if (scrollTop.value > maxScroll) {
			scrollTop.value = maxScroll
			if (containerRef.value) {
				containerRef.value.scrollTop = scrollTop.value
			}
		}
	})

	const containerCssVars = computed<Record<string, string>>(() => {
		const vars: Record<string, string> = {
			'--virtual-spacer-top': `${topSpacerHeight.value}px`,
			'--virtual-spacer-bottom': `${bottomSpacerHeight.value}px`,
			'--virtual-total-height': `${totalHeight.value}px`,
			'--virtual-container-height': `${configuredContainerHeight.value}px`,
		}
		if (!isDynamicHeight.value) {
			vars['--virtual-item-height'] = `${baseItemHeight.value}px`
		}
		return vars
	})

	const scrollThreshold = computed(() => {
		const val = toValue(options.scrollThreshold)
		return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : 100
	})

	const onScroll = (e: Event | UIEvent) => {
		const target = e.target as HTMLElement
		if (!target) return
		scrollTop.value = target.scrollTop

		if (target.clientHeight && target.clientHeight !== viewportHeight.value) {
			viewportHeight.value = target.clientHeight
		}

		const distanceToBottom = target.scrollHeight - (target.scrollTop + target.clientHeight)
		if (distanceToBottom <= scrollThreshold.value && typeof options.onThresholdReach === 'function') {
			options.onThresholdReach()
		}
	}

	const applyScrollTop = (targetScrollTop: number, behavior: ScrollBehavior) => {
		const el = resolveElement(containerRef.value) ?? containerRef.value
		if (!el) return
		el.scrollTop = targetScrollTop
		if (typeof el.scrollTo === 'function') {
			try {
				el.scrollTo({
					top: targetScrollTop,
					behavior
				})
			} catch {}
		}
	}

	const scrollToIndex = (index: number, behavior: ScrollBehavior = 'auto', offset: number = 0) => {
		if (isDynamicHeight.value && colCount.value <= 1) {
			const targetScrollTop = Math.max(0, (rowOffsets.value[index] || 0) - offset)
			scrollTop.value = targetScrollTop
			applyScrollTop(targetScrollTop, behavior)
			return
		}
		const targetRow = colCount.value <= 1 ? index : Math.floor(index / colCount.value)
		const targetScrollTop = Math.max(0, targetRow * baseItemHeight.value - offset)
		scrollTop.value = targetScrollTop
		applyScrollTop(targetScrollTop, behavior)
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
