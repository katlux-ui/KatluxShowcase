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
							NuxtLink(to="/components/form-elements/button") Button
						li
							NuxtLink(to="/components/form-elements/checkbox") Checkbox
						li
							NuxtLink(to="/components/form-elements/radiobox") Radiobox
						li
							NuxtLink(to="/components/form-elements/textbox") Textbox
						li
							NuxtLink(to="/components/form-elements/textarea") Textarea
						li
							NuxtLink(to="/components/form-elements/rangeslider") RangeSlider
						li
							NuxtLink(to="/components/form-elements/dropdown") Dropdown
						li
							NuxtLink(to="/components/form-elements/masktextbox") MaskTextbox
						li
							NuxtLink(to="/components/form-elements/datetimepicker") DatetimePicker
						li
							NuxtLink(to="/components/form-elements/calendar") Calendar
				li Presentation
					ul 
						li
							NuxtLink(to="/components/presentation/popup") Popup
						li
							NuxtLink(to="/components/presentation/datatable") Datatable
						li
							NuxtLink(to="/components/presentation/tabs") Tabs
						li
							NuxtLink(to="/components/presentation/panel") Panel
						li
							NuxtLink(to="/components/presentation/accordion") Accordion
						li
							NuxtLink(to="/components/presentation/alert") Alert
				li Others
					ul
						li
							NuxtLink(to="/components/others/contextmenu") ContextMenu
						li
							NuxtLink(to="/components/others/icon") Icon
						li
							NuxtLink(to="/components/others/tooltip") Tooltip
				li Directives
					ul
						li
							NuxtLink(to="/directives/validation/") Validation

					
		main.content
			slot
		footer
			p UIShowcase
</template>
<script lang="ts" setup></script>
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
		}
		footer {
			min-width: 100%;
		}
	}
</style>
