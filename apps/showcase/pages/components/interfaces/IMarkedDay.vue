<template lang="pug">
h1 IMarkedDay Interface
p.api-description The `IMarkedDay` interface is used to highlight, annotate, or mark specific days with semantic meaning (such as events, holidays, or statuses) on the calendar.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage
					p `IMarkedDay` extends `IDefinedDay`, meaning it inherits the ability to target dates and apply basic styles. In addition, it allows you to assign a semantic `type` (like 'success' or 'error' which applies theme colors), a brief `label`, and a detailed `description` to provide context for why the day is marked.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Properties
						p.api-description Properties specific to `IMarkedDay` (inherits from `IDefinedDay`).
						table.api-table
							thead
								tr
									th Property
									th Type
									th Description
							tbody
								tr
									td type?
									td TMarkedDayType
									td The semantic type of the marked day, which determines its visual color theme (e.g., 'success', 'error', 'warning', 'primary', 'secondary', 'dark', 'default').
								tr
									td label?
									td string
									td A short text label displayed on or near the day.
								tr
									td description?
									td string
									td A more detailed description of the marked day, often shown in a tooltip or details view.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
