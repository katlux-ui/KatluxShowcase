<template lang="pug">
	UIGrid(direction="column" align="stretch")
		div {{serverSideDataProvider.pageData}}
		UITabs
			UITabItem(title="Datatable" :isOpen="true")
				Datatable(
					:dataProvider="serverSideDataProvider"
					:visibleFields="visibleFields"
					:rowActions="rowActions"
					:bulkActions="bulkActions")
				
			UITabItem(title="Filter")
				UIGrid(align="center")
					UITextbox(v-model="name" placeholder="Name search...")
					UITextbox(v-model="email" placeholder="Email search...")
					UICombobox.combobox-filter(:dataProvider="comboboxDataProvider" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox :placeholder="'Select an item'")
					span Filtered: {{ filteredCount }} / Total: {{ totalCount }}
			UITabItem(title="Create")
				UIGrid(direction="column" align="stretch")
					UITextbox(v-model="formName" placeholder="Name")
					UITextbox(v-model="formEmail" placeholder="Email")
					UIButton(@click="save(formName, formEmail)") Save
			UITabItem(title="Section 4")
				p This is a longer section with more detailed content.
				p Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
				p Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.

		//UITabs
			UITabItem(title="Section 2" :isOpen="true")
				p This is the second accordion section.
				p You can put any content here including:
				ul
					li Lists
					li Buttons
					li Forms
					li Other components
			
			UITabItem(title="Section 3")
				p This section demonstrates more complex content.
				UIButton(type="primary") Action Button
				UIButton(type="secondary") Another Button
			
			UITabItem(title="Section 4")
				p This is a longer section with more detailed content.
				p Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
				p Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.

		
	
	</template>

<script lang="ts" setup>
	import { CClientSideDataProvider } from '~/components/UIToolkit/presentation/UIDatatable/CClientSideDataProvider'
	import { CServerSideDataProvider } from '~/components/UIToolkit/presentation/UIDatatable/CServerSideDataProvider'
	import type {
		TDataRow,
		IDataResult,
		IDataFilter,
		IDataSort,
	} from '~/components/UIToolkit/presentation/UIDatatable/types'
	import { EDataFilterOperator } from '~/components/UIToolkit/presentation/UIDatatable/types'

	import { useDataProviderStore } from '~/stores/dataProvider'
	const dataProviderStore = useDataProviderStore()
	const formName = ref<String>('')
	const formEmail = ref<String>('')
	const save = async (name, email) => {
		try {
			// $fetch automatically serializes the 'body' object into JSON
			// and sends a POST request.
			const result = await $fetch('/api/datatable', {
				method: 'POST',
				body: {
					name: name,
					email: email,
				},
			})
			formName.value = ''
			formEmail.value = ''
			refreshData()
		} catch (e) {
			console.error('Saving failed:', e)
		}
	}

	const comboboxRows = ref<TDataRow[]>([])
	const name = ref('')
	const email = ref('')
	const selectedItem = ref()
	const visibleFields = ref(['id', 'name', 'email'])
	const filteredCount = computed(
		() => 0 //serverSideDataProvider.filteredData.value.length
	)
	const totalCount = computed(
		() => 0 //serverSideDataProvider.allData.value.length
	)

	const rowActions = [
		{
			label: 'Edit',
			action: (selectedRow: TDataRow) => {
				console.log('edit', selectedRow)
			},
		},
		{
			label: 'Delete',
			action: async (selectedRow: TDataRow) => {
				try {
					await $fetch('/api/datatable', {
						method: 'DELETE',
						body: {
							id: selectedRow.id,
							name: selectedRow.name,
							email: selectedRow.email,
						},
					})
					refreshData()
				} catch (e) {
					console.error('Delete failed:', e)
				}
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

	const comboboxDataProvider = new CClientSideDataProvider()
	//comboboxDataProvider.pageSize.value = 100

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
			//serverSideDataProvider.value.filter.value = filter as IDataFilter
		}
	)
	//const serverSideDataProvider = dataProviderStore.dataProvider
	const serverSideDataProvider = ref(new CServerSideDataProvider())

	//serverSideDataProvider.sortList.value = sortList //creates double
	//serverSideDataProvider.setBulkActions(bulkActions).setRowActions(rowActions)
	serverSideDataProvider.value.setPageDataHandler(
		async (
			currentPage: number,
			pageSize: number,
			filter: IDataFilter,
			sortList: IDataSort[]
		): Promise<IDataResult> => {
			/*return $fetch<IDataResult>('/api/datatable', {
				query: {
					pageNumber: currentPage,
					pageSize: pageSize,
					filter: filter,
					sortList: sortList,
				},
			})*/
			/*const { data } = await useFetch<IDataResult>('/api/datatable', {
				query: {
					pageNumber: currentPage,
					pageSize: pageSize,
					filter: filter,
					sortList: sortList,
				},
			})
			return data.value || { rows: [], rowCount: 0 }
	*/
			//return getDatatable(currentPage, pageSize, filter, sortList)
			const { data } = await useAsyncData('my-unique-key', () => {
				// The actual API call logic goes here
				return $fetch<IDataResult>('/api/datatable', {
					query: {
						pageNumber: currentPage,
						pageSize: pageSize,
						filter: filter,
						sortList: sortList,
					},
				})
			})
			return {
				rows: data.value?.rows || [],
				rowCount: data.value?.rowCount || 0,
			}
		}
	)
	const refreshData = async () => {
		/*const { data } = await useFetch<IDataResult>('/api/datatable')
		const response = data.value as IDataResult
			*/
		// Generate combobox rows from the fetched data
		/*comboboxRows.value = response.rows.map((row) => ({
			label: row.email,
		}))
		comboboxDataProvider.setData(comboboxRows.value)*/

		await serverSideDataProvider.value.loadPageData()
		console.log('dataprovider', serverSideDataProvider.value)
		console.log('server: ', import.meta.server)
		console.log('client: ', import.meta.client)
	}

	//if (import.meta.server)
	await refreshData()
	onMounted(async () => {})
</script>

<style lang="sass"></style>
