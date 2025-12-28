import { ref, type Ref } from 'vue'
import { ADataProvider } from './ADataProvider'
import type { TDataRow, IDataFilter, IDataProviderOptions } from '../types'
import { useFilterLogic } from '~/components/NUIToolkit/composables/useFilterLogic'
import { useSortLogic } from '~/components/NUIToolkit/composables/useSortLogic'

const { evaluateFilter } = useFilterLogic()
const { sortData } = useSortLogic()


export class CClientSideDataProvider extends ADataProvider {
	allData: Ref<TDataRow[]> = ref([])
	filteredData: Ref<TDataRow[]> = ref([])

	constructor(options?: IDataProviderOptions) {
		super(options)
	}

	setData(data: TDataRow[]) {
		this.allData.value = [...data]
		this.loadPageData()
	}

	async loadPageData(): Promise<void> {

		// Apply filters
		if (!this.filter.value) {
			this.filteredData.value = this.allData.value
		} else this.filteredData.value = this.allData.value.filter((row: TDataRow) => {
			return evaluateFilter(this.filter.value as IDataFilter, row)
		})
		this.rowCount.value = this.filteredData.value.length

		// Apply sort
		if (this.sortList.value.length > 0)
			this.filteredData.value = sortData(this.sortList.value, this.filteredData.value)
		// Apply pagination
		const startIndex = (this.currentPage.value - 1) * this.pageSize.value
		const endIndex = startIndex + this.pageSize.value
		this.pageData.value = this.filteredData.value.slice(startIndex, endIndex)
	}

	refreshData(): void {

	}

}
