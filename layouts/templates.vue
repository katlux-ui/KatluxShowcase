<template lang="pug">
	.layout
		AppHeader
		aside
			//- Empty aside for now
		main.content
			slot
		AppFooter
</template>

<style lang="scss">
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
