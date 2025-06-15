<template lang="pug">
	.layout
		header
			menu
				li
					a(href="/") Home
				li
					a(href="/about") About
		aside
			
			ul
				li Form Elements
					ul
						li
							UIButton(@click="navigateToComponent('form-elements/button')") Button
						li
							UIButton(@click="navigateToComponent('form-elements/checkbox')") Checkbox
						li
							UIButton(@click="navigateToComponent('form-elements/radiobox')") Radiobox
						li
							UIButton(@click="navigateToComponent('form-elements/textbox')") Textbox
						li
							UIButton(@click="navigateToComponent('form-elements/textarea')") Textarea
						li
							UIButton(@click="navigateToComponent('form-elements/rangeslider')") RangeSlider
						li
							UIButton(@click="navigateToComponent('form-elements/dropdown')") Dropdown
						li
							UIButton(@click="navigateToComponent('form-elements/masktextbox')") MaskTextbox
						li
							UIButton(@click="navigateToComponent('form-elements/datetimepicker')") DatetimePicker
						li
							UIButton(@click="navigateToComponent('form-elements/calendar')") Calendar
				li Presentation
					ul 
						li
							UIButton(@click="navigateToComponent('presentation/popup')") Popup
						li
							UIButton(@click="navigateToComponent('presentation/datatable')") Datatable
						li
							UIButton(@click="navigateToComponent('presentation/tabs')") Tabs
						li
							UIButton(@click="navigateToComponent('presentation/panel')") Panel
						li
							UIButton(@click="navigateToComponent('presentation/grid')") Grid
						li
							UIButton(@click="navigateToComponent('presentation/accordion')") Accordion
						li
							UIButton(@click="navigateToComponent('presentation/alert')") Alert
				li Others
					ul
						li
							UIButton(@click="navigateToComponent('others/contextmenu')") ContextMenu
						li
							UIButton(@click="navigateToComponent('others/icon')") Icon
						li
							UIButton(@click="navigateToComponent('others/tooltip')") Tooltip
				li Directives
					ul
						li
							UIButton(@click="navigateToComponent('directives/validation/')") Validation

					
		main.content
			slot
		footer
			p UIShowcase
</template>
<script lang="ts" setup>
	import UIButton from '@/components/UIToolkit/form-elements/UIButton/index.vue'
	function navigateToComponent(component: string) {
		navigateTo(`/components/${component}`)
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
