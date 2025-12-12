<template lang="pug">
UIGrid(:flex-child="true")
	UIGrid(align="center")
		UITextbox(v-model="name" placeholder="Name search..." showClear)
		UITextbox(v-model="email" placeholder="Email search..." showClear)
		UICombobox.combobox-filter(:dataProvider="comboboxDataProvider" :labelField="'email'" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox :placeholder="'Select an item'")
		span Filtered: {{ filteredCount }} / Total: {{ totalCount }}
	UIPanel
		template(#header)
			h3 Datatable with client side data provider and name&email filter
		Datatable(
			:dataProvider="clientSideDataProvider"
			:visibleFields="visibleFields"
			:rowActions="rowActions"
			:bulkActions="bulkActions"
		)
	UIPanel
		template(#header)
			h3 Datatable with server side data provider without bulkActions nor rowActions
		Datatable(
			:dataProvider="serverSideDataProvider"
			:visibleFields="visibleFields"
			:rowActions="rowActions"
			:bulkActions="bulkActions"
		)
</template>

<script lang="ts" setup>
	import { CAPIClientSideDataProvider } from '~/components/NUIToolkit/services/DataProvider/CAPIClientSideDataProvider'
	import { CAPIServerSideDataProvider } from '~/components/NUIToolkit/services/DataProvider/CAPIServerSideDataProvider'
	import { AAPIDataProvider } from '~/components/NUIToolkit/services/DataProvider/AAPIDataProvider'
	import type {
		TDataRow,
		IDataFilter,
		IDataSort,
	} from '~/components/NUIToolkit/services/types'
	import { EDataFilterOperator } from '~/components/NUIToolkit/services/types'
	import { ECacheStrategy } from '~/components/NUIToolkit/services/types'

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
	const clientSideDataProvider = new CAPIClientSideDataProvider({
		sortList: sortList,
		rowActions: rowActions,
		bulkActions: bulkActions,
		//SSR: true,
		//cacheStrategy: ECacheStrategy.Session,
		cacheLifetime: 5 * 60 * 1000
	})
	clientSideDataProvider.setAPIUrl('/api/exampleDataList')
	
	const comboboxDataProvider = new CAPIServerSideDataProvider(
		{
			//SSR: true,
			pageSize: 100,
			sortList: [
				{
					field: 'name',
					direction: 'asc',
				}
			],
			//cacheStrategy: ECacheStrategy.IndexedDB,
			cacheLifetime: 60 * 1000
		}
	)
	comboboxDataProvider.setAPIUrl('/api/exampleDataList')

	const serverSideDataProvider = new CAPIServerSideDataProvider({
		sortList: sortList,
		bulkActions: bulkActions,
		rowActions: rowActions,
		//SSR: true,
		//cacheStrategy: ECacheStrategy.IndexedDB,
		cacheLifetime: 60 * 1000
	})
	serverSideDataProvider.setAPIUrl('/api/exampleDataList')

	// Finalize all registered providers - handles SSR/client logic internally
	await AAPIDataProvider.finalize()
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
</style>
