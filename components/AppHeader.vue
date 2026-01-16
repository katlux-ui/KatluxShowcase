<template lang="pug">
header.app-header
	menu
		li
			a(href="/") Home
		li
			a(href="/components") Components
		li
			a(href="/providers") Providers
		li
			a(href="/templates") Templates
</template>

<style lang="scss">
	.app-header {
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

			li a {
				color: white;
				text-decoration: none;
				&:hover {
					text-decoration: underline;
				}
			}
		}
	}
</style>
