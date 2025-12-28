import type { TDataRow } from "~/components/NUIToolkit/services/types";


interface IGlobalStorage {
	datatable: TDataRow[]
}
export const globalStorage: IGlobalStorage = {
	datatable: []
}
