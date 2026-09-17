<template>
<div class="k-product-list" :class="{ 'is-grid': isGrid, 'is-list': !isGrid }" :style="containerVars">
	<!-- Loading state -->
	<div v-if="loading" class="loading-container">
		<slot name="loading" :loading="loading">
			<div class="list-container">
				<div v-for="i in skeletonCount" :key="i" class="k-product-skeleton-card">
					<div class="skeleton-image"></div>
					<div class="skeleton-details">
						<div class="skeleton-line skeleton-title"></div>
						<div class="skeleton-line skeleton-price"></div>
					</div>
				</div>
			</div>
		</slot>
	</div>

	<!-- Empty state -->
	<div v-else-if="pageRows.length === 0" class="empty-container">
		<slot name="empty">
			<div class="k-product-empty-state">
				<p class="empty-message">{{ props.emptyText || t('No products found') }}</p>
			</div>
		</slot>
	</div>

	<!-- If there's a custom template provided via default slot -->
	<template v-else-if="$slots.default">
		<div class="list-container">
			<slot v-for="(item, index) in pageRows" :item="item" :index="index"></slot>
		</div>
	</template>

	<!-- Otherwise, use the default KProductListItem -->
	<template v-else>
		<div class="list-container">
			<KProductListItem
				v-for="(item, index) in pageRows" 
				:key="item.id || index"
				:item="item"
				:row-actions="rowActions"
				:locale="props.locale"
			>
				<template v-for="(_, slot) in $slots" #[slot]="scope">
					<slot :name="slot" v-bind="scope"></slot>
				</template>
			</KProductListItem>
		</div>
	</template>

	<div class="footer" v-if="!loading && pageRows.length > 0">
		<KPagination
			class="pagination"
			:dataProvider="props.dataProvider"
			:currentPage="props.currentPage"
			:pageSize="props.pageSize"
			@update:currentPage="emit('update:currentPage', $event)"
			@update:pageSize="emit('update:pageSize', $event)"
		/>
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import type { KProductItemData, KProductRowAction } from '@katlux/providers'
import { ADataProvider } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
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
}>(), {
	layout: 'grid',
	rowActions: () => [],
	gridColumns: 4,
	gap: '1rem',
	locale: undefined,
	emptyText: undefined,
	currentPage: undefined,
	pageSize: undefined
})

const { isGrid, pageRows, loading } = useKProductListLogic(props as any, emit)

const skeletonCount = computed(() => Number(props.gridColumns) || 4)

const containerVars = computed(() => ({
	'--k-product-grid-cols': String(props.gridColumns),
	'--k-product-gap': props.gap
}))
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
