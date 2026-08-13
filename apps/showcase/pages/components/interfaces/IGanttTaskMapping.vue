<template lang="pug">
h1 IGanttTaskMapping Interface
p.api-description Defines property field mapping overrides for task objects rendered on the timeline in KGantt.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Example
					p Configure custom field mappings when task objects use non-default property names.
			template(#code)
				CodeBlock(lang="typescript")
					pre(v-pre).
						const customTaskMapping: IGanttTaskMapping = {
						    id: 'taskId',
						    startDate: 'start_at',
						    endDate: 'finish_at',
						    title: 'name',
						    color: 'badgeColor',
						    appearance: 'styleVariant'
						}
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				p.api-description Available mapping keys on IGanttTaskMapping.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Default
							th Description
					tbody
						tr
							td id
							td string
							td 'id'
							td Task unique identifier field
						tr
							td startDate
							td string
							td 'startDate'
							td Task starting timeline point or date field
						tr
							td endDate
							td string
							td 'endDate'
							td Task ending timeline point or date field
						tr
							td title
							td string
							td 'title'
							td Task bar display text field
						tr
							td color
							td string
							td 'color'
							td Task bar custom hex/CSS color field
						tr
							td appearance
							td 'filled' | 'bordered' | 'dashed' | 'shaded'
							td 'filled'
							td Task bar visual style variant field
						tr
							td type
							td string
							td 'type'
							td Task type field for resource placement rules
						tr
							td tasks
							td string
							td 'tasks'
							td Property on resource rows containing the task array
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
