<template lang="pug">
KPanel
	template(#header)
		span Data Iterator
	
	KGrid(direction="column" gap="10px" align="stretch")
		KTextbox(v-model="search" showClear)
		KDataIterator(:dataProvider="dataProvider" :rowActions="rowActions" :bulkActions="bulkActions")
			template(#row="{ row }")
				KPanel
					template(#header)
						span {{ row.name }}
					KGrid(justify="space-between")
						KGrid
							span {{ row.id }}
							span {{ row.name }}
							span {{ row.email }}
						KGrid
							KButton(label="Edit" @click="editRecord(row)") Edit
							KButton(label="Delete" @click="deleteRecord(row)") Delete
</template>

<script lang="ts" setup>
import { CAPIFlatServerDataProvider } from '@katlux/providers/services/DataProvider/CAPIFlatServerDataProvider.ts'
import { EDataFilterOperator, type IDataFilter, type TDataRow } from '@katlux/providers/services/types.ts'
const dataProvider = new CAPIFlatServerDataProvider({
	pageSize: 10,
})
dataProvider.setAPIUrl('/api/exampleDataList')

const search = ref('')

watch(search, () => {
	const nameFilter = {
		operator: EDataFilterOperator.In,
		field: {name: search.value},
		active: search.value.length > 0,
	}
	const emailFilter = {
		operator: EDataFilterOperator.In,
		field: {email: search.value},
		active: search.value.length > 0
	}

	dataProvider.setFilter({
		operator: EDataFilterOperator.Or,
		field: [nameFilter, emailFilter],
		active: true
	})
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
