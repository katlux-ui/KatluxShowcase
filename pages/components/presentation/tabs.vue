<template lang="pug">
	UIModal(ref="editModalRef")
		template(#header) Edit Data
		template(#content)
			UIGrid(direction="column" align="stretch")
				UITextbox(v-model="editName" placeholder="Name")
				UITextbox(v-model="editEmail" placeholder="Email")
		template(#footer)
			UIGrid(justify="space-between")
				UIButton(type="secondary" @click="closeEditModal") Cancel
				UIButton(type="primary" @click="saveEdit") Save
				
	UIGrid(direction="column" align="stretch")
		UITabs
			UITabItem(title="Datatable" :isOpen="true")
				Datatable(
					:dataProvider="serverSideDataProvider"
					:visibleFields="visibleFields"
					:rowActions="rowActions"
					:bulkActions="bulkActions")
				
			UITabItem(title="Filter")
				UIGrid(align="center")
					UITextbox(v-model="name" placeholder="Name search..." showClear)
					UITextbox(v-model="email" placeholder="Email search..." showClear)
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
	import { CAPIDataProvider } from '~/components/UIToolkit/presentation/UIDatatable/CAPIDataProvider'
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
	const formId = ref<String>('')
	const save = async (name: string, email: string) => {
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
	const editModalRef = ref()
	function openEditModal() {
		editModalRef.value?.openModal()
	}
	function closeEditModal() {
		editModalRef.value?.closeModal()
	}
	const editName = ref('')
	const editEmail = ref('')
	async function saveEdit() {
		try {
			const result = await $fetch('/api/datatable', {
				method: 'PUT',
				body: {
					id: formId.value,
					name: editName.value,
					email: editEmail.value,
				},
			})
			formId.value = ''
			editName.value = ''
			editEmail.value = ''
			refreshData()
		} catch (e) {
			console.error('Saving failed:', e)
		}
		closeEditModal()
	}
	const rowActions = [
		{
			label: 'Edit',
			action: (selectedRow: TDataRow) => {
				formId.value = selectedRow.id
				editName.value = selectedRow.name
				editEmail.value = selectedRow.email
				openEditModal()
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
			direction: 'desc',
		},
		{
			field: 'id',
			direction: 'asc',
		},
	]

	const comboboxDataProvider = new CClientSideDataProvider({
		pageSize: 100
	})
	comboboxDataProvider.setData(comboboxRows.value)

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
			serverSideDataProvider.setFilter(filter)
		}
	)
	const serverSideDataProvider = new CAPIDataProvider({
		sortList: sortList,
		bulkActions: bulkActions,
		rowActions: rowActions,
	})
	serverSideDataProvider.setAPIUrl('/api/datatable')
	function refreshData() {
		serverSideDataProvider.loadPageData()
	}
	// Update data providers when data is fetched
	onMounted(async () => {
		const response = await $fetch<IDataResult>('/api/datatable')

		// Generate combobox rows from the fetched data
		comboboxRows.value = response.rows.map((row) => ({
			label: row.email,
		}))

		// Update the data providers with fetched data
		comboboxDataProvider.setData(comboboxRows.value)

	})

	// Initial load for SSR
	await serverSideDataProvider.loadPageData()

</script>

<style lang="sass"></style>
```
