<template lang="pug">
h1 Checkbox
p.api-description Use the KCheckbox component to allow the user to select one or more items from a set.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Checkboxes
					KGrid(direction="column")
						KCheckbox(v-model="checkbox1Checked") Checkbox1({{checkbox1Checked}})
						KCheckbox(disabled) Checkbox1
			template(#code)
				CodeBlock
					pre.
						KCheckbox(v-model="checkbox1Checked") Checkbox1
						KCheckbox(disabled) Checkbox disabled
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KCheckbox component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td disabled
									td boolean
									td false
									td Disables the checkbox
								tr
									td value
									td any
									td undefined
									td The value to be used when the checkbox is checked in a group
								tr
									td v-model
									td boolean | array
									td false
									td Binding value for the checkbox
</template>

<script lang="ts" setup>
import { ref } from 'vue'
const checkbox1Checked = ref(false)
</script>

<style lang="sass"></style>
