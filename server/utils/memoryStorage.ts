import type { TDataRow } from "~/components/NUIToolkit/services/DataProvider/types";


interface IGlobalStorage {
	datatable: TDataRow[]
}
export const globalStorage: IGlobalStorage = {
	datatable: []
}
