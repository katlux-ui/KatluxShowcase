import {
	useFilterLogic as providersUseFilterLogic,
	evaluateFilter,
	filterTreeData,
	filterData,
	applyOperator,
	compareAnd,
	compareOr,
	compareIn,
	compareContains,
	compareEqual,
	compareValues,
	normalizeFilterValue,
	normalizeIndexTerm,
	foldAscii,
	type INormalizeOptions
} from '@katlux/providers'

export const useFilterLogic = providersUseFilterLogic
export {
	evaluateFilter,
	filterTreeData,
	filterData,
	applyOperator,
	compareAnd,
	compareOr,
	compareIn,
	compareContains,
	compareEqual,
	compareValues,
	normalizeFilterValue,
	normalizeIndexTerm,
	foldAscii,
	type INormalizeOptions
}