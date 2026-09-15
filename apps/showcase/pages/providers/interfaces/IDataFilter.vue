<template lang="pug">
h1 IDataFilter Interface
p.api-description The recursive filter structure used by all Katlux data providers. Filters can express simple equality checks, range comparisons, membership tests (in/not-in), and complex nested logic (and/or/nand/nor) by composing #[code IDataFilter] instances.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Examples
					p Pass an #[code IDataFilter] to a data provider's #[code setFilter] method or as the #[code filter] constructor option.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { EDataFilterOperator } from '@katlux/providers'
						import type { IDataFilter } from '@katlux/providers'

						// 1. Simple equality — find users named "Alice"
						const simpleFilter: IDataFilter = {
						    operator: EDataFilterOperator.Equal,
						    field: { name: 'Alice' },
						    active: true
						}

						// 2. Range filter — find records with price > 100
						const rangeFilter: IDataFilter = {
						    operator: EDataFilterOperator.GreaterThan,
						    field: { price: 100 },
						    active: true
						}

						// 3. Membership test — find items in a set of IDs
						const inFilter: IDataFilter = {
						    operator: EDataFilterOperator.In,
						    field: { id: [1, 2, 3, 5, 8] },
						    active: true
						}

						// 4. Compound AND — active admins only
						const compoundFilter: IDataFilter = {
						    operator: EDataFilterOperator.And,
						    field: [
						        { operator: EDataFilterOperator.Equal, field: { active: true },  active: true },
						        { operator: EDataFilterOperator.Equal, field: { role: 'admin' }, active: true }
						    ],
						    active: true
						}

						// Apply to any flat or tree provider
						provider.setFilter(simpleFilter)

						// Pass immediate = true to bypass debounce
						provider.setFilter(simpleFilter, true)

						// Pass null to clear the filter
						provider.setFilter(null)
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				p.api-description All three fields are required on every #[code IDataFilter] object, including nested ones.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td operator
							td
								NuxtLink(to="/providers/types/EDataFilterOperator") EDataFilterOperator
							td The comparison or logical operation to apply. Use comparison operators (#[code Equal], #[code GreaterThan], #[code In], etc.) for leaf filters, and logical operators (#[code And], #[code Or], etc.) for compound filters.
						tr
							td field
							td
								NuxtLink(to="/providers/types/TDataRow") TDataRow
								|  | 
								NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
								| []
							td For leaf filters: a plain object mapping a field name to its expected value (e.g. #[code { name: 'Alice' }]). For logical compound filters: an array of nested #[code IDataFilter] objects.
						tr
							td active
							td boolean
							td When #[code false], the filter is present but ignored by the provider engine. Set to #[code true] to apply it.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
