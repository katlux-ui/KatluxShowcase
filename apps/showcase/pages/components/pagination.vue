<template lang="pug">
h1 Pagination
p.api-description Use the #[code KPagination] component to navigate across pages of records, either connected directly to an #[code ADataProvider] or in standalone mode with two-way #[code v-model] binding.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Standalone Pagination" subtitle="Controlled page navigation with v-model and total items")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					.values
						span.label Active Page:
						span.value {{ standalonePage }}
						span.label Total Pages:
						span.value {{ Math.ceil(totalItems / pageSize) }}
					KPagination(
						v-model="standalonePage"
						:totalItems="totalItems"
						:pageSize="pageSize"
						:maxVisiblePages="7"
					)
			template(#code)
				CodeBlock
					pre(v-pre).
						KPagination(
						  v-model="page"
						  :totalItems="100"
						  :pageSize="10"
						  :maxVisiblePages="7"
						)

		ShowcaseViewer(title="Provider-Connected Pagination" subtitle="Synchronized directly with an ADataProvider instance")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					.values
						span.label Provider Page:
						span.value {{ dataProvider.currentPage }}
						span.label Total Rows:
						span.value {{ dataProvider.rowCount }}
					KPagination(:dataProvider="dataProvider" :maxVisiblePages="5")
			template(#code)
				CodeBlock
					pre(v-pre).
						const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
						dataProvider.setData(items)

						KPagination(:dataProvider="dataProvider" :maxVisiblePages="5")

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the #[code KPagination] component using these attributes.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td dataProvider
							td #[code ADataProvider]
							td #[code undefined]
							td Optional data provider. When provided, automatically synchronizes with provider page and page size.
						tr
							td v-model / modelValue
							td #[code number]
							td #[code 1]
							td Active page number with two-way data binding.
						tr
							td v-model:currentPage / currentPage
							td #[code number]
							td #[code 1]
							td Explicit named prop for active page number.
						tr
							td v-model:pageSize / pageSize
							td #[code number]
							td #[code 10]
							td Number of items per page.
						tr
							td totalItems
							td #[code number]
							td #[code undefined]
							td Total record count (required for standalone mode when no #[code dataProvider] is supplied).
						tr
							td maxVisiblePages
							td #[code number]
							td #[code 10]
							td Maximum number of visible numeric page buttons shown.

			KPanel
				template(#header) Events
				p.api-description Events emitted by the #[code KPagination] component.
				table.api-table
					thead
						tr
							th Name
							th Payload
							th Description
					tbody
						tr
							td update:modelValue
							td #[code (page: number)]
							td Emitted when active page changes.
						tr
							td update:currentPage
							td #[code (page: number)]
							td Emitted when active page changes.
						tr
							td update:pageSize
							td #[code (size: number)]
							td Emitted when page size changes.
						tr
							td change
							td #[code (page: number)]
							td Emitted when active page changes.
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const standalonePage = ref(1)
const totalItems = ref(100)
const pageSize = ref(10)

const sampleData = Array.from({ length: 85 }, (_, i) => ({
	id: i + 1,
	name: `Item #${i + 1}`,
	category: `Category ${((i % 4) + 1)}`
}))

const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
dataProvider.setData(sampleData)
</script>

<style lang="scss" scoped>
.values {
	display: flex;
	gap: 8px;
	font-size: 14px;
	align-items: center;

	.label {
		color: var(--font-color-primary);
		font-weight: 600;
	}

	.value {
		color: var(--primary-500);
		font-family: monospace;
	}
}
</style>
