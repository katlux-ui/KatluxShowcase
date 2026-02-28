import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ADataProvider } from '@katlux/providers/services/DataProvider/ADataProvider.ts'

export interface KPaginationProps {
	dataProvider: ADataProvider
}

export const KPaginationDefaultProps = {}

export function useUIPaginationLogic(props: KPaginationProps) {
	const dp = props.dataProvider
	const route = useRoute()

	const totalPages = computed(() =>
		Math.ceil(dp.rowCount.value / dp.pageSize.value)
	)
	const maxVisiblePages = 10

	const getPageHref = (page: number): string | undefined => {
		if (!dp.urlPageParam.value) return undefined

		const query = { ...route.query, [dp.urlPageParam.value]: page.toString() }
		const queryString = Object.entries(query)
			.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`)
			.join('&')
		return `${route.path}?${queryString}`
	}

	const visiblePages = computed(() => {
		if (totalPages.value <= maxVisiblePages) {
			return Array.from({ length: totalPages.value }, (_, i) => i + 1)
		}

		const current = dp.currentPage.value
		const total = totalPages.value
		const half = Math.floor(maxVisiblePages / 2)

		let start = Math.max(1, current - half)
		let end = Math.min(total, start + maxVisiblePages - 1)

		if (end - start + 1 < maxVisiblePages) {
			start = Math.max(1, end - maxVisiblePages + 1)
		}

		return Array.from({ length: end - start + 1 }, (_, i) => start + i)
	})

	const showPrevButton = computed(() => dp.currentPage.value > 1)
	const showNextButton = computed(
		() => dp.currentPage.value < totalPages.value
	)
	const showFirstEllipsis = computed(() => visiblePages.value[0] > 2)
	const showLastEllipsis = computed(
		() =>
			visiblePages.value[visiblePages.value.length - 1] <
			totalPages.value - 1
	)

	const pageClicked = (item: number) => {
		dp.currentPage.value = item
	}

	const goToPrev = () => {
		if (dp.currentPage.value > 1) {
			dp.currentPage.value = dp.currentPage.value - 1
		}
	}

	const goToNext = () => {
		if (dp.currentPage.value < totalPages.value) {
			dp.currentPage.value = dp.currentPage.value + 1
		}
	}

	const goToFirst = () => {
		dp.currentPage.value = 1
	}

	const goToLast = () => {
		dp.currentPage.value = totalPages.value
	}

	return {
		dp,
		totalPages,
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
