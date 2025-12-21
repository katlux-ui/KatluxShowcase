<template lang="pug">
	.layout
		header
			menu
				li
					a(href="/") Home
				li
					a(href="/about") About
				li
					a(href="/directives") Directives
		aside
			
			UIAccordion
				UIAccordionItem(title="Form Elements" :isOpen="isFormElementsOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/button')" @click="navigateToComponent('form-elements/button')") Button
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/checkbox')" @click="navigateToComponent('form-elements/checkbox')") Checkbox
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/radiobox')" @click="navigateToComponent('form-elements/radiobox')") Radiobox
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/textbox')" @click="navigateToComponent('form-elements/textbox')") Textbox
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/textarea')" @click="navigateToComponent('form-elements/textarea')") Textarea
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/combobox')" @click="navigateToComponent('form-elements/combobox')") Combobox
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/rangeslider')" @click="navigateToComponent('form-elements/rangeslider')") RangeSlider
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/masktextbox')" @click="navigateToComponent('form-elements/masktextbox')") MaskTextbox
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/datetimepicker')" @click="navigateToComponent('form-elements/datetimepicker')") DatetimePicker
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/three')" @click="navigateToComponent('form-elements/three')") Three
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/searchtree')" @click="navigateToComponent('form-elements/searchtree')") Searchtree
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/searchtreedropdown')" @click="navigateToComponent('form-elements/searchtreedropdown')") Searchtreedropdown
				UIAccordionItem(title="Presentation" :isOpen="isPresentationOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/calendar')" @click="navigateToComponent('presentation/calendar')") Calendar
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/modal')" @click="navigateToComponent('presentation/modal')") Modal
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/datatable')" @click="navigateToComponent('presentation/datatable')") Datatable
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/dataIterator')" @click="navigateToComponent('presentation/dataIterator')") DataIterator
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/tabs')" @click="navigateToComponent('presentation/tabs')") Tabs
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/panel')" @click="navigateToComponent('presentation/panel')") Panel
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/dropdown')" @click="navigateToComponent('presentation/dropdown')") Dropdown
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/grid')" @click="navigateToComponent('presentation/grid')") Grid
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/accordion')" @click="navigateToComponent('presentation/accordion')") Accordion
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/alert')" @click="navigateToComponent('presentation/alert')") Alert
				UIAccordionItem(title="Others" :isOpen="isOthersOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('others/contextmenu')" @click="navigateToComponent('others/contextmenu')") ContextMenu
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('others/icon')" @click="navigateToComponent('others/icon')") Icon
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('others/tooltip')" @click="navigateToComponent('others/tooltip')") Tooltip
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('others/request-provider')" @click="navigateToComponent('others/request-provider')") RequestProvider
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('others/cacheviewer')" @click="navigateToComponent('others/cacheviewer')") CacheViewer
				UIAccordionItem(title="Directives" :isOpen="isDirectivesOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentDirective('validation/')" @click="navigateToDirective('validation/')") Validation
						UIButton(size="small" type="primary" :disabled="isCurrentDirective('click-outside/')" @click="navigateToDirective('click-outside/')") Click Outside

					
		main.content
			slot
		footer
			p NUIShowcase
</template>
<script lang="ts" setup>
	const route = useRoute()

	function navigateToComponent(component: string) {
		navigateTo(`/components/${component}`)
	}
	function navigateToDirective(directive: string) {
		navigateTo(`/directives/${directive}`)
	}

	// Determine which accordion section should be open
	const isFormElementsOpen = computed(() => {
		return route.path.startsWith('/components/form-elements')
	})
	const isPresentationOpen = computed(() => {
		return route.path.startsWith('/components/presentation')
	})
	const isOthersOpen = computed(() => {
		return route.path.startsWith('/components/others')
	})
	const isDirectivesOpen = computed(() => {
		return route.path.startsWith('/directives')
	})

	// Check if a button should be disabled (matches current route)
	function isCurrentRoute(componentPath: string) {
		return route.path === `/components/${componentPath}`
	}
	function isCurrentDirective(directivePath: string) {
		return route.path === `/directives/${directivePath}`
	}
</script>
<style lang="scss">
	body {
		margin: 0px;
		padding: 0px;
		background-color: $background-color-light;
		font-family: $font-family;
	}
	ul {
		list-style-type: none;
		padding: 0px;
		margin: 0px;
	}
	.layout {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		> * {
			flex: 1;
		}
		header {
			min-width: 100%;
			background-color: $background-color-dark;
			padding: 10px;
			box-sizing: border-box;
			menu {
				list-style-type: none;
				padding: 0px;
				margin: 0px;
				display: flex;
				flex-direction: row;
				flex-wrap: nowrap;
				align-content: center;
				justify-content: flex-start;
				align-items: center;
				gap: 10px;
			}
		}
		aside {
			max-width: 200px;
			padding: 20px;
			ul {
				display: flex;
				flex-direction: column;
				flex-wrap: nowrap;
				align-content: flex-start;
				align-items: stretch;
				gap: 10px;

				ul {
					margin-left: 10px;
				}
			}
		}
		main {
			padding: 20px;
			max-width: calc(100% - 200px);
			box-sizing: border-box;
		}
		footer {
			min-width: 100%;
		}
	}
</style>
