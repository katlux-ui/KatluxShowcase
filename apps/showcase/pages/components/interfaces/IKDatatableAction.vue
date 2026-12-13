<template lang="pug">
h1 IKDatatableAction Interface
p.api-description Defines a standardized action button or menu item used across datatables, iterators, tree views, and gantt charts.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Action Configuration
					p Actions can be configured as text buttons or icon-only buttons with specific semantic colors.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Properties
						p.api-description Properties available on IKDatatableAction.
						table.api-table
							thead
								tr
									th Property
									th Type
									th Description
							tbody
								tr
									td label
									td string
									td Textual description binding automatically locally
								tr
									td action
									td (target: any, selectAll?: boolean, filter?: any) => void
									td Callback executed on action trigger. Row Action: `(row) => void`. Bulk Action: `(selectedRows, selectAll, filter) => void`.
								tr
									td icon?
									td string
									td Optional embedded SVG icon representation identifier gracefully
								tr
									td iconOnly?
									td boolean
									td When true, hides the label text and displays only the icon, wrapped in a tooltip containing the label.
								tr
									td type?
									td 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark'
									td Semantic style variant applied to the underlying button.
								tr
									td visible?
									td (...args: any[]) => boolean
									td Controls visibility. Row Action: `(row) => boolean`. Bulk Action: `(selectedRows, selectAll) => boolean` or array-only `(rows) => boolean`; `KBulkActions` detects per-row vs. bulk predicates automatically at runtime without extra action props.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
