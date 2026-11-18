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

export const SEARCH_FILTER_NOT_OPERATOR = 'not' as const

export interface ISearchFilterNotNode {
	operator: typeof SEARCH_FILTER_NOT_OPERATOR
	field: TSearchFilterNode
	active: boolean
}

export interface ISearchFilterCompoundNode {
	operator: EDataFilterOperator.And | EDataFilterOperator.Or | EDataFilterOperator.Nand | EDataFilterOperator.Nor
	field: TSearchFilterNode[]
	active: boolean
}

export type TSearchFilterNode = IDataFilter | ISearchFilterNotNode | ISearchFilterCompoundNode

export interface IDataSort {
	field: string
	direction: 'asc' | 'desc'
}
