<template lang="pug">
h1 IDefinedDay Interface
p.api-description The `IDefinedDay` interface is used to target a specific day or a recurring pattern of days within the calendar. It serves as the base for identifying dates and applying custom visual styles to them.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage
					p You can use the `IDefinedDay` interface to customize the appearance of specific dates. By providing a `date` (which can be a single date, a string, or a recurring date pattern) and an optional `dayStyle`, you can make specific days bold, underlined, disabled, or mark them as off-days.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Properties
						p.api-description The structure of the `IDefinedDay` interface.
						table.api-table
							thead
								tr
									th Property
									th Type
									th Description
							tbody
								tr
									td date
									td Date | string | IRecurringDate
									td The target date. Can be a Javascript `Date` object, a date string, or an `IRecurringDate` object to target multiple days.
								tr
									td dayStyle?
									td IDayStyle
									td Optional styling properties to apply to the targeted date(s), such as `isOffday`, `isBold`, `isUnderlined`, `isDisabled`, or `isCircled`.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
