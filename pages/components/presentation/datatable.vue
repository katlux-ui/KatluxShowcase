<template lang="pug">
UIGrid(:flex-child="true")
	UIPanel
		template(#header)
			h3 Datatable with client side data provider and name&email filter
		ClientOnly
			UIGrid
				UIGrid(align="center")
					UITextbox(v-model="name" placeholder="Name search...")
					UITextbox(v-model="email" placeholder="Email search...")
					UICombobox.combobox-filter(:dataProvider="comboboxDataProvider" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox :placeholder="'Select an item'")
					span Filtered: {{ filteredCount }} / Total: {{ totalCount }}
				Datatable(
					:dataProvider="clientSideDataProvider"
					:visibleFields="visibleFields"
					:rowActions="rowActions"
					:bulkActions="bulkActions"
		)
	UIPanel
		template(#header)
			h3 Datatable with server side data provider without bulkActions nor rowActions
		ClientOnly
			Datatable(
				:dataProvider="serverSideDataProvider"
				:visibleFields="visibleFields"
				:rowActions="rowActions"
				:bulkActions="bulkActions"
		)
	UIPanel
		template(#header)
			h3 Datatable with empty server side data provider
		ClientOnly
			Datatable(
				:dataProvider="serverSideDataProvider2"
				:visibleFields="visibleFields"
				:rowActions="rowActions"
				:bulkActions="bulkActions"
		)
</template>

<script lang="ts" setup>
	import { CClientSideDataProvider } from '~/components/UIToolkit/presentation/UIDatatable/CClientSideDataProvider'
	import { CServerSideDataProvider } from '~/components/UIToolkit/presentation/UIDatatable/CServerSideDataProvider'
	import type {
		TDataRow,
		IDataResult,
		IDataFilter,
	} from '~/components/UIToolkit/presentation/UIDatatable/types'
	import { EDataFilterOperator } from '~/components/UIToolkit/presentation/UIDatatable/types'

	const datatableAllData = ref<TDataRow[]>([])
	const comboboxRows = ref<TDataRow[]>([])
	const name = ref('')
	const email = ref('')
	const selectedItem = ref()

	const visibleFields = ref(['name', 'email'])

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
	const clientSideDataProvider = new CClientSideDataProvider([])
	clientSideDataProvider.setBulkActions(bulkActions).setRowActions(rowActions)
	const comboboxDataProvider = new CClientSideDataProvider(comboboxRows.value)
	comboboxDataProvider.pageSize.value = 100

	const filteredCount = computed(
		() => clientSideDataProvider.filteredData.value.length
	)
	const totalCount = computed(
		() => clientSideDataProvider.allData.value.length
	)

	void visibleFields.value
	void filteredCount.value
	void totalCount.value
	void selectedItem.value
	void comboboxDataProvider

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
						.filter((it) => it && it.label)
						.map((it) => ({
							operator: EDataFilterOperator.Equal,
							field: { email: it.label },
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
					(selectedValue as { label?: string } | null)?.label
				) {
					filters.push({
						operator: EDataFilterOperator.Equal,
						field: {
							email: (selectedValue as { label: string }).label,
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

			clientSideDataProvider.filter.value = filter as IDataFilter
		}
	)

	const serverSideDataProvider = new CServerSideDataProvider()
	serverSideDataProvider.setPageDataHandler(
		(currentPage: number, pageSize: number): IDataResult => {
			const startIndex = (currentPage - 1) * pageSize
			const endIndex = startIndex + pageSize
			return {
				rows: datatableAllData.value.slice(startIndex, endIndex),
				rowCount: datatableAllData.value.length,
			}
		}
	)
	//serverSideDataProvider.setBulkActions(bulkActions).setRowActions(rowActions)

	const serverSideDataProvider2 = new CServerSideDataProvider()
	serverSideDataProvider2.setPageDataHandler(
		(currentPage: number, pageSize: number) => {
			console.log(currentPage, pageSize)
			return {
				rows: [],
				rowCount: 0,
			}
		}
	)
	serverSideDataProvider2
		.setBulkActions(bulkActions)
		.setRowActions(rowActions)

	// Update data providers when data is fetched
	onMounted(async () => {
		const response = await $fetch<IDataResult>('/api/datatable')

		// Generate combobox rows from the fetched data
		comboboxRows.value = response.rows.map((row) => ({
			label: row.email,
		}))

		// Update the data providers with fetched data
		clientSideDataProvider.setData(response.rows)
		comboboxDataProvider.setData(comboboxRows.value)
	})
</script>

<style lang="scss" scoped>
	.combobox-filter {
		width: 500px;
	}
</style>
