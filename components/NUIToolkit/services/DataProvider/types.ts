import type { ECacheStrategy } from "../RequestProvider/types"

export interface IDatatableAction {
	action: Function
	label: string
}

// DataRow is a map for a data row
export type TDataRow = { [key: string]: any }

export enum EDataFilterOperator {
	Equal = "==",
	NotEqual = "!=",
	GreaterThan = ">",
	LessThan = "<",
	GreaterThanOrEqual = ">=",
	LessThanOrEqual = "<=",
	In = "in",
	NotIn = "nin",
	And = "and",
	Or = "or",
	Nand = "nand",
	Nor = "nor"
}

// DataFilter interface for filtering data
export interface IDataFilter {
	operator: EDataFilterOperator
	field: TDataRow | IDataFilter[]
	active: Boolean
}

// DataSort interface for sorting data
export interface IDataSort {
	field: string
	direction: 'asc' | 'desc'
}

// DataResult interface for the result
export interface IDataResult {
	rowCount: number
	rows: TDataRow[]
}

// Function type for getting a page of data
export type TPageDataHandler = (currentPage: number, pageSize: number, filter: IDataFilter, sortList: IDataSort[]) => IDataResult | Promise<IDataResult>;

export interface IDataProviderOptions {
	filter?: IDataFilter
	sortList?: IDataSort[]
	pageSize?: number
	currentPage?: number
	rowActions?: Array<IDatatableAction>
	bulkActions?: Array<IDatatableAction>
	SSR?: boolean
	cacheStrategy?: ECacheStrategy
	cacheLifetime?: number
}
