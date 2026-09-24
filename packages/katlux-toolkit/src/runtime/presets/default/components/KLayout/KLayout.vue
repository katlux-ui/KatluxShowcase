<template lang="pug">
.KLayout(:class="{ 'has-aside': Boolean($slots.aside) }")
	header.KLayout__header(v-if="$slots.header")
		slot(name="header")
	aside.KLayout__aside(v-if="$slots.aside")
		slot(name="aside")
	main.KLayout__main
		slot(name="main")
			slot
	footer.KLayout__footer(v-if="$slots.footer")
		slot(name="footer")
</template>

<script lang="ts" setup>
// Default preset component for KLayout
</script>

<style lang="scss" scoped>
.KLayout {
	display: grid;
	height: 100vh;
	max-height: 100vh;
	overflow: hidden;
	grid-template-rows: auto minmax(0, 1fr) auto;
	grid-template-columns: 1fr;
	grid-template-areas:
		"header"
		"main"
		"footer";
	background-color: var(--layout-content-bg, #f8fafc);
	color: var(--text-color, inherit);
	box-sizing: border-box;

	&.has-aside {
		grid-template-columns: var(--layout-sidebar-width, 240px) 1fr;
		grid-template-areas:
			"header header"
			"aside  main"
			"footer footer";
	}

	&__header {
		grid-area: header;
		position: sticky;
		top: 0;
		z-index: 100;
		background-color: var(--layout-header-bg, #ffffff);
	}

	&__aside {
		grid-area: aside;
		background-color: var(--layout-sidebar-bg, #ffffff);
		overflow-y: auto;
		box-sizing: border-box;
	}

	&__main {
		grid-area: main;
		min-width: 0;
		overflow-y: auto;
		box-sizing: border-box;
	}

	&__footer {
		grid-area: footer;
	}
}
</style>
