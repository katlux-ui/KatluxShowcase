<template lang="pug">
UIPanel
	template(#header)
		span Data Iterator
	
	UIGrid(direction="column" gap="10px" align="stretch")
		UITextbox(v-model="search" showClear)
		DataIterator(:dataProvider="dataProvider" :rowActions="rowActions" :bulkActions="bulkActions")
			template(#row="{ row }")
				UIPanel
					template(#header)
						span {{ row.name }}
					UIGrid(justify="space-between")
						UIGrid
							span {{ row.id }}
							span {{ row.name }}
							span {{ row.email }}
						UIGrid
							UIButton(label="Edit" @click="editRecord(row)") Edit
							UIButton(label="Delete" @click="deleteRecord(row)") Delete
</template>

<script lang="ts" setup>
import { CAPIServerSideDataProvider } from '~/components/UIToolkit/services/DataProvider/CAPIServerSideDataProvider'
import { EDataFilterOperator, type IDataFilter, type TDataRow } from '~/components/UIToolkit/services/DataProvider/types'
const dataProvider = new CAPIServerSideDataProvider({
	pageSize: 10,
})
dataProvider.setAPIUrl('/api/exampleDataList')

const search = ref('')

watch(search, () => {
	const filters: IDataFilter[] = []
	const nameFilter = {
		operator: EDataFilterOperator.In,
		field: {name: search.value},
		active: true,
	}
	const emailFilter = {
		operator: EDataFilterOperator.In,
		field: {email: search.value},
		active: true
	}
	if (search.value.length) {
		filters.push(nameFilter)
		filters.push(emailFilter)
	}
	if (filters.length > 0) {
		dataProvider.setFilter({
			operator: EDataFilterOperator.Or,
			field: filters,
			active: true
		})
	}else{
		dataProvider.setFilter(null)
	}
})
function editRecord(row: TDataRow){
	console.log(row)
}
function deleteRecord(row: TDataRow){
	console.log(row)
}
</script>

<style lang="scss">

</style>
