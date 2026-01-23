<template lang="pug">
	.layout
		AppHeader
		aside
			UIGrid(direction="column" align="stretch")
				UIButton(size="small" type="primary" :isLink="true" :disabled="isCurrentRoute('home/getting-started')" @click="navigateToComponent('home/getting-started')") Getting Started
				UIButton(size="small" type="primary" :isLink="true" :disabled="isCurrentRoute('home/install')" @click="navigateToComponent('home/install')") Install

		main.content
			slot
		AppFooter
</template>
<script lang="ts" setup>
	const route = useRoute()
	function navigateToComponent(component: string) {
		navigateTo(`/${component}`)
	}
	function isCurrentRoute(routePath: string) {
		return route.path === `/${routePath}`
	}
</script>

<style lang="scss">
	body {
		margin: 0px;
		padding: 0px;
		background-color: var(--background-color-light);
		font-family: var(--font-family);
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
