import type { TDataRow } from '@katlux/providers';


interface IGlobalStorage {
	datatable: TDataRow[]
	treeData: TDataRow[]
}
export const globalStorage: IGlobalStorage = {
	datatable: [],
	treeData: []
}
