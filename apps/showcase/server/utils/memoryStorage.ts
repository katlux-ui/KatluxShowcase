import type { TDataRow } from "@katlux/providers/services/types.ts";


interface IGlobalStorage {
	datatable: TDataRow[]
	treeData: TDataRow[]
}
export const globalStorage: IGlobalStorage = {
	datatable: [],
	treeData: []
}
