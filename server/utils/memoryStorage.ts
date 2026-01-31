import type { TDataRow } from "@nui/providers/services/types";


interface IGlobalStorage {
	datatable: TDataRow[]
	treeData: TDataRow[]
}
export const globalStorage: IGlobalStorage = {
	datatable: [],
	treeData: []
}
