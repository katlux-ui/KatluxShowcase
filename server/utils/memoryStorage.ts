import type { TDataRow } from "~/components/UIToolkit/presentation/UIDatatable/types";


interface IGlobalStorage {
	datatable: TDataRow[]
}
export const globalStorage: IGlobalStorage = {
	datatable: []
}
