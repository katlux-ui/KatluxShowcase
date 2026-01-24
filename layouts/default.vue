<template lang="pug">
.layout
	AppHeader
	.content-wrapper
		aside(v-if="currentMenu")
			// Sections with accordions (Components, Providers, Templates)
			template(v-if="currentMenu && !isSimpleMenu")
				UIAccordion
					UIAccordionItem(
						v-for="section in currentMenu" 
						:key="section.title" 
						:title="section.title" 
						:isOpen="isSectionOpen(section)"
					)
						UIGrid(direction="column" align="stretch")
							UIButton(
								v-for="item in section.items" 
								:key="item.path"
								size="small" 
								type="primary" 
								:isLink="true" 
								:disabled="isCurrentRoute(item.path)" 
								@click="navigateToPath(item.path)"
							) {{ item.label }}
			
			// Simple list for Home and Developers section
			template(v-else-if="isSimpleMenu")
				UIGrid(direction="column" align="stretch")
					UIButton(
						v-for="item in currentMenu" 
						:key="item.path" 
						size="small" 
						type="primary" 
						:isLink="true" 
						:disabled="isCurrentRoute(item.path)" 
						@click="navigateToPath(item.path)"
					) {{ item.label }}

		main.content
			slot
	AppFooter
</template>

<script lang="ts" setup>
import navigation from '@/assets/data/navigation.json'

const route = useRoute()

const isHome = computed(() => {
	return route.path === '/' || route.path.startsWith('/home')
})

const isSimpleMenu = computed(() => {
	return isHome.value || currentSection.value === 'developers'
})

const currentSection = computed(() => {
	if (route.path === '/' || route.path.startsWith('/home')) return 'home'
	if (route.path.startsWith('/components') || route.path.startsWith('/directives')) return 'components'
	if (route.path.startsWith('/providers')) return 'providers'
	if (route.path.startsWith('/templating')) return 'templating'
	if (route.path.startsWith('/developers')) return 'developers'
	return null
})

const currentMenu = computed(() => {
	return currentSection.value ? (navigation as any)[currentSection.value] : null
})

function navigateToPath(path: string) {
	navigateTo(path)
}

function isCurrentRoute(routePath: string) {
	// Remove trailing slash for comparison if needed
	const normalizedPath = routePath.endsWith('/') ? routePath.slice(0, -1) : routePath
	const normalizedCurrent = route.path.endsWith('/') ? route.path.slice(0, -1) : route.path
	return normalizedCurrent === normalizedPath
}

function isSectionOpen(section: any) {
	return section.items?.some((item: any) => isCurrentRoute(item.path) || route.path.startsWith(item.path))
}
</script>

<style lang="scss">
body {
	margin: 0;
	padding: 0;
	background-color: var(--layout-content-bg);
	font-family: var(--font-family);
	color: var(--font-color-primary);
}

.layout {
	display: flex;
	flex-direction: column;
	min-height: 100vh;

	.content-wrapper {
		display: flex;
		flex: 1;
		flex-direction: row;
		position: relative;
	}
	
	aside {
		width: var(--layout-sidebar-width);
		flex-shrink: 0;
		padding: 20px;
		background-color: var(--layout-sidebar-bg);
		border-right: 1px solid var(--border-color-light);
		overflow-y: auto;
		max-height: calc(100vh - var(--layout-header-height)); // Subtract header height
		position: sticky;
		top: var(--layout-header-height);

		.UIGrid {
			gap: 8px;
		}

		.UIAccordion {
			margin-bottom: 20px;
		}
	}

	main {
		flex: 1;
		padding: 40px;
		margin: 0 auto;
		box-sizing: border-box;
		background-color: var(--layout-content-bg);
		
		h1 {
			margin-top: 0;
			color: var(--font-color-heading);
			font-size: var(--font-size-xl);
		}
	}
}


.app-footer {
	margin-top: auto;
}
</style>
