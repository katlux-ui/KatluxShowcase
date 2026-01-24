<template lang="pug">
.ui-pagination(v-if="totalPages > 1") 
	ul
		li(v-if="showPrevButton")
			UIButton(@click="goToPrev" :href="getPageHref(dp.currentPage.value - 1)" size="small" variant="outline") ‹
		
		li(v-if="showFirstEllipsis")
			UIButton(@click="goToFirst" :href="getPageHref(1)" size="small" variant="outline") 1
		
		li(v-if="showFirstEllipsis")
			span.ellipsis ...
		
		li(v-for="item in visiblePages" :key="item")
			UIButton(@click="pageClicked(item)" :href="getPageHref(item)" :class="{'light': item==dp.currentPage.value}" size="small") {{item}}
		
		li(v-if="showLastEllipsis")
			span.ellipsis ...
		
		li(v-if="showLastEllipsis")
			UIButton(@click="goToLast" :href="getPageHref(totalPages)" size="small" variant="outline") {{totalPages}}
		
		li(v-if="showNextButton")
			UIButton(@click="goToNext" :href="getPageHref(dp.currentPage.value + 1)" size="small" variant="outline") ›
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
}>()
</script>

<style lang="scss" scoped>
.ui-pagination {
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
