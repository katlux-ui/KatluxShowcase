<template lang="pug">
h1 Combobox
p.api-description Use the KCombobox component to allow users to select one or multiple options from a standardized list, with support for searching and remote data providers.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Single Select")
			template(#showcase)
				KCombobox.single-select(label="Example Label" :dataProvider="clientSideDataProvider" labelField="label" v-model="selectedItem" closeOnSelect :placeholder="'Select an item'")
			template(#code)
				CodeBlock
					pre.
						KCombobox(label="Example Label" :dataProvider="provider" labelField="label" v-model="selected" closeOnSelect placeholder="Select")

		ShowcaseViewer(title="Disabled")
			template(#showcase)
				KCombobox(:dataProvider="clientSideDataProvider" labelField="label" v-model="selectedItem" disabled :placeholder="'Select an item'")
			template(#code)
				CodeBlock
					pre.
						KCombobox(:dataProvider="provider" labelField="label" v-model="selected" disabled)

		ShowcaseViewer(title="Multi Select with Search")
			template(#showcase)
				KCombobox.multi-select(:dataProvider="clientSideDataProvider" labelField="label" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox :placeholder="'Select an item'")
			template(#code)
				CodeBlock
					pre.
						KCombobox(:dataProvider="provider" labelField="label" v-model="selectedMultiple" multiSelect searchbox maxSelectedDisplay="3")

		ShowcaseViewer(title="Value Field (Primitive ID Binding)")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					KCombobox(:dataProvider="clientSideDataProvider" labelField="label" valueField="label" v-model="selectedId" closeOnSelect :placeholder="'Select an item'")
					p Selected ID: {{ selectedId }}
			template(#code)
				CodeBlock
					pre.
						KCombobox(:dataProvider="provider" labelField="label" valueField="id" v-model="selectedId" closeOnSelect)

		ShowcaseViewer(title="Virtual Scrolling & Virtual Pagination")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					p.api-description Demonstrates smooth virtual pagination over a 500-item dataset with a page size of 20. Scrolling down automatically fetches the next page and dynamically virtualizes DOM nodes.
					KCombobox.single-select(
						label="Virtual Paginated Options (500 items)"
						:dataProvider="largePaginatedDataProvider"
						labelField="label"
						valueField="id"
						v-model="selectedVirtualItem"
						searchbox
						searchPlaceholder="Search 500 items..."
						closeOnSelect
						placeholder="Scroll to load more pages..."
					)
					p(v-if="selectedVirtualItem") Selected ID: {{ selectedVirtualItem }}
			template(#code)
				CodeBlock
					pre.
						// DataProvider configured with pageSize 20 and 500 items
						const provider = new CFlatClientDataProvider({ pageSize: 20 })
						provider.setData(Array.from({ length: 500 }, (_, i) => ({
							id: i + 1,
							label: `Option #${i + 1} (${['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'][i % 5]})`
						})))

						KCombobox(
							label="Virtual Paginated Options"
							:dataProvider="provider"
							labelField="label"
							valueField="id"
							v-model="selectedId"
							searchbox
							closeOnSelect
							placeholder="Scroll to load more pages..."
						)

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
					KCombobox(:dataProvider="clientSideDataProvider" labelField="label" v-model="selectedVal" :validation="validState" :validationText="validText" placeholder="Validation feedback on combobox")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KCombobox component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td label
									td string
									td ''
									td There will be a label.
								tr
									td dataProvider
									td 
										NuxtLink(to="/providers/classes/ADataProvider") ADataProvider
									td -
									td Required. The data provider instance to fetch options
								tr
									td labelField
									td string
									td -
									td Required. The field name to use for displaying the option label
								tr
									td modelValue (v-model)
									td any
									td null
									td Binding value for the selected item(s). Can be a primitive if valueField is set.
								tr
									td valueField
									td string
									td null
									td Optional. If set, v-model will bind to this field instead of the whole object.
								tr
									td closeOnSelect
									td boolean
									td false
									td Closes the dropdown when an item is selected
								tr
									td disabled
									td boolean
									td false
									td Disables the combobox
								tr
									td multiSelect
									td boolean
									td false
									td Enables multiple selection
								tr
									td maxSelectedDisplay
									td number | string | boolean
									td false
									td Maximum number of selected items to display as badges before summarizing
								tr
									td placeholder
									td string
									td 'select'
									td Placeholder text when no item is selected
								tr
									td searchbox
									td boolean
									td false
									td Enables a search input to filter options
								tr
									td searchPlaceholder
									td string
									td 'Search...'
									td Placeholder for the search input
								tr
									td searchtext (v-model:searchtext)
									td string
									td ''
									td Live search input text with two-way binding
								tr
									td fullWidth
									td boolean
									td true
									td Whether the dropdown should match at least the anchor width
								tr
									td teleportTo
									td string
									td undefined
									td Target element for dropdown teleportation
								tr
									td isOptionsOpen (v-model:isOptionsOpen)
									td boolean
									td undefined
									td Controls dropdown visibility externally
								tr
									td validation
									td 'success' | 'warning' | 'error' | null
									td null
									td Semantic validation state.
								tr
									td validationText
									td string
									td ''
									td message to display below the combobox.
								tr
									td virtualScroll
									td boolean
									td true
									td Enables virtual DOM windowing and virtual pagination on scroll
								tr
									td itemHeight
									td number
									td 40
									td Fixed height in pixels for each option item during virtual scrolling
								tr
									td buffer
									td number
									td 5
									td Number of extra items rendered outside visible viewport for smooth scrolling
								tr
									td visibleFields
									td Array&lt;String&gt; | null
									td null
									td Fields to display in the dropdown list
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KCombobox component.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td update:modelValue
									td ComboboxItem | ComboboxItem[] | null
									td Fired when an item is selected or deselected
								tr
									td update:isOptionsOpen
									td boolean
									td Fired when the options dropdown opens or closes
								tr
									td update:searchtext
									td string
									td Fired when the search input text changes (for v-model:searchtext)
								tr
									td scroll-state-change
									td { loadedCount: number; hasMore: boolean; lastAppendedPage: number; totalCount: number }
									td Fired when virtual scroll pagination state updates
</template>

<script lang="ts" setup>
	import { ref } from 'vue'
	import { CFlatClientDataProvider } from '@katlux/providers'
	const items = [
		{ label: 'Apple' },
		{ label: 'Banana' },
		{ label: 'Cherry' },
		{ label: 'Date' },
		{ label: 'Elderberry' },
		{ label: 'Fig' },
		{ label: 'Grape' },
		{ label: 'Honeydew' },
		{ label: 'Kiwi' },
		{ label: 'Lemon' },
	]
	const clientSideDataProvider = new CFlatClientDataProvider()
	clientSideDataProvider.setData(items)

	const selectedItem = ref(items[2])
	const selectedId = ref('Cherry')

	const validState = ref<any>(null)
	const validText = ref('Please select an item')
	const selectedVal = ref(null)

	const validationStatesProvider = new CFlatClientDataProvider()
	validationStatesProvider.setData([
		{ label: 'None', value: null },
		{ label: 'Success', value: 'success' },
		{ label: 'Warning', value: 'warning' },
		{ label: 'Error', value: 'error' }
	])

	const largeItems = Array.from({ length: 500 }, (_, i) => ({
		id: i + 1,
		label: `Option #${i + 1} (${['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'][i % 5]})`
	}))
	const largePaginatedDataProvider = new CFlatClientDataProvider({ pageSize: 20 })
	largePaginatedDataProvider.setData(largeItems)
	const selectedVirtualItem = ref<any>(null)
</script>

<style lang="scss">
	.single-select {
		width: 500px;
	}
	.multi-select {
		width: 500px;
	}
</style>
