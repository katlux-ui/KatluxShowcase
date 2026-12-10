<template lang="pug">
h1 TDataRow Type
p.api-description The base type for a single row of data throughout the Katlux provider system. It is a plain key-value map with no required fields, letting you use any data shape without defining a strict interface.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Examples
					p #[code TDataRow] is the element type in #[code pageData] and #[code rows] arrays returned by providers and APIs.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import type { TDataRow } from '@katlux/providers'

						// TDataRow is simply: Record&lt;string, unknown&gt;
						// Any plain object with string keys satisfies it.

						// 1. Any object is a valid TDataRow
						const userRow: TDataRow = { id: 1, name: 'Alice', role: 'admin', active: true }
						const productRow: TDataRow = { id: 'sku-001', title: 'Widget', price: 9.99 }

						// 2. Access fields by key (no TypeScript errors)
						console.log(userRow['name'])   // 'Alice'
						console.log(userRow['role'])   // 'admin'

						// 3. Rows in provider pageData
						import { CAPIFlatServerDataProvider } from '@katlux/providers'
						const provider = new CAPIFlatServerDataProvider()

						// pageData is Ref&lt;TDataRow[]&gt;
						provider.pageData.value.forEach((row: TDataRow) => {
						    console.log(row['id'], row['name'])
						})

						// 4. If you want typed rows, cast or define a typed wrapper
						interface User extends TDataRow {
						    id: number
						    name: string
						    role: string
						}

						const typedRows = provider.pageData.value as User[]
						typedRows.forEach(user => console.log(user.name))

						// 5. Used in IDataFilter field
						import type { IDataFilter } from '@katlux/providers'
						import { EDataFilterOperator } from '@katlux/providers'

						const filter: IDataFilter = {
						    operator: EDataFilterOperator.Equal,
						    field: { role: 'admin' },  // TDataRow — any plain object
						    active: true
						}
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Type Definition
				CodeBlock(lang="typescript")
					pre.
						// Full definition
						export type TDataRow = Record&lt;string, unknown&gt;
				p.api-description #[code TDataRow] is a key-value map type — it accepts any string key with #[code unknown] values. It is used as the element type of:
				table.api-table
					thead
						tr
							th Used in
							th As
					tbody
						tr
							td
								NuxtLink(to="/providers/types/IDataResult") IDataResult
								| .rows
							td TDataRow[]
						tr
							td
								NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
								| .field
							td TDataRow | IDataFilter[]
						tr
							td
								NuxtLink(to="/providers/types/ITreeNode") ITreeNode
								| .data
							td TDataRow
						tr
							td provider.pageData
							td Ref&amp;lt;TDataRow[]&amp;gt;
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
