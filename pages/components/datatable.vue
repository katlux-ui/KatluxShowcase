<template lang="pug">
KGrid(:flex-child="true")
	KGrid(align="center")
		KTextbox(v-model="name" placeholder="Name search..." showClear)
		KTextbox(v-model="email" placeholder="Email search..." showClear)
		KCombobox.combobox-filter(:dataProvider="comboboxDataProvider" :labelField="'email'" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox :placeholder="'Select an item'")
		span Filtered: {{ filteredCount }} / Total: {{ totalCount }}
	KPanel
		template(#header)
			h3 Datatable with client side data provider and name&email filter
		KDatatable(
			:dataProvider="clientSideDataProvider"
			:visibleFields="visibleFields"
			:rowActions="rowActions"
			:bulkActions="bulkActions"
		)
	KPanel
		template(#header)
			h3 Datatable with server side data provider without bulkActions nor rowActions
		KDatatable(
			:dataProvider="serverSideDataProvider"
			:visibleFields="visibleFields"
		)
	KPanel
		template(#header)
			h3 Datatable with Custom Cell Slots
		p.description You can customize individual cells using named slots: #[code #cell-fieldName]
		KDatatable(
			:dataProvider="clientSideDataProvider"
			:visibleFields="visibleFields"
		)
			template(#cell-id="{ value }")
				span.id-cell \#{{ value }}
			template(#cell-name="{ value }")
				.name-cell
					KIcon(iconname="user" :width="16" :height="16")
					strong {{ value }}
			template(#cell-email="{ value, row }")
				a.email-link(:href="`mailto:${value}`") {{ value }}
</template>

<script lang="ts" setup>
	import { CAPIFlatClientDataProvider } from '@katlux/providers/services/DataProvider/CAPIFlatClientDataProvider.ts'
	import { CAPIFlatServerDataProvider } from '@katlux/providers/services/DataProvider/CAPIFlatServerDataProvider.ts'
	import type {
		TDataRow,
		IDataFilter,
		IDataSort,
	} from '@katlux/providers/services/types.ts'
	import {EDataFilterOperator} from '@katlux/providers/services/types.ts'
	import {} from '@katlux/providers/services/types.ts'
	import { ECacheStrategy } from '@katlux/providers/services/types.ts'
	import { CacheProviderFactory } from '@katlux/providers/services/CacheProvider/CacheProviderFactory.ts'

	const name = ref('')
	const email = ref('')
	const selectedItem = ref()

	const visibleFields = ref(['id', 'name', 'email'])

	const rowActions = [
		{
			label: 'Edit',
			action: (selectedRow: TDataRow) => {
				console.log('edit', selectedRow)
			},
		},
		{
			label: 'Delete',
			action: (selectedRow: TDataRow) => {
				console.log('delete', selectedRow)
			},
		},
	]

	const bulkActions = [
		{
			label: 'Delete',
			action: (selectedRows: TDataRow[], selectAll: boolean) => {
				console.log('delete', selectedRows, selectAll)
			},
		},
		{
			label: 'Edit',
			action: (selectedRows: TDataRow[], selectAll: boolean) => {
				console.log('edit', selectedRows, selectAll)
			},
		},
		{
			label: 'More',
			action: (selectedRows: TDataRow[], selectAll: boolean) => {
				console.log('more', selectedRows, selectAll)
			},
		},
		{
			label: 'Even More',
			action: (selectedRows: TDataRow[], selectAll: boolean) => {
				console.log('even more', selectedRows, selectAll)
			},
		},
		{
			label: 'More More',
			action: (selectedRows: TDataRow[], selectAll: boolean) => {
				console.log('even more', selectedRows, selectAll)
			},
		},
	]
	const sortList: IDataSort[] = [
		{
			field: 'name',
			direction: 'asc',
		},
		{
			field: 'id',
			direction: 'asc',
		},
	]

	const filteredCount = computed(
		() => clientSideDataProvider.filteredData.value.length
	)
	const totalCount = computed(
		() => clientSideDataProvider.allData.value.length
	)

	watch(
		() => [name.value, email.value, selectedItem.value],
		([nameValue, emailValue, selectedValue]) => {
			const filters: IDataFilter[] = []

			const nameText = String(nameValue || '')
				.trim()
				.toLowerCase()
			const emailText = String(emailValue || '')
				.trim()
				.toLowerCase()

			if (nameText) {
				filters.push({
					operator: EDataFilterOperator.In,
					field: { name: nameText },
					active: true,
				})
			}

			if (emailText) {
				filters.push({
					operator: EDataFilterOperator.In,
					field: { email: emailText },
					active: true,
				})
			}

			if (selectedValue) {
				if (Array.isArray(selectedValue) && selectedValue.length > 0) {
					const orFilters: IDataFilter[] = selectedValue
						.filter((it) => it && it.email)
						.map((it) => ({
							operator: EDataFilterOperator.Equal,
							field: { email: it.email },
							active: true,
						}))
					if (orFilters.length > 0) {
						filters.push({
							operator: EDataFilterOperator.Or,
							field: orFilters,
							active: true,
						})
					}
				} else if (
					(selectedValue as { email?: string } | null)?.email
				) {
					filters.push({
						operator: EDataFilterOperator.Equal,
						field: {
							email: (selectedValue as { email: string }).email,
						},
						active: true,
					})
				}
			}

			const filter: IDataFilter = {
				operator: EDataFilterOperator.And,
				field: filters,
				active: filters.length > 0,
			}
			clientSideDataProvider.setFilter(filter)
			serverSideDataProvider.setFilter(filter)
		}
	)
	const clientSideDataProvider = new CAPIFlatClientDataProvider({
		sortList: sortList,
		SSR: true,
		cacheStrategy: ECacheStrategy.Session,
		cacheLifetime: 60 * 60 * 1000,
		urlPageParam: 'page2',
	})
	clientSideDataProvider.setAPIUrl('/api/exampleDataList')
	const comboboxDataProvider = new CAPIFlatServerDataProvider({
		SSR: true,
		pageSize: 10,
		sortList: sortList,
		cacheStrategy: ECacheStrategy.IndexedDB,
		cacheLifetime: 60 * 60 * 1000,
		deduplicate: true
	})
	comboboxDataProvider.setAPIUrl('/api/exampleDataList')

	const serverSideDataProvider = new CAPIFlatServerDataProvider({
		sortList: sortList,
		SSR: true,
		cacheStrategy: ECacheStrategy.IndexedDB,
		cacheLifetime: 60 * 60 * 1000,
		deduplicate: false,
		pageSize: 10,
		urlPageParam: 'page',
	})
	serverSideDataProvider.setAPIUrl('/api/exampleDataList')
	void visibleFields.value
	void filteredCount.value
	void totalCount.value
	void selectedItem.value
	void comboboxDataProvider
</script>

<style lang="scss" scoped>
	.combobox-filter {
		width: 500px;
	}
	.description {
		margin-bottom: 12px;
		color: #666;
		code {
			background: #f0f0f0;
			padding: 2px 6px;
			border-radius: 4px;
			font-family: monospace;
		}
	}
	.id-cell {
		color: #888;
		font-family: monospace;
		background: #f5f5f5;
		padding: 2px 8px;
		border-radius: 4px;
	}
	.name-cell {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.email-link {
		color: #007bff;
		text-decoration: none;
		&:hover {
			text-decoration: underline;
		}
	}
</style>
