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
				UIAccordionItem(title="Form Elements")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/button')") Button
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/checkbox')") Checkbox
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/radiobox')") Radiobox
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/textbox')") Textbox
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/textarea')") Textarea
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/combobox')") Combobox
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/rangeslider')") RangeSlider
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/masktextbox')") MaskTextbox
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/datetimepicker')") DatetimePicker
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/three')") Three
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/searchtree')") Searchtree
						UIButton(size="small" type="primary" @click="navigateToComponent('form-elements/searchtreedropdown')") Searchtreedropdown
				UIAccordionItem(title="Presentation")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" @click="navigateToComponent('presentation/calendar')") Calendar
						UIButton(size="small" type="primary" @click="navigateToComponent('presentation/modal')") Modal
						UIButton(size="small" type="primary" @click="navigateToComponent('presentation/datatable')") Datatable
						UIButton(size="small" type="primary" @click="navigateToComponent('presentation/tabs')") Tabs
						UIButton(size="small" type="primary" @click="navigateToComponent('presentation/panel')") Panel
						UIButton(size="small" type="primary" @click="navigateToComponent('presentation/dropdown')") Dropdown
						UIButton(size="small" type="primary" @click="navigateToComponent('presentation/grid')") Grid
						UIButton(size="small" type="primary" @click="navigateToComponent('presentation/accordion')") Accordion
						UIButton(size="small" type="primary" @click="navigateToComponent('presentation/alert')") Alert
				UIAccordionItem(title="Others")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" @click="navigateToComponent('others/contextmenu')") ContextMenu
						UIButton(size="small" type="primary" @click="navigateToComponent('others/icon')") Icon
						UIButton(size="small" type="primary" @click="navigateToComponent('others/tooltip')") Tooltip
				UIAccordionItem(title="Directives")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" @click="navigateToDirective('validation/')") Validation
						UIButton(size="small" type="primary" @click="navigateToDirective('click-outside/')") Click Outside

					
		main.content
			slot
		footer
			p UIShowcase
</template>
<script lang="ts" setup>
	function navigateToComponent(component: string) {
		navigateTo(`/components/${component}`)
	}
	function navigateToDirective(directive: string) {
		navigateTo(`/directives/${directive}`)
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
