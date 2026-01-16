<template lang="pug">
	.pagination(v-if="totalPages > 1") 
		ul
			// Previous button
			li(v-if="showPrevButton")
				UIButton(@click="goToPrev" :href="getPageHref(dp.currentPage.value - 1)" size="small" variant="outline") ‹
			
			// First page button
			li(v-if="showFirstEllipsis")
				UIButton(@click="goToFirst" :href="getPageHref(1)" size="small" variant="outline") 1
			
			// First ellipsis
			li(v-if="showFirstEllipsis")
				span.ellipsis ...
			
			// Visible page numbers
			li(v-for="item in visiblePages" :key="item")
				UIButton(@click="pageClicked(item)" :href="getPageHref(item)" :class="{'light': item==dp.currentPage.value}" size="small") {{item}}
			
			// Last ellipsis
			li(v-if="showLastEllipsis")
				span.ellipsis ...
			
			// Last page button
			li(v-if="showLastEllipsis")
				UIButton(@click="goToLast" :href="getPageHref(totalPages)" size="small" variant="outline") {{totalPages}}
			
			// Next button
			li(v-if="showNextButton")
				UIButton(@click="goToNext" :href="getPageHref(dp.currentPage.value + 1)" size="small" variant="outline") ›
</template>

<script setup lang="ts">
	import { ADataProvider } from '../../services//DataProvider/ADataProvider'

	interface Props {
		dataProvider: ADataProvider
	}
	const props = withDefaults(defineProps<Props>(), {})
	const dp = props.dataProvider
	const route = useRoute()
	
	const totalPages = computed(() =>
		Math.ceil(dp.rowCount.value / dp.pageSize.value)
	)
	const maxVisiblePages = 10

	// Generate href for SEO when urlPageParam is set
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

		// Adjust start if we're near the end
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
</script>

<style lang="scss">
	.pagination {
		text-align: right;
		ul {
			list-style-type: none;
			padding: 0px;
			margin: 0px;
			display: flex;
			flex-direction: row;
			flex-wrap: wrap;
			align-content: center;
			justify-content: flex-end;
			gap: 5px;
			li {
				display: flex;
				align-items: center;

				.ellipsis {
					padding: 8px 12px;
					color: #666;
					font-weight: bold;
					user-select: none;
				}
			}
		}
	}
</style>
