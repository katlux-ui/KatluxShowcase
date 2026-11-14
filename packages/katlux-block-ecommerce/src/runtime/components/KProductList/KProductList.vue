<template lang="pug">
.k-product-list(:class="{ 'is-grid': isGrid, 'is-list': !isGrid, 'is-virtual-scroll': props.virtualScroll }" :style="containerVars")
	//- Loading state
	.loading-container(v-if="loading")
		slot(name="loading" :loading="loading")
			.list-container
				.k-product-skeleton-card(v-for="i in skeletonCount" :key="i")
					.skeleton-image
					.skeleton-details
						.skeleton-line.skeleton-title
						.skeleton-line.skeleton-price

	//- Empty state
	.empty-container(v-else-if="isEmpty")
		slot(name="empty")
			.k-product-empty-state
				p.empty-message {{ props.emptyText || t('No products found') }}

	//- Virtual scrolling mode
	.k-product-virtual-container(
		v-else-if="props.virtualScroll"
		ref="containerRef"
		tabindex="0"
		role="feed"
		aria-busy="false"
		:style="containerCssVars"
		@scroll.passive="onScroll"
		@keydown.down.prevent="onKeyDownDown"
		@keydown.up.prevent="onKeyDownUp"
	)
		.k-virtual-spacer.is-top(aria-hidden="true")
		.list-container
			template(v-if="$slots.default")
				slot(v-for="(item, index) in displayProducts" :item="item" :index="startIndex + index")
			template(v-else)
				KProductListItem(
					v-for="(item, index) in displayProducts"
					:key="item.id || (startIndex + index)"
					:item="item"
					:row-actions="rowActions"
					:locale="props.locale"
				)
					template(v-for="(_, slot) in $slots" #[slot]="scope")
						slot(:name="slot" v-bind="scope")
		.k-virtual-spacer.is-bottom(aria-hidden="true")

	//- Traditional paginated mode
	template(v-else)
		.list-container(v-if="$slots.default")
			slot(v-for="(item, index) in pageRows" :item="item" :index="index")
		.list-container(v-else)
			KProductListItem(
				v-for="(item, index) in pageRows"
				:key="item.id || index"
				:item="item"
				:row-actions="rowActions"
				:locale="props.locale"
			)
				template(v-for="(_, slot) in $slots" #[slot]="scope")
					slot(:name="slot" v-bind="scope")

	.footer(v-if="!loading && !isEmpty && !props.virtualScroll")
		KPagination.pagination(
			:dataProvider="props.dataProvider"
			:urlPageParam="props.urlPageParam"
			@update:currentPage="emit('update:currentPage', $event)"
			@update:pageSize="emit('update:pageSize', $event)"
		)
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import type { KProductItemData, KProductRowAction } from '../../types/product'
import { ADataProvider } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useVirtualScroll } from '#toolkit/composables/useVirtualScroll'
import { useKProductListLogic } from './KProductList.logic'

const { t } = useKatluxI18n()

const emit = defineEmits<{
	(e: 'update:currentPage', page: number): void
	(e: 'update:pageSize', size: number): void
	(e: 'page-change', page: number): void
}>()

const props = withDefaults(defineProps<{
	dataProvider: ADataProvider
	layout?: 'grid' | 'list'
	rowActions?: KProductRowAction[]
	gridColumns?: number | string
	gap?: string
	locale?: string
	emptyText?: string
	currentPage?: number
	pageSize?: number
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
}>(), {
	layout: 'grid',
	rowActions: () => [],
	gridColumns: 4,
	gap: '1rem',
	locale: undefined,
	emptyText: undefined,
	currentPage: undefined,
	pageSize: undefined,
	virtualScroll: false,
	itemHeight: undefined,
	viewportHeight: 600,
	buffer: 2,
	urlPageParam: undefined
})

const { isGrid, pageRows, loading } = useKProductListLogic(props as any, emit)

const skeletonCount = computed(() => Number(props.gridColumns) || 4)

const containerVars = computed(() => ({
	'--k-product-grid-cols': String(props.gridColumns),
	'--k-product-gap': props.gap
}))

// Virtual scroll data source
const productItems = computed<KProductItemData[]>(() => {
	const currentRows = pageRows.value
	const dp = props.dataProvider as any
	if (props.virtualScroll) {
		if (Array.isArray(dp?.rowMap)) return dp.rowMap
		if (Array.isArray(dp?.rowMap?.value)) return dp.rowMap.value
		if (Array.isArray(dp?.allVisibleRows)) return dp.allVisibleRows
		if (Array.isArray(dp?.allVisibleRows?.value)) return dp.allVisibleRows.value
		if (Array.isArray(dp?.allData?.value)) return dp.allData.value
		if (Array.isArray(dp?.allData)) return dp.allData
		if (Array.isArray(dp?.data)) return dp.data
	}
	return currentRows
})

const columnsCount = computed(() => (isGrid.value ? Number(props.gridColumns) || 4 : 1))
const effectiveItemHeight = computed(() => {
	if (typeof props.itemHeight === 'number' && props.itemHeight > 0) return props.itemHeight
	return isGrid.value ? 350 : 140
})

const {
	visibleItems,
	startIndex,
	endIndex,
	topSpacerHeight,
	bottomSpacerHeight,
	containerRef,
	onScroll,
	scrollToIndex,
	containerCssVars
} = useVirtualScroll({
	items: productItems,
	itemHeight: effectiveItemHeight,
	containerHeight: props.viewportHeight || 600,
	columns: columnsCount,
	buffer: props.buffer ?? 2,
	virtualScroll: computed(() => !!props.virtualScroll),
	onThresholdReach: () => {
		const dp = props.dataProvider as any
		if (typeof dp?.loadMore === 'function') {
			dp.loadMore()
		} else if (typeof dp?.nextPage === 'function' && dp.hasMore) {
			dp.nextPage()
		}
	}
})

const displayProducts = computed(() => {
	if (props.virtualScroll) {
		return visibleItems.value
	}
	return pageRows.value
})

const isEmpty = computed(() => {
	if (props.virtualScroll) {
		return productItems.value.length === 0
	}
	return pageRows.value.length === 0
})

const onKeyDownDown = () => {
	if (containerRef.value) {
		containerRef.value.scrollTop += effectiveItemHeight.value
	}
}

const onKeyDownUp = () => {
	if (containerRef.value) {
		containerRef.value.scrollTop = Math.max(0, containerRef.value.scrollTop - effectiveItemHeight.value)
	}
}
</script>

<style lang="scss" scoped>
.k-product-list {
	width: 100%;
	
	.list-container {
		width: 100%;
	}

	&.is-grid .list-container {
		display: grid;
		grid-template-columns: repeat(var(--k-product-grid-cols, 4), minmax(0, 1fr));
		gap: var(--k-product-gap, 1rem);
	}

	&.is-list .list-container {
		display: flex;
		flex-direction: column;
		gap: var(--k-product-gap, 1rem);
	}

	.k-product-virtual-container {
		overflow-y: auto;
		max-height: var(--virtual-container-height, 600px);
		position: relative;
		width: 100%;

		&:focus-visible {
			outline: 2px solid var(--primary-color, #3b82f6);
			outline-offset: -2px;
		}

		.k-virtual-spacer {
			width: 100%;
			flex-shrink: 0;

			&.is-top {
				height: var(--virtual-spacer-top, 0px);
			}

			&.is-bottom {
				height: var(--virtual-spacer-bottom, 0px);
			}
		}
	}

	.k-product-empty-state {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 3rem 1rem;
		color: var(--text-color-muted, #6c757d);
		font-size: 1rem;
	}

	.k-product-skeleton-card {
		border: 1px solid var(--border-color-light, #e9ecef);
		border-radius: var(--border-radius-md, 8px);
		overflow: hidden;
		background: var(--bg-color-surface, #ffffff);
		display: flex;
		flex-direction: column;

		.skeleton-image {
			width: 100%;
			aspect-ratio: 1;
			background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
			background-size: 200% 100%;
			animation: skeleton-shimmer 1.5s infinite;
		}

		.skeleton-details {
			padding: 1rem;
			display: flex;
			flex-direction: column;
			gap: 0.5rem;

			.skeleton-line {
				height: 14px;
				border-radius: 4px;
				background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
				background-size: 200% 100%;
				animation: skeleton-shimmer 1.5s infinite;

				&.skeleton-title { width: 70%; }
				&.skeleton-price { width: 40%; height: 16px; }
			}
		}
	}

	@keyframes skeleton-shimmer {
		0% { background-position: 200% 0; }
		100% { background-position: -200% 0; }
	}

	.footer {
		display: flex;
		justify-content: flex-end;
		margin-top: var(--gap-lg, 24px);
		.pagination {
			flex: 1;
		}
	}
}
</style>
