import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ADataProvider } from '@katlux/providers'
import { useDataProvider } from '../../composables/useDataProvider'

export interface KPaginationProps {
	dataProvider?: ADataProvider
	modelValue?: number
	currentPage?: number
	pageSize?: number
	totalItems?: number
	maxVisiblePages?: number
}

export type KPaginationEmits = {
	(e: 'update:modelValue', page: number): void
	(e: 'update:currentPage', page: number): void
	(e: 'update:pageSize', size: number): void
	(e: 'change', page: number): void
	(e: 'page-click', page: number): void
}

export const KPaginationDefaultProps = {
	maxVisiblePages: 10,
	pageSize: 10
}

export function useKPaginationLogic(props: KPaginationProps, emit?: KPaginationEmits) {
	const dp = props.dataProvider
	const dpBridge = dp ? useDataProvider(dp) : null

	const localCurrentPage = ref(props.modelValue ?? props.currentPage ?? 1)
	const localPageSize = ref(props.pageSize ?? 10)

	watch(() => props.modelValue, (val) => {
		const currentDpPage = (dp as any)?.currentPage?.value ?? dp?.currentPage
		if (val !== undefined && val !== localCurrentPage.value && val !== currentDpPage) {
			localCurrentPage.value = val
			if (dp && typeof (dp as any).setCurrentPage === 'function') {
				dp.setCurrentPage(val)
			}
		}
	})

	watch(() => props.currentPage, (val) => {
		const currentDpPage = (dp as any)?.currentPage?.value ?? dp?.currentPage
		if (val !== undefined && val !== localCurrentPage.value && val !== currentDpPage) {
			localCurrentPage.value = val
			if (dp && typeof (dp as any).setCurrentPage === 'function') {
				dp.setCurrentPage(val)
			}
		}
	})

	watch(() => props.pageSize, (val) => {
		const currentDpSize = (dp as any)?.pageSize?.value ?? dp?.pageSize
		if (val !== undefined && val !== localPageSize.value && val !== currentDpSize) {
			localPageSize.value = val
			if (dp && typeof (dp as any).setPageSize === 'function') {
				dp.setPageSize(val)
			}
		}
	})

	const rowCount = computed(() => {
		if (props.totalItems !== undefined) return props.totalItems
		if (dpBridge) return dpBridge.rowCount.value
		return (dp as any)?.rowCount?.value ?? dp?.rowCount ?? 0
	})

	const pageSize = computed(() => {
		if (props.pageSize !== undefined) return props.pageSize
		if (dpBridge) return dpBridge.pageSize.value
		return (dp as any)?.pageSize?.value ?? dp?.pageSize ?? localPageSize.value
	})

	const currentPage = computed(() => {
		if (props.modelValue !== undefined) return props.modelValue
		if (props.currentPage !== undefined) return props.currentPage
		if (dpBridge) return dpBridge.currentPage.value
		return localCurrentPage.value
	})

	let route: any
	try {
		route = useRoute()
	} catch {
		// outside vue-router context
	}

	const totalPages = computed(() =>
		Math.max(1, Math.ceil(rowCount.value / (pageSize.value || 10)))
	)
	const maxVisiblePages = props.maxVisiblePages || 10

	const getPageHref = (page: number): string | undefined => {
		const param = (dp as any)?.urlPageParam?.value ?? (dp as any)?.urlPageParam
		if (!param || !route?.path) return undefined

		const query = { ...(route.query || {}), [param]: page.toString() }
		const queryString = Object.entries(query)
			.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`)
			.join('&')
		return `${route.path}?${queryString}`
	}

	const visiblePages = computed(() => {
		if (totalPages.value <= maxVisiblePages) {
			return Array.from({ length: totalPages.value }, (_, i) => i + 1)
		}

		const current = currentPage.value
		const total = totalPages.value
		const half = Math.floor(maxVisiblePages / 2)

		let start = Math.max(1, current - half)
		let end = Math.min(total, start + maxVisiblePages - 1)

		if (end - start + 1 < maxVisiblePages) {
			start = Math.max(1, end - maxVisiblePages + 1)
		}

		return Array.from({ length: end - start + 1 }, (_, i) => start + i)
	})

	const showPrevButton = computed(() => currentPage.value > 1)
	const showNextButton = computed(
		() => currentPage.value < totalPages.value
	)
	const showFirstEllipsis = computed(() => (visiblePages.value[0] || 0) > 2)
	const showLastEllipsis = computed(
		() =>
			(visiblePages.value[visiblePages.value.length - 1] || 0) <
			totalPages.value - 1
	)

	const pageClicked = (item: number) => {
		if (item < 1 || item > totalPages.value) return
		if (item === currentPage.value) {
			emit?.('page-click', item)
			return
		}
		localCurrentPage.value = item
		if (typeof dp?.setCurrentPage === 'function') {
			dp.setCurrentPage(item)
		} else if (dp) {
			if (typeof (dp.currentPage as any) === 'object' && 'value' in (dp.currentPage as any)) {
				(dp.currentPage as any).value = item
			} else {
				dp.currentPage = item
			}
		}
		if (dpBridge) {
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
		if (currentPage.value < totalPages.value) {
			pageClicked(currentPage.value + 1)
		}
	}

	const goToFirst = () => {
		pageClicked(1)
	}

	const goToLast = () => {
		pageClicked(totalPages.value)
	}

	return {
		dp,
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
		goToLast
	}
}
