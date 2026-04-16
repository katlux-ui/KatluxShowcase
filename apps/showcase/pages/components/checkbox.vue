<template lang="pug">
h1 Checkbox
p.api-description Use the KCheckbox component to allow the user to select one or more items from a set.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Basic Checkboxes")
			template(#showcase)
				KGrid(direction="column")
					KCheckbox(v-model="checkbox1Checked") Checkbox1({{checkbox1Checked}})
					KCheckbox(disabled) Checkbox1

		ShowcaseViewer(title="Validation States")
			template(#showcase)
				KGrid(direction="column")
					.showcase-validation-controls
						.control-field.state-selector
							label State
							KCombobox(v-model="validState" :dataProvider="validationStatesProvider" labelField="label" valueField="value" placeholder="Select state" closeOnSelect)
						.control-field.message-input
							label message
							KTextbox(v-model="validText" placeholder="Enter validation message")
					KCheckbox(v-model="validCheck" :validation="validState" :validationText="validText") I agree to the terms and conditions
			template(#code)
				CodeBlock
					pre(v-pre).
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
							td false
							td Binding value for the checkbox
						tr
							td validation
							td 'success' | 'warning' | 'error' | null
							td null
							td Semantic validation state.
						tr
							td validationText
							td string
							td ''
							td message to display below the checkbox.
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
const checkbox1Checked = ref(false)

const validState = ref<any>(null)
const validText = ref('You must agree to continue')
const validCheck = ref(false)

const validationStatesProvider = new CFlatClientDataProvider()
validationStatesProvider.setData([
	{ label: 'None', value: null },
	{ label: 'Success', value: 'success' },
	{ label: 'Warning', value: 'warning' },
	{ label: 'Error', value: 'error' }
])
</script>

<style lang="sass"></style>
