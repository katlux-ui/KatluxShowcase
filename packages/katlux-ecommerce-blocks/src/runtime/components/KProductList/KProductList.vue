<template>
<div class="k-product-list" :class="{ 'is-grid': isGrid, 'is-list': !isGrid }">
	<!-- If there's a custom template provided via default slot -->
	<template v-if="$slots.default">
		<div class="list-container" :style="isGrid ? gridStyles : listStyles">
			<slot v-for="(item, index) in props.dataProvider.pageData.value" :item="item" :index="index"></slot>
		</div>
	</template>

	<!-- Otherwise, use the default KProductListItem -->
	<template v-else>
		<div class="list-container" :style="isGrid ? gridStyles : listStyles">
			<KProductListItem
				v-for="(item, index) in props.dataProvider.pageData.value" 
				:key="item.id || index"
				:item="item"
				:row-actions="rowActions"
			>
				<template v-for="(_, slot) in $slots" #[slot]="scope">
					<slot :name="slot" v-bind="scope"></slot>
				</template>
			</KProductListItem>
		</div>
	</template>

	<div class="footer">
		<KPagination class="pagination" :dataProvider="props.dataProvider" />
	</div>
</div>
</template>

<script lang="ts" setup>
import type { KProductItemData, KProductRowAction } from '@katlux/providers'
import { ADataProvider } from '@katlux/providers'
import { useKProductListLogic } from './KProductList.logic'

const props = withDefaults(defineProps<{
	dataProvider: ADataProvider
	layout?: 'grid' | 'list'
	rowActions?: KProductRowAction[]
	gridColumns?: number | string
	gap?: string
}>(), {
	layout: 'grid',
	rowActions: () => [],
	gridColumns: 4,
	gap: '1rem'
})

const { isGrid, gridStyles, listStyles } = useKProductListLogic(props as any)
</script>

<style lang="scss" scoped>
.k-product-list {
	width: 100%;
	
	.list-container {
		width: 100%;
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
