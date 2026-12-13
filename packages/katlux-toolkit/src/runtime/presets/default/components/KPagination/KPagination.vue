<template lang="pug">
nav.k-pagination(v-if="totalPages > 1" :aria-label="t('Pagination Navigation')")
	ul
		li.nav-prev(v-if="showPrevButton")
			KButton(@click="goToPrev" :href="getPageHref(currentPage - 1)" size="small" variant="outline" :aria-label="t('Previous Page')") ‹
		
		li.nav-first(v-if="showFirstEllipsis")
			KButton(@click="goToFirst" :href="getPageHref(1)" size="small" variant="outline" :aria-label="t('Go to Page 1')") 1
		
		li.nav-ellipsis.first-ellipsis(v-if="showFirstEllipsis")
			span.ellipsis ...
		
		li.nav-page(v-for="item in visiblePages" :key="item" :class="{ 'is-active': item === currentPage }")
			KButton(
				@click="pageClicked(item)"
				:href="getPageHref(item)"
				:class="{'light': item==currentPage}"
				size="small"
				:aria-current="item === currentPage ? 'page' : undefined"
				:aria-label="t('Page') + ' ' + item"
			) {{item}}
		
		li.nav-ellipsis.last-ellipsis(v-if="showLastEllipsis")
			span.ellipsis ...
		
		li.nav-last(v-if="showLastEllipsis")
			KButton(@click="goToLast" :href="getPageHref(totalPages)" size="small" variant="outline" :aria-label="t('Go to Page') + ' ' + totalPages") {{totalPages}}
		
		li.nav-next(v-if="showNextButton")
			KButton(@click="goToNext" :href="getPageHref(currentPage + 1)" size="small" variant="outline" :aria-label="t('Next Page')") ›
</template>

<script setup lang="ts">
import type { ADataProvider } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()

defineProps<{
	dp?: ADataProvider
	currentPage: number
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

	@media (max-width: 640px) {
		text-align: center;
		ul {
			justify-content: center;
			gap: 4px;

			li .ellipsis {
				padding: 4px 6px;
			}
		}
	}

	@media (max-width: 480px) {
		ul {
			li.nav-first,
			li.nav-last,
			li.nav-ellipsis {
				display: none;
			}
		}
	}
}
</style>
