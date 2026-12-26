<template lang="pug">
nav.k-pagination-modern(v-if="showPagination || totalPages > 1" :aria-label="t('Pagination Navigation')")
	.pagination-meta(v-if="showTotalLabel")
		slot(
			name="total"
			:rowCountMeta="rowCountMeta"
			:isApproximate="Boolean(isApproximate)"
			:verifiedCount="verifiedCount ?? 0"
			:totalCountLabel="totalCountLabel ?? ''"
		)
			span.pagination-total(
				:class="{ 'is-approximate': isApproximate, 'is-exact': !isApproximate }"
				:data-accuracy="isApproximate ? 'approximate' : 'exact'"
				:aria-label="isApproximate ? t('Approximate total') : t('Total items')"
				role="status"
			) {{ totalCountLabel }}
	ul.pagination-list
		li.nav-prev(v-if="showPrevButton")
			KButton.nav-btn(
				@click="goToPrev"
				:disabled="!showPrevButton"
				:href="getPageHref(currentPage - 1)"
				size="small"
				type="light"
				:aria-label="t('Previous Page')"
			) ‹

		li.nav-first(v-if="showFirstEllipsis")
			KButton.page-btn(
				@click="goToFirst"
				:href="getPageHref(1)"
				size="small"
				type="light"
				:aria-label="t('Go to Page 1')"
			) 1
		
		li.nav-ellipsis.first-ellipsis(v-if="showFirstEllipsis")
			span.ellipsis ...

		li.nav-page(v-for="item in visiblePages" :key="item" :class="{ 'is-active': item === currentPage }")
			KButton.page-btn(
				@click="() => pageClicked(item)"
				:href="getPageHref(item)"
				size="small"
				:type="item === currentPage ? 'primary' : 'light'"
				:aria-current="item === currentPage ? 'page' : undefined"
				:aria-label="t('Page') + ' ' + item"
			) {{ item }}

		li.nav-ellipsis.last-ellipsis(v-if="showLastEllipsis && !isApproximate")
			span.ellipsis ...

		li.nav-last(v-if="showLastEllipsis && !isApproximate")
			KButton.page-btn(
				@click="goToLast"
				:href="getPageHref(totalPages)"
				size="small"
				type="light"
				:aria-label="t('Go to Page') + ' ' + totalPages"
			) {{ totalPages }}

		li.nav-next(v-if="showNextButton")
			KButton.nav-btn(
				@click="goToNext"
				:disabled="!showNextButton"
				:href="getPageHref(currentPage + 1)"
				size="small"
				type="light"
				:aria-label="t('Next Page')"
			) ›

		li.nav-load-more(v-if="isRefillCapped")
			slot(
				name="refill-capped"
				:rowCountMeta="rowCountMeta"
				:continueLoading="continueLoading"
			)
				KButton.load-more-btn(
					@click="continueLoading?.()"
					size="small"
					type="light"
					:aria-label="t('Continue loading more results')"
				) {{ t('Continue loading') }}
</template>

<script setup lang="ts">
import type { KPaginationProps } from '@katlux/preset-modern/types'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()

defineProps<KPaginationProps>()
</script>

<style lang="scss" scoped>
.k-pagination-modern {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	flex-wrap: wrap;
	gap: var(--component-gap, 8px);
	font-family: var(--font-family);

	.pagination-meta {
		display: inline-flex;
		align-items: center;
	}

	.pagination-total {
		font-size: var(--font-size-sm);
		color: var(--neutral-500);
		padding: 0 var(--spacing-xs, 4px);
	}

	.pagination-list {
		display: flex;
		gap: 4px;
		list-style: none;
		padding: 0;
		margin: 0;
		align-items: center;
		flex-wrap: wrap;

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

	@media (max-width: 640px) {
		justify-content: center;

		.pagination-list {
			justify-content: center;
		}
	}

	@media (max-width: 480px) {
		.pagination-list {
			li.nav-first,
			li.nav-last,
			li.nav-ellipsis {
				display: none;
			}
		}
	}
}
</style>
