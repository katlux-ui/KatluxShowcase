import type { TDataRow } from "~/components/UIToolkit/services/DataProvider/types";


interface IGlobalStorage {
	datatable: TDataRow[]
}
export const globalStorage: IGlobalStorage = {
	datatable: []
}
