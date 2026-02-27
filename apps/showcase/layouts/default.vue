<template lang="pug">
.layout
	AppHeader
	.content-wrapper
		aside(v-if="currentMenu")
			KTree(
				:dataProvider="treeDP"
				idKey="id"
				parentKey="parentId"
				:isNodeSelected="isNodeSelected"
			)
				template(#item="{ data }")
					NuxtLink.tree-link(
						v-if="data.path" 
						:to="data.path"
					)
						span {{ data.label }}
					
					span.tree-group-label(v-else) {{ data.label }}

		main.content
			slot
	AppFooter
</template>

<script lang="ts" setup>
import navigation from '@/assets/data/navigation.json'
import { CTreeClientDataProvider } from '@katlux/providers/services/DataProvider/CTreeClientDataProvider'

const route = useRoute()

const isHome = computed(() => {
	return route.path === '/' || route.path.startsWith('/home')
})

const currentSection = computed(() => {
	if (route.path === '/' || route.path.startsWith('/home')) return 'home'
	if (route.path.startsWith('/components') || route.path.startsWith('/directives')) return 'components'
	if (route.path.startsWith('/providers')) return 'providers'
	// Use presetting instead of templating
	if (route.path.startsWith('/presetting')) return 'presetting'
	if (route.path.startsWith('/developers')) return 'developers'
	return null
})

const currentMenu = computed(() => {
	return currentSection.value ? (navigation as any)[currentSection.value] : null
})

const treeDP = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: false,
	pageSize: -1
})

function transformMenuToTree(menuItems: any[]) {
	const nodes: any[] = []
	if (!menuItems) return []
	
	menuItems.forEach(item => {
		if (item.title) {
			// It's a group
			const groupId = item.title
			nodes.push({
				id: groupId,
				label: item.title,
				parentId: null,
				isGroup: true
			})
			
			if (item.items) {
				item.items.forEach((subItem: any) => {
					nodes.push({
						id: subItem.path,
						label: subItem.label,
						parentId: groupId,
						path: subItem.path
					})
				})
			}
		} else {
			// It's a leaf item at root
			nodes.push({
				id: item.path,
				label: item.label,
				parentId: null,
				path: item.path
			})
		}
	})
	return nodes
}

watch(currentMenu, (newMenu) => {
	const nodes = transformMenuToTree(newMenu)
	treeDP.setData(nodes)
	
	// Auto expand parent of current active route
	nextTick(() => {
		expandActiveNodes(nodes)
	})
}, { immediate: true })

function expandActiveNodes(nodes: any[]) {
    if (!nodes) return
    const activeNode = nodes.find(n => n.path && (isCurrentRoute(n.path) || route.path.startsWith(n.path)))
    if (activeNode && activeNode.parentId) {
        treeDP.expand(activeNode.parentId)
    }
}

watch(() => route.path, () => {
    const allNodes = treeDP.allData.value || []
    expandActiveNodes(allNodes)
})

function isCurrentRoute(routePath: string) {
	if (!routePath) return false
	const normalizedPath = routePath.endsWith('/') ? routePath.slice(0, -1) : routePath
	const normalizedCurrent = route.path.endsWith('/') ? route.path.slice(0, -1) : route.path
	return normalizedCurrent === normalizedPath
}

function isNodeSelected(node: any) {
    if (!node.path) return false
    return isCurrentRoute(node.path)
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
		box-sizing: border-box;
		background-color: var(--layout-sidebar-bg);
		border-right: 1px solid var(--border-color-light);
		overflow-y: auto;
		max-height: calc(100vh - var(--layout-header-height)); // Subtract header height
		position: sticky;
		top: var(--layout-header-height);

		.KTree {
			.tree-node {
				padding: 0; 
				min-height: 32px;
				
				.node-label {
					display: flex;
					flex: 1; // Ensure label takes full width
				}
			}
		}

		.tree-link {
			text-decoration: none;
			color: inherit;
			flex: 1;
			display: flex;
			align-items: center;
			height: 100%;
			&:hover {
				color: var(--color-primary-600);
			}
		}

		.tree-group-label {
			font-weight: 600;
			color: var(--font-color-heading);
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
