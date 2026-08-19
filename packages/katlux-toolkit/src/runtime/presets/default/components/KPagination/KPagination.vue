<template lang="pug">
nav.k-pagination(v-if="totalPages > 1" :aria-label="navAriaLabel || 'Pagination Navigation'")
	ul
		li(v-if="showPrevButton")
			KButton(@click="goToPrev" :href="getPageHref(dp.currentPage.value - 1)" size="small" variant="outline" :aria-label="prevAriaLabel || 'Previous Page'") ‹
		
		li(v-if="showFirstEllipsis")
			KButton(@click="goToFirst" :href="getPageHref(1)" size="small" variant="outline" :aria-label="firstPageAriaLabel || 'Go to Page 1'") 1
		
		li(v-if="showFirstEllipsis")
			span.ellipsis ...
		
		li(v-for="item in visiblePages" :key="item")
			KButton(
				@click="pageClicked(item)"
				:href="getPageHref(item)"
				:class="{'light': item==dp.currentPage.value}"
				size="small"
				:aria-current="item === dp.currentPage.value ? 'page' : undefined"
				:aria-label="`Page ${item}`"
			) {{item}}
		
		li(v-if="showLastEllipsis")
			span.ellipsis ...
		
		li(v-if="showLastEllipsis")
			KButton(@click="goToLast" :href="getPageHref(totalPages)" size="small" variant="outline" :aria-label="`Go to Page ${totalPages}`") {{totalPages}}
		
		li(v-if="showNextButton")
			KButton(@click="goToNext" :href="getPageHref(dp.currentPage.value + 1)" size="small" variant="outline" :aria-label="nextAriaLabel || 'Next Page'") ›
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
	dp: any
	totalPages: number
	getPageHref: (page: number) => string | undefined
	visiblePages: number[]
	showPrevButton: boolean
	showNextButton: boolean
	showFirstEllipsis: boolean
	showLastEllipsis: boolean
	pageClicked: (item: number) => void
	goToPrev: () => void
	goToNext: () => void
	goToFirst: () => void
	goToLast: () => void
	navAriaLabel?: string
	prevAriaLabel?: string
	nextAriaLabel?: string
	firstPageAriaLabel?: string
}>()
</script>

<style lang="scss" scoped>
.k-pagination {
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
