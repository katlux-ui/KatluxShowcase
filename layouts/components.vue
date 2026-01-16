<template lang="pug">
	.layout
		AppHeader
		aside.component-aside
			UIAccordion
				UIAccordionItem(title="Form Elements" :isOpen="isFormElementsOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/button')" @click="navigateToComponent('form-elements/button')" isLink=true) Button
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/checkbox')" @click="navigateToComponent('form-elements/checkbox')" isLink=true) Checkbox
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/radiobox')" @click="navigateToComponent('form-elements/radiobox')" isLink=true) Radiobox
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/textbox')" @click="navigateToComponent('form-elements/textbox')" isLink=true) Textbox
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/textarea')" @click="navigateToComponent('form-elements/textarea')" isLink=true) Textarea
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/combobox')" @click="navigateToComponent('form-elements/combobox')" isLink=true) Combobox
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/rangeslider')" @click="navigateToComponent('form-elements/rangeslider')" isLink=true) RangeSlider
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/masktextbox')" @click="navigateToComponent('form-elements/masktextbox')" isLink=true) MaskTextbox
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/datetimepicker')" @click="navigateToComponent('form-elements/datetimepicker')" isLink=true) DatetimePicker
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/three')" @click="navigateToComponent('form-elements/three')" isLink=true) Three
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/searchtree')" @click="navigateToComponent('form-elements/searchtree')" isLink=true) Searchtree
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('form-elements/searchtreedropdown')" @click="navigateToComponent('form-elements/searchtreedropdown')" isLink=true) Searchtreedropdown
				UIAccordionItem(title="Presentation" :isOpen="isPresentationOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/calendar')" @click="navigateToComponent('presentation/calendar')" isLink=true) Calendar
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/modal')" @click="navigateToComponent('presentation/modal')" isLink=true) Modal
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/datatable')" @click="navigateToComponent('presentation/datatable')" isLink=true) Datatable
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/dataIterator')" @click="navigateToComponent('presentation/dataIterator')" isLink=true) DataIterator
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/tabs')" @click="navigateToComponent('presentation/tabs')" isLink=true) Tabs
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/panel')" @click="navigateToComponent('presentation/panel')" isLink=true) Panel
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/dropdown')" @click="navigateToComponent('presentation/dropdown')" isLink=true) Dropdown
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/grid')" @click="navigateToComponent('presentation/grid')" isLink=true) Grid
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/accordion')" @click="navigateToComponent('presentation/accordion')" isLink=true) Accordion
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('presentation/alert')" @click="navigateToComponent('presentation/alert')" isLink=true) Alert
				UIAccordionItem(title="Others" :isOpen="isOthersOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('others/contextmenu')" @click="navigateToComponent('others/contextmenu')" isLink=true) ContextMenu
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('others/icon')" @click="navigateToComponent('others/icon')" isLink=true) Icon
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('others/tooltip')" @click="navigateToComponent('others/tooltip')" isLink=true) Tooltip
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('others/request-provider')" @click="navigateToComponent('others/request-provider')" isLink=true) RequestProvider
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('others/cacheviewer')" @click="navigateToComponent('others/cacheviewer')" isLink=true) CacheViewer
				UIAccordionItem(title="Directives" :isOpen="isDirectivesOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentDirective('validation/')" @click="navigateToDirective('validation/')" isLink=true) Validation
						UIButton(size="small" type="primary" :disabled="isCurrentDirective('click-outside/')" @click="navigateToDirective('click-outside/')" isLink=true) Click Outside
		main.content
			slot
		AppFooter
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
	.layout {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		> * {
			flex: 1;
		}

		.component-aside {
			max-width: 200px;
			padding: 20px;

			ul {
				list-style-type: none;
				padding: 0px;
				margin: 0px;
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
	}
</style>
