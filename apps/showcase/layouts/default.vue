<template lang="pug">
KLayout.layout
	template(#header)
		AppHeader
	template(#aside v-if="currentMenu")
		AppSidebarNav(
			:menu="currentMenu"
			:section-label="currentSectionLabel"
		)
	template(#main)
		.content
			slot
	template(#footer)
		AppFooter
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { useRoute } from '#app'
import navigation from '~/assets/data/navigation.json'
import AppSidebarNav from '~/components/AppSidebarNav.vue'
import { getSectionForPath, getSectionLabel, type IShowcaseMenuItem } from '~/utils/navigationTree'

const route = useRoute()

const currentSection = computed(() => getSectionForPath(route?.path || ''))
const currentSectionLabel = computed(() => getSectionLabel(currentSection.value))
const navigationMap = navigation as Record<string, IShowcaseMenuItem[]>
const currentMenu = computed<IShowcaseMenuItem[] | null>(() => {
	return currentSection.value ? (navigationMap[currentSection.value] ?? null) : null
})
</script>

<style lang="scss">
.layout {
	min-height: 100vh;
	max-width: 100vw;
	overflow-x: hidden;

	.KLayout__aside,
	aside {
		padding: 20px;
		box-sizing: border-box;
		background-color: var(--layout-sidebar-bg);
		border-right: 1px solid var(--border-color-light);
		overflow-y: auto;
		max-height: calc(100vh - var(--layout-header-height, 60px));
		position: sticky;
		top: var(--layout-header-height, 60px);
	}

	.KLayout__main,
	main {
		flex: 1;
		min-width: 0;
		padding: 40px;
		box-sizing: border-box;
		background-color: var(--layout-content-bg);
		overflow-x: hidden;

		h1 {
			margin-top: 0;
			color: var(--font-color-heading);
			font-size: var(--font-size-xl);
		}
	}

	@media (max-width: 900px) {
		.KLayout__aside,
		aside {
			width: 100%;
			max-height: none;
			position: sticky;
			top: var(--layout-header-height, 60px);
			z-index: 30;
			border-right: none;
			border-bottom: 1px solid var(--border-color-light);
			padding: 8px 16px;
			background-color: var(--layout-sidebar-bg);
			overflow: visible;
		}

		.KLayout__main,
		main {
			padding: 20px 16px;
		}
	}
}

.fade-enter-active,
.fade-leave-active {
	transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
	opacity: 0;
}

.app-footer {
	margin-top: auto;
}
</style>
