<template lang="pug">
	.layout
		AppHeader
		aside
			//- Empty aside for default layout
		main.content
			slot
		AppFooter
</template>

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
		
		aside {
			max-width: 200px;
			padding: 20px;
		}
		main {
			padding: 20px;
			max-width: calc(100% - 200px);
			box-sizing: border-box;
		}
	}
</style>
