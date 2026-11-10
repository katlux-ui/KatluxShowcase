import type { TDataRow, CSearchIndex } from '@katlux/providers';

interface IGlobalStorage {
	datatable: TDataRow[]
	treeData: TDataRow[]
	encryptedDatatable: TDataRow[]
	encryptedSearchIndex?: CSearchIndex
}
export const globalStorage: IGlobalStorage = {
	datatable: [],
	treeData: [],
	encryptedDatatable: [],
	encryptedSearchIndex: undefined
}
