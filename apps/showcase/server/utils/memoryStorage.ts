import type { TDataRow } from '@katlux/providers';


interface IGlobalStorage {
	datatable: TDataRow[]
	treeData: TDataRow[]
	encryptedDatatable: TDataRow[]
	encryptedSearchIndex?: any
}
export const globalStorage: IGlobalStorage = {
	datatable: [],
	treeData: [],
	encryptedDatatable: [],
	encryptedSearchIndex: undefined
}
