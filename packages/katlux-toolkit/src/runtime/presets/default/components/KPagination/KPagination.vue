<template lang="pug">
nav.k-pagination(v-if="showPagination || totalPages > 1" :aria-label="t('Pagination Navigation')")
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
		
		li.nav-ellipsis.last-ellipsis(v-if="showLastEllipsis && !isApproximate")
			span.ellipsis ...
		
		li.nav-last(v-if="showLastEllipsis && !isApproximate")
			KButton(@click="goToLast" :href="getPageHref(totalPages)" size="small" variant="outline" :aria-label="t('Go to Page') + ' ' + totalPages") {{totalPages}}
		
		li.nav-next(v-if="showNextButton")
			KButton(@click="goToNext" :href="getPageHref(currentPage + 1)" size="small" variant="outline" :aria-label="t('Next Page')") ›

		li.nav-load-more(v-if="isRefillCapped")
			slot(
				name="refill-capped"
				:rowCountMeta="rowCountMeta"
				:continueLoading="continueLoading"
			)
				KButton.load-more-btn(
					@click="continueLoading?.()"
					size="small"
					variant="outline"
					:aria-label="t('Continue loading more results')"
				) {{ t('Continue loading') }}
</template>

<script setup lang="ts">
import type { ADataProvider, IRowCountMeta } from '@katlux/providers'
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
	rowCountMeta?: IRowCountMeta | null
	isApproximate?: boolean
	hasMore?: boolean
	isRefillCapped?: boolean
	verifiedCount?: number
	showPagination?: boolean
	showTotalLabel?: boolean
	totalCountLabel?: string
	continueLoading?: () => void
}>()
</script>

<style lang="scss" scoped>
.k-pagination {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	flex-wrap: wrap;
	gap: var(--component-gap, 8px);
	text-align: right;

	.pagination-meta {
		display: inline-flex;
		align-items: center;
	}

	.pagination-total {
		font-size: var(--font-size-sm, 0.875rem);
		color: var(--neutral-600, #555);
		padding: 0 var(--spacing-xs, 4px);
	}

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
				color: var(--neutral-500, #666);
				font-weight: bold;
				user-select: none;
			}
		}
	}

	@media (max-width: 640px) {
		justify-content: center;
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
