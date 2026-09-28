<template lang="pug">
.KLayout(:class="layoutClasses")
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
import { computed, useSlots } from 'vue'

const slots = useSlots()
// Default preset component for KLayout
const props = withDefaults(defineProps<{
	scrollMode?: 'window' | 'container'
}>(), {
	scrollMode: 'container'
})

const layoutClasses = computed(() => [
	{ 'has-aside': Boolean(slots.aside) },
	`is-scroll-${props.scrollMode || 'container'}`
])
</script>

<style lang="scss" scoped>
.KLayout {
	display: grid;
	min-height: 100vh;
	min-height: 100dvh;
	grid-template-rows: auto minmax(0, 1fr) auto;
	grid-template-columns: 1fr;
	grid-template-areas:
		"header"
		"main"
		"footer";
	background-color: var(--layout-content-bg, #f8fafc);
	color: var(--text-color, inherit);
	box-sizing: border-box;

	&.is-scroll-container {
		height: 100vh;
		height: 100dvh;
		max-height: 100dvh;
		overflow: hidden;

		.KLayout__main {
			overflow-y: auto;
		}
	}

	&.is-scroll-window {
		min-height: 100vh;
		min-height: 100dvh;
		overflow: visible;

		.KLayout__main {
			overflow-y: visible;
		}
	}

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
		box-sizing: border-box;
	}

	&__footer {
		grid-area: footer;
	}

	@media (max-width: 900px) {
		&.has-aside {
			grid-template-columns: 100%;
			grid-template-rows: auto auto minmax(0, 1fr) auto;
			grid-template-areas:
				"header"
				"aside"
				"main"
				"footer";
		}

		&__aside {
			overflow-y: visible;
		}
	}
}
</style>
