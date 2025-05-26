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
				li
					NuxtLink(to="button") Button
				li
					NuxtLink(to="checkbox") Checkbox
				li
					NuxtLink(to="radiobox") Radiobox
				li
					NuxtLink(to="textbox") Textbox
				li
					NuxtLink(to="textarea") Textarea
				li
					NuxtLink(to="popup") Popup
				li
					NuxtLink(to="datatable") Datatable
				li
					NuxtLink(to="tabs") Tabs
				li
					NuxtLink(to="panel") Panel
				li
					NuxtLink(to="contextmenu") ContextMenu
				li
					NuxtLink(to="calendar") Calendar
				li
					NuxtLink(to="datetimepicker") DatetimePicker
				li
					NuxtLink(to="icon") Icon
				li
					NuxtLink(to="tooltip") Tooltip
				li
					NuxtLink(to="rangeslider") RangeSlider
				li
					NuxtLink(to="masktextbox") MaskTextbox
					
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
