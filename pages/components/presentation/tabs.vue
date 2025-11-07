<template lang="pug">
	UITabs
		UITabItem(title="Section 1" :isOpen="true")
			Datatable(
				:dataProvider="serverSideDataProvider"
				:visibleFields="visibleFields"
				:rowActions="rowActions"
				:bulkActions="bulkActions")
		
		UITabItem(title="Section 2")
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
	const serverSideDataProvider = new CServerSideDataProvider()

	serverSideDataProvider.sortList.value = sortList
	serverSideDataProvider.setBulkActions(bulkActions).setRowActions(rowActions)
	serverSideDataProvider.setPageDataHandler(
		async (
			currentPage: number,
			pageSize: number,
			filter: IDataFilter,
			sortList: IDataSort[]
		): Promise<IDataResult> => {
			return await $fetch<IDataResult>('/api/datatable', {
				query: {
					pageNumber: currentPage,
					pageSize: pageSize,
					filter: filter,
					sortList: sortList,
				},
			})
		}
	)
</script>

<style lang="sass"></style>
