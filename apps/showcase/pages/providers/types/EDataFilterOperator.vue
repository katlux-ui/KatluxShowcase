<template lang="pug">
h1 EDataFilterOperator Enum
p.api-description
	| Enumerates all comparison and logical operators available in the Katlux filtering system. Use these constants when constructing an 
	NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
	|  object — never hardcode the raw string values.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Examples
					p Import the enum and use its members in #[code IDataFilter] objects passed to #[code provider.setFilter()].
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { EDataFilterOperator } from '@katlux/providers'
						import type { IDataFilter } from '@katlux/providers'

						// --- Comparison operators (leaf filters) ---

						// Equal: field === value
						const eqFilter: IDataFilter = {
						    operator: EDataFilterOperator.Equal,        // "=="
						    field: { status: 'active' },
						    active: true
						}

						// Not equal: field !== value
						const neqFilter: IDataFilter = {
						    operator: EDataFilterOperator.NotEqual,     // "!="
						    field: { role: 'guest' },
						    active: true
						}

						// Greater than: field > value
						const gtFilter: IDataFilter = {
						    operator: EDataFilterOperator.GreaterThan,  // ">"
						    field: { price: 50 },
						    active: true
						}

						// In: field is one of [...values]
						const inFilter: IDataFilter = {
						    operator: EDataFilterOperator.In,           // "in"
						    field: { id: [1, 2, 3] },
						    active: true
						}

						// Not in: field is none of [...values]
						const ninFilter: IDataFilter = {
						    operator: EDataFilterOperator.NotIn,        // "nin"
						    field: { category: ['archived', 'deleted'] },
						    active: true
						}

						// --- Logical operators (compound filters) ---

						// And: ALL sub-filters must match
						const andFilter: IDataFilter = {
						    operator: EDataFilterOperator.And,          // "and"
						    field: [
						        { operator: EDataFilterOperator.Equal, field: { active: true }, active: true },
						        { operator: EDataFilterOperator.GreaterThan, field: { age: 18 }, active: true }
						    ],
						    active: true
						}

						// Or: ANY sub-filter must match
						const orFilter: IDataFilter = {
						    operator: EDataFilterOperator.Or,           // "or"
						    field: [
						        { operator: EDataFilterOperator.Equal, field: { role: 'admin' }, active: true },
						        { operator: EDataFilterOperator.Equal, field: { role: 'manager' }, active: true }
						    ],
						    active: true
						}

						provider.setFilter(andFilter)
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Enum Members
				p.api-description Each member maps to a string value used internally during filter evaluation.
				table.api-table
					thead
						tr
							th Member
							th Value
							th Category
							th Description
					tbody
						tr
							td Equal
							td "=="
							td Comparison
							td Field value must equal the specified value.
						tr
							td NotEqual
							td "!="
							td Comparison
							td Field value must not equal the specified value.
						tr
							td GreaterThan
							td ">"
							td Comparison
							td Field value must be greater than the specified value.
						tr
							td LessThan
							td "<"
							td Comparison
							td Field value must be less than the specified value.
						tr
							td GreaterThanOrEqual
							td ">="
							td Comparison
							td Field value must be greater than or equal to the specified value.
						tr
							td LessThanOrEqual
							td "<="
							td Comparison
							td Field value must be less than or equal to the specified value.
						tr
							td In
							td "in"
							td Comparison
							td Field value must be one of the values in the provided array.
						tr
							td NotIn
							td "nin"
							td Comparison
							td Field value must not be any of the values in the provided array.
						tr
							td And
							td "and"
							td Logical
							td All sub-filters in #[code field] array must match.
						tr
							td Or
							td "or"
							td Logical
							td At least one sub-filter in #[code field] array must match.
						tr
							td Nand
							td "nand"
							td Logical
							td Not-And. At least one sub-filter must NOT match.
						tr
							td Nor
							td "nor"
							td Logical
							td Not-Or. None of the sub-filters must match.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
