import {
	useFilterLogic as providersUseFilterLogic,
	evaluateFilter,
	filterTreeData,
	filterData,
	applyOperator,
	compareAnd,
	compareOr,
	compareIn,
	compareEqual,
	compareValues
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
	compareEqual,
	compareValues
}