import type { TDataRow } from './data'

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
	Nor = "nor",
	Between = "between",
	Contains = "contains",
	Like = "like"
}

export interface IDataFilter {
	operator: EDataFilterOperator
	field: TDataRow | IDataFilter | IDataFilter[]
	active: boolean
}

export interface IDataSort {
	field: string
	direction: 'asc' | 'desc'
}
