<template>
<div class="k-product-list" :class="{ 'is-grid': isGrid, 'is-list': !isGrid }" :style="containerVars">
	<!-- If there's a custom template provided via default slot -->
	<template v-if="$slots.default">
		<div class="list-container">
			<slot v-for="(item, index) in props.dataProvider.pageData.value" :item="item" :index="index"></slot>
		</div>
	</template>

	<!-- Otherwise, use the default KProductListItem -->
	<template v-else>
		<div class="list-container">
			<KProductListItem
				v-for="(item, index) in props.dataProvider.pageData.value" 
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

	<div class="footer">
		<KPagination class="pagination" :dataProvider="props.dataProvider" />
	</div>
</div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import type { KProductItemData, KProductRowAction } from '@katlux/providers'
import { ADataProvider } from '@katlux/providers'
import { useKProductListLogic } from './KProductList.logic'

const props = withDefaults(defineProps<{
	dataProvider: ADataProvider
	layout?: 'grid' | 'list'
	rowActions?: KProductRowAction[]
	gridColumns?: number | string
	gap?: string
	locale?: string
}>(), {
	layout: 'grid',
	rowActions: () => [],
	gridColumns: 4,
	gap: '1rem',
	locale: undefined
})

const { isGrid, gridStyles, listStyles } = useKProductListLogic(props as any)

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
