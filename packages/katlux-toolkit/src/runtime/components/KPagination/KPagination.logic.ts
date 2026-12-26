import { computed, ref, watch, getCurrentInstance, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { IRowCountMeta } from '@katlux/providers'
import type { IDataProviderLike, KPaginationProps, KPaginationEmits } from '@katlux/toolkit/types'
import { useDataProvider } from '../../composables/useDataProvider'

export type { KPaginationProps, KPaginationEmits } from '@katlux/toolkit/types'

function readNumericProviderProp(prop: number | Ref<number> | { value?: number } | undefined): number | undefined {
	if (typeof prop === 'number') return prop
	if (prop && typeof prop === 'object' && 'value' in prop) return prop.value
	return undefined
}

export const KPaginationDefaultProps = {
	maxVisiblePages: 10,
	pageSize: 10
}

export function useKPaginationLogic(props: KPaginationProps, emit?: KPaginationEmits) {
	const dpBridge = useDataProvider(() => props.dataProvider)

	const localCurrentPage = ref(props.modelValue ?? props.currentPage ?? 1)
	const localPageSize = ref(props.pageSize ?? 10)

	watch(() => props.modelValue, (val) => {
		const dp = props.dataProvider as unknown as IDataProviderLike | undefined
		const currentDpPage = readNumericProviderProp(dp?.currentPage)
		if (val !== undefined && val !== localCurrentPage.value && val !== currentDpPage) {
			localCurrentPage.value = val
			if (dp && typeof dp.setCurrentPage === 'function') {
				dp.setCurrentPage(val)
			}
		}
	})

	watch(() => props.currentPage, (val) => {
		const dp = props.dataProvider as unknown as IDataProviderLike | undefined
		const currentDpPage = readNumericProviderProp(dp?.currentPage)
		if (val !== undefined && val !== localCurrentPage.value && val !== currentDpPage) {
			localCurrentPage.value = val
			if (dp && typeof dp.setCurrentPage === 'function') {
				dp.setCurrentPage(val)
			}
		}
	})

	watch(() => props.pageSize, (val) => {
		const dp = props.dataProvider as unknown as IDataProviderLike | undefined
		const currentDpSize = readNumericProviderProp(dp?.pageSize)
		if (val !== undefined && val !== localPageSize.value && val !== currentDpSize) {
			localPageSize.value = val
			if (dp && typeof dp.setPageSize === 'function') {
				dp.setPageSize(val)
			}
		}
	})

	const rowCount = computed(() => {
		if (props.totalItems !== undefined) return props.totalItems
		if (props.dataProvider) return dpBridge.rowCount.value
		return 0
	})

	const pageSize = computed(() => {
		if (props.pageSize !== undefined) return props.pageSize
		if (props.dataProvider) return dpBridge.pageSize.value
		return localPageSize.value
	})

	const currentPage = computed(() => {
		if (props.modelValue !== undefined) return props.modelValue
		if (props.currentPage !== undefined) return props.currentPage
		if (props.dataProvider) return dpBridge.currentPage.value
		return localCurrentPage.value
	})

	let route: ReturnType<typeof useRoute> | undefined
	let router: ReturnType<typeof useRouter> | undefined
	if (getCurrentInstance() && props.urlPageParam) {
		try {
			route = useRoute()
			router = useRouter()
		} catch {
			// outside vue-router context
		}
	}

	const urlParamKey = computed(() => props.urlPageParam)

	const applyUrlNavigatedPage = (target: number) => {
		localCurrentPage.value = target
		const dp = props.dataProvider as unknown as IDataProviderLike | undefined
		if (dp) {
			if (typeof dp.setCurrentPage === 'function') {
				dp.setCurrentPage(target)
			}
			return
		}
		emit?.('update:modelValue', target)
		emit?.('update:currentPage', target)
		emit?.('change', target)
	}

	// Read initial page from URL if present
	if (urlParamKey.value && route?.query?.[urlParamKey.value]) {
		const parsed = parseInt(String(route.query[urlParamKey.value]), 10)
		if (!isNaN(parsed) && parsed > 0 && parsed !== currentPage.value) {
			applyUrlNavigatedPage(parsed)
		}
	}

	const updateUrlQuery = (page: number) => {
		const param = urlParamKey.value
		if (!param || !router || !route) return
		const currentParam = route.query?.[param]
		const normalizedCurrent = Array.isArray(currentParam) ? currentParam[0] : currentParam
		if (page === 1 ? (normalizedCurrent === undefined || normalizedCurrent === null) : String(normalizedCurrent) === String(page)) {
			return
		}
		const currentQuery = { ...(route.query || {}) }
		if (page === 1) {
			Reflect.deleteProperty(currentQuery, param)
		} else {
			currentQuery[param] = String(page)
		}
		router.replace({ query: currentQuery }).catch(() => {})
	}

	// Two-way sync: update URL when currentPage changes
	watch(currentPage, (newVal) => {
		if (urlParamKey.value && newVal) {
			updateUrlQuery(newVal)
		}
	})

	// Watch URL query param changes (browser back/forward button)
	watch(() => (urlParamKey.value && route?.query ? route.query[urlParamKey.value] : undefined), (val) => {
		if (!urlParamKey.value) return
		if (val !== undefined && val !== null) {
			const parsed = parseInt(String(val), 10)
			const target = !isNaN(parsed) && parsed > 0 ? parsed : 1
			if (target !== currentPage.value) {
				applyUrlNavigatedPage(target)
			}
		} else if (currentPage.value !== 1) {
			applyUrlNavigatedPage(1)
		}
	})

	const rowCountMeta = computed<IRowCountMeta | null>(() => {
		if (props.rowCountMeta !== undefined) return props.rowCountMeta
		if (props.dataProvider) return dpBridge.rowCountMeta.value
		return null
	})

	const isApproximate = computed<boolean>(() => rowCountMeta.value?.accuracy === 'approximate')

	const hasSeenApproximate = ref<boolean>(isApproximate.value)
	watch(isApproximate, (val) => {
		if (val) {
			hasSeenApproximate.value = true
		}
	})
	watch(() => props.dataProvider, () => {
		hasSeenApproximate.value = isApproximate.value
	})

	const verifiedCount = computed<number>(() => {
		if (rowCountMeta.value) return rowCountMeta.value.verifiedCount
		return rowCount.value
	})

	const exactTotalPages = computed<number>(() =>
		Math.max(1, Math.ceil(rowCount.value / (pageSize.value || 10)))
	)

	const verifiedPages = computed<number>(() =>
		Math.max(1, Math.ceil(verifiedCount.value / (pageSize.value || 10)))
	)

	const totalPages = computed<number>(() =>
		isApproximate.value
			? Math.max(currentPage.value, verifiedPages.value)
			: exactTotalPages.value
	)

	const hasMore = computed<boolean>(() =>
		isApproximate.value
			? Boolean(rowCountMeta.value?.hasMore)
			: currentPage.value < totalPages.value
	)

	const isRefillCapped = computed<boolean>(() =>
		isApproximate.value && Boolean(rowCountMeta.value?.refillCapped)
	)

	const showPagination = computed<boolean>(() =>
		totalPages.value > 1 || hasMore.value || isApproximate.value || isRefillCapped.value
	)

	const showTotalLabel = computed<boolean>(() =>
		isApproximate.value || (hasSeenApproximate.value && rowCountMeta.value !== null)
	)

	const totalCountLabel = computed<string>(() => {
		if (!showTotalLabel.value) return ''
		if (isApproximate.value) return `${verifiedCount.value}+`
		return `${rowCountMeta.value?.verifiedCount ?? rowCount.value}`
	})
	const maxVisiblePages = props.maxVisiblePages || 10

	const getPageHref = (page: number): string | undefined => {
		const param = urlParamKey.value
		if (!param || !route?.path) return undefined

		const query = { ...(route.query || {}) }
		if (page === 1) {
			Reflect.deleteProperty(query, param)
		} else {
			query[param] = page.toString()
		}
		const queryString = Object.entries(query)
			.filter(([_, value]) => value !== undefined && value !== null)
			.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`)
			.join('&')
		return queryString ? `${route.path}?${queryString}` : route.path
	}

	const visiblePages = computed(() => {
		if (totalPages.value <= maxVisiblePages) {
			return Array.from({ length: totalPages.value }, (_, i) => i + 1)
		}

		const current = currentPage.value
		const total = totalPages.value
		const half = Math.floor(maxVisiblePages / 2)

		let start = Math.max(1, current - half)
		const end = Math.min(total, start + maxVisiblePages - 1)

		if (end - start + 1 < maxVisiblePages) {
			start = Math.max(1, end - maxVisiblePages + 1)
		}

		return Array.from({ length: end - start + 1 }, (_, i) => start + i)
	})

	const showPrevButton = computed(() => currentPage.value > 1)
	const showNextButton = computed(() =>
		isApproximate.value
			? (hasMore.value || currentPage.value < totalPages.value)
			: currentPage.value < totalPages.value
	)
	const showFirstEllipsis = computed(() => (visiblePages.value[0] || 0) > 2)
	const showLastEllipsis = computed(() => {
		if (isApproximate.value) return false
		return (visiblePages.value[visiblePages.value.length - 1] || 0) < totalPages.value - 1
	})

	const pageClicked = (item: number) => {
		if (item < 1) return
		if (isApproximate.value) {
			const canAdvanceNext = item === currentPage.value + 1 && hasMore.value
			if (item > totalPages.value && !canAdvanceNext) return
		} else if (item > totalPages.value) {
			return
		}
		if (item === currentPage.value) {
			emit?.('page-click', item)
			return
		}
		localCurrentPage.value = item
		const dp = props.dataProvider as unknown as IDataProviderLike | undefined
		if (typeof dp?.setCurrentPage === 'function') {
			dp.setCurrentPage(item)
		} else if (dp) {
			if (dp.currentPage && typeof dp.currentPage === 'object' && 'value' in dp.currentPage) {
				;(dp.currentPage as { value: number }).value = item
			} else {
				dp.currentPage = item
			}
		}
		if (dp) {
			dpBridge.currentPage.value = item
		}
		emit?.('update:modelValue', item)
		emit?.('update:currentPage', item)
		emit?.('change', item)
		emit?.('page-click', item)
	}

	const goToPrev = () => {
		if (currentPage.value > 1) {
			pageClicked(currentPage.value - 1)
		}
	}

	const goToNext = () => {
		if (showNextButton.value) {
			pageClicked(currentPage.value + 1)
		}
	}

	const goToFirst = () => {
		pageClicked(1)
	}

	const goToLast = () => {
		if (isApproximate.value) return
		pageClicked(totalPages.value)
	}

	const continueLoading = () => {
		if (!isRefillCapped.value && !hasMore.value) return
		const dp = props.dataProvider as unknown as IDataProviderLike | undefined
		if (typeof dp?.setCurrentPage === 'function') {
			dp.setCurrentPage(currentPage.value)
		} else if (typeof dp?.loadPageData === 'function') {
			dp.loadPageData()
		}
		emit?.('load-more')
	}

	return {
		get dp() { return props.dataProvider },
		rowCountMeta,
		isApproximate,
		hasMore,
		isRefillCapped,
		verifiedCount,
		showPagination,
		showTotalLabel,
		totalCountLabel,
		totalPages,
		currentPage,
		getPageHref,
		visiblePages,
		showPrevButton,
		showNextButton,
		showFirstEllipsis,
		showLastEllipsis,
		pageClicked,
		goToPrev,
		goToNext,
		goToFirst,
		goToLast,
		continueLoading
	}
}
