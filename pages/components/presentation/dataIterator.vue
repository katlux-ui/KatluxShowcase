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
import { CAPIServerSideDataProvider } from '~/components/NUIToolkit/services/DataProvider/CAPIServerSideDataProvider'
import { EDataFilterOperator, type IDataFilter, type TDataRow } from '~/components/NUIToolkit/services/DataProvider/types'
const dataProvider = new CAPIServerSideDataProvider({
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
