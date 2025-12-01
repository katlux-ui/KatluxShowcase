<template lang="pug">
	UIModal(ref="editModalRef")
		template(#header) Edit Data
		template(#content)
			UIGrid(direction="column" align="stretch")
				UITextbox(v-model="form.name" placeholder="Name")
				UITextbox(v-model="form.email" placeholder="Email")
		template(#footer)
			UIGrid(justify="space-between")
				UIButton(type="secondary" @click="editModalRef.closeModal()") Cancel
				UIButton(type="primary" @click="save(form)") Save
				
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
					UITextbox(v-model="form.name" placeholder="Name search..." showClear)
					UITextbox(v-model="form.email" placeholder="Email search..." showClear)
					UICombobox.combobox-filter(:dataProvider="comboboxDataProvider" :labelField="'email'" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox :placeholder="'Select an item'")
			UITabItem(title="Create")
				UIGrid(direction="column" align="stretch")
					UITextbox(v-model="form.name" placeholder="Name")
					UITextbox(v-model="form.email" placeholder="Email")
					UIButton(@click="save(form)") Save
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
	import { CClientSideDataProvider } from '~/components/NUIToolkit/services/DataProvider/CClientSideDataProvider'
	import { CAPIServerSideDataProvider } from '~/components/NUIToolkit/services/DataProvider/CAPIServerSideDataProvider'
	import type {
		TDataRow,
		IDataResult,
		IDataFilter,
		IDataSort,
	} from '~/components/NUIToolkit/services/DataProvider/types'
	import { EDataFilterOperator } from '~/components/NUIToolkit/services/DataProvider/types'
import { CAPIClientSideDataProvider } from '~/components/NUIToolkit/services/DataProvider/CAPIClientSideDataProvider'

	interface IForm {
		id: string
		name: string
		email: string
	}

	const form = ref<IForm>({
		id: '',
		name: '',
		email: '',
	})
	const save = async (formData: IForm) => {
		try {
			if (formData.id) {
				const result = await $fetch('/api/exampleDataList', {
					method: 'PUT',
					body: {
						id: formData.id,
						name: formData.name,
						email: formData.email,
					},
				})
				editModalRef.value?.closeModal()
			} else {
				const result = await $fetch('/api/exampleDataList', {
					method: 'POST',
					body: {
						name: formData.name,
						email: formData.email,
					},
				})
			}
			form.value = {
				id: '',
				name: '',
				email: '',
			}
			refreshData()
		} catch (e) {
			console.error('Saving failed:', e)
		}
	}


	const name = ref('')
	const email = ref('')
	const selectedItem = ref()
	const visibleFields = ref(['id', 'name', 'email'])

	const editModalRef = ref()


	const rowActions = [
		{
			label: 'Edit',
			action: (selectedRow: TDataRow) => {
				form.value = {
					id: selectedRow.id,
					name: selectedRow.name,
					email: selectedRow.email,
				}
				editModalRef.value?.openModal()
			},
		},
		{
			label: 'Delete',
			action: async (selectedRow: TDataRow) => {
				try {
					await $fetch('/api/exampleDataList', {
						method: 'DELETE',
						body: {
							id: selectedRow.id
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
			action: async (selectedRows: TDataRow[], selectAll: boolean) => {
				try {
					await $fetch('/api/exampleDataList', {
						method: 'DELETE',
						body: {
							id: selectedRows.map((row: TDataRow) => row.id),
						},
					})
					refreshData()
				} catch (e) {
					console.error('Delete failed:', e)
				}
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



	watch(
		() => [form.value.name, form.value.email, selectedItem.value],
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
			serverSideDataProvider.setFilter(filter)
		}
	)
	const comboboxDataProvider = new CAPIClientSideDataProvider()
	comboboxDataProvider.setAPIUrl('/api/exampleDataList')

	const serverSideDataProvider = new CAPIServerSideDataProvider({
		sortList: sortList,
		bulkActions: bulkActions,
		rowActions: rowActions,
	})
	serverSideDataProvider.setAPIUrl('/api/exampleDataList')
	function refreshData() {
		serverSideDataProvider.loadPageData()
	}


</script>

<style lang="sass"></style>
```
