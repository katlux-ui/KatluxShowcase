import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ADataProvider } from '@katlux/providers'
import { useDataProvider } from '../../composables/useDataProvider'

export interface KPaginationProps {
	dataProvider: ADataProvider
}

export const KPaginationDefaultProps = {}

export function useKPaginationLogic(props: KPaginationProps) {
	const dp = props.dataProvider
	const { rowCount: dpRowCount, pageSize: dpPageSize, currentPage: dpCurrentPage } = useDataProvider(props.dataProvider)

	const rowCount = computed(() => dpRowCount.value ?? (dp as any)?.rowCount?.value ?? dp?.rowCount ?? 0)
	const pageSize = computed(() => dpPageSize.value ?? (dp as any)?.pageSize?.value ?? dp?.pageSize ?? 10)
	const currentPage = computed(() => dpCurrentPage.value ?? (dp as any)?.currentPage?.value ?? dp?.currentPage ?? 1)

	let route: any
	try {
		route = useRoute()
	} catch {
		// outside vue-router context
	}

	const totalPages = computed(() =>
		Math.ceil(rowCount.value / (pageSize.value || 10))
	)
	const maxVisiblePages = 10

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
		if (typeof dp?.setCurrentPage === 'function') {
			dp.setCurrentPage(item)
		} else if (dp) {
			if (typeof (dp.currentPage as any) === 'object' && 'value' in (dp.currentPage as any)) {
				(dp.currentPage as any).value = item
			} else {
				dp.currentPage = item
			}
		}
		dpCurrentPage.value = item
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
