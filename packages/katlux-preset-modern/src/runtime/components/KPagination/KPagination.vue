<template lang="pug">
nav.k-pagination-modern(v-if="totalPages > 1" :aria-label="t('Pagination Navigation')")
	ul.pagination-list
		li(v-if="showPrevButton")
			KButton.nav-btn(
				@click="goToPrev"
				:disabled="!showPrevButton"
				:href="getPageHref(dp.currentPage.value - 1)"
				size="small"
				type="light"
				:aria-label="t('Previous Page')"
			) ‹

		li(v-if="showFirstEllipsis")
			KButton.page-btn(
				@click="goToFirst"
				:href="getPageHref(1)"
				size="small"
				type="light"
				:aria-label="t('Go to Page 1')"
			) 1
		
		li(v-if="showFirstEllipsis")
			span.ellipsis ...

		li(v-for="item in visiblePages" :key="item")
			KButton.page-btn(
				@click="() => pageClicked(item)"
				:href="getPageHref(item)"
				size="small"
				:type="item === dp.currentPage.value ? 'primary' : 'light'"
				:aria-current="item === dp.currentPage.value ? 'page' : undefined"
				:aria-label="t('Page') + ' ' + item"
			) {{ item }}

		li(v-if="showLastEllipsis")
			span.ellipsis ...

		li(v-if="showLastEllipsis")
			KButton.page-btn(
				@click="goToLast"
				:href="getPageHref(totalPages)"
				size="small"
				type="light"
				:aria-label="t('Go to Page') + ' ' + totalPages"
			) {{ totalPages }}

		li(v-if="showNextButton")
			KButton.nav-btn(
				@click="goToNext"
				:disabled="!showNextButton"
				:href="getPageHref(dp.currentPage.value + 1)"
				size="small"
				type="light"
				:aria-label="t('Next Page')"
			) ›
</template>

<script setup lang="ts">
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()

defineProps<{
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
.k-pagination-modern {
	display: flex;
	justify-content: flex-end;
	font-family: var(--font-family);

	.pagination-list {
		display: flex;
		gap: 4px;
		list-style: none;
		padding: 0;
		margin: 0;
		align-items: center;

		li {
			display: flex;
			align-items: center;
		}
	}

	.ellipsis {
		padding: 0 4px;
		color: var(--neutral-400);
		font-size: var(--font-size-sm);
	}
}
</style>
