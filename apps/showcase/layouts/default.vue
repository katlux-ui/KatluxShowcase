<template lang="pug">
KLayout.layout
	template(#header)
		AppHeader
	template(#aside v-if="currentMenu")
		.sidebar-mobile-bar(@click="isSidebarMobileOpen = !isSidebarMobileOpen")
			.sidebar-mobile-info
				span.sidebar-icon 📄
				span.sidebar-title Section Menu: {{ activeNodeLabel || 'Navigation' }}
			.sidebar-mobile-chevron
				KIcon(iconname="chevron" :width="12" :height="12" :rotate="isSidebarMobileOpen ? '90' : '0'")

		nav.tree-nav(:class="{ 'mobile-collapsed': !isSidebarMobileOpen }")
			template(v-for="node in treeNodes" :key="node.id")
				// Group header (has children, no path)
				.tree-group(
					v-if="node.hasChildren"
					v-show="isVisible(node)"
					@click="toggleGroup(node.id)"
					:style="{ paddingLeft: `${node.depth * 16 + 4}px` }"
				)
					.tree-toggle(:class="{ expanded: isExpanded(node.id) }")
						KIcon(iconname="chevron" :width="12" :height="12" :rotate="isExpanded(node.id) ? '90' : '0'")
					span.tree-group-label {{ node.label }}

				// Leaf link (child of a group)
				NuxtLink.tree-link(
					v-else-if="node.path && node.parentId"
					v-show="isVisible(node)"
					:to="node.path"
					:class="{ active: isCurrentRoute(node.path) }"
					:style="{ paddingLeft: `${(node.depth * 16) + 26}px` }"
					@click="isSidebarMobileOpen = false"
				) {{ node.label }}

				// Root-level link (no parent group)
				NuxtLink.tree-link.tree-root-link(
					v-else-if="node.path && !node.parentId"
					v-show="isVisible(node)"
					:to="node.path"
					:class="{ active: isCurrentRoute(node.path) }"
					@click="isSidebarMobileOpen = false"
				) {{ node.label }}

	template(#main)
		.content
			slot
	template(#footer)
		AppFooter
</template>

<script lang="ts" setup>
import navigation from '@/assets/data/navigation.json'

const route = useRoute()
const isSidebarMobileOpen = ref(false)

const currentSection = computed(() => {
	if (route.path === '/' || route.path.startsWith('/home')) return 'home'
	if (route.path.startsWith('/components') || route.path.startsWith('/directives')) return 'components'
	if (route.path.startsWith('/blocks')) return 'blocks'
	if (route.path.startsWith('/providers')) return 'providers'
	if (route.path.startsWith('/presetting')) return 'presetting'
	if (route.path.startsWith('/developers')) return 'developers'
	return null
})

const currentMenu = computed(() => {
	return currentSection.value ? (navigation as any)[currentSection.value] : null
})

// Plain reactive tree state — no class-based provider needed for the sidebar
const treeNodes = ref<any[]>([])
const expandedNodes = ref<Set<string>>(new Set())

const activeNodeLabel = computed(() => {
	const active = treeNodes.value.find(n => n.path && isCurrentRoute(n.path))
	return active ? active.label : null
})

function transformMenuToTree(menuItems: any[]) {
	const nodes: any[] = []
	if (!menuItems) return []
	
	function traverse(items: any[], parentId: string | null, depth: number) {
		items.forEach(item => {
			if (item.title) {
				const groupId = parentId ? `${parentId}-${item.title}` : item.title
				nodes.push({ id: groupId, label: item.title, parentId, hasChildren: true, depth })
				if (item.items) {
					traverse(item.items, groupId, depth + 1)
				}
			} else {
				nodes.push({ id: item.path, label: item.label, parentId, path: item.path, depth })
			}
		})
	}
	
	traverse(menuItems, null, 0)
	return nodes
}

function toggleGroup(id: string) {
	const next = new Set(expandedNodes.value)
	if (next.has(id)) { next.delete(id) } else { next.add(id) }
	expandedNodes.value = next
}

function isExpanded(id: string) {
	return expandedNodes.value.has(id)
}

function isVisible(node: any): boolean {
	if (!node.parentId) return true
	if (!isExpanded(node.parentId)) return false
	
	const parentNode = treeNodes.value.find(n => n.id === node.parentId)
	if (parentNode) return isVisible(parentNode)
	
	return true
}

function isCurrentRoute(routePath: string) {
	if (!routePath) return false
	const a = routePath.endsWith('/') ? routePath.slice(0, -1) : routePath
	const b = route.path.endsWith('/') ? route.path.slice(0, -1) : route.path
	return b === a
}

function autoExpandActive(nodes: any[]) {
	const active = nodes.find(n => n.path && (isCurrentRoute(n.path) || route.path.startsWith(n.path)))
	if (active?.parentId) {
		const next = new Set(expandedNodes.value)
		
		// Recursively expand all parents
		let currentParentId: string | null = active.parentId
		while (currentParentId) {
			next.add(currentParentId)
			const parentNode = nodes.find(n => n.id === currentParentId)
			currentParentId = parentNode ? parentNode.parentId : null
		}
		
		expandedNodes.value = next
	}
}

watch(currentMenu, (newMenu) => {
	expandedNodes.value = new Set()
	const nodes = transformMenuToTree(newMenu || [])
	treeNodes.value = nodes
	nextTick(() => autoExpandActive(nodes))
}, { immediate: true })

watch(() => route.path, () => {
	autoExpandActive(treeNodes.value)
	isSidebarMobileOpen.value = false
})
</script>


<style lang="scss">
.layout {
	display: flex;
	flex-direction: column;
	min-height: 100vh;
	max-width: 100vw;
	overflow-x: hidden;

	.content-wrapper {
		display: flex;
		flex: 1;
		flex-direction: row;
		position: relative;
		min-width: 0;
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

		.sidebar-mobile-bar {
			display: none;
			align-items: center;
			justify-content: space-between;
			padding: 8px 12px;
			background-color: var(--background-color-medium, #1e293b);
			border: 1px solid var(--border-color-medium, #334155);
			border-radius: 8px;
			cursor: pointer;
			user-select: none;

			.sidebar-mobile-info {
				display: flex;
				align-items: center;
				gap: 8px;
				font-size: 0.85rem;
				font-weight: 600;
				color: var(--font-color-heading);
			}

			.sidebar-mobile-chevron {
				display: inline-flex;
				align-items: center;
				transition: transform 0.2s ease;
			}
		}

		.tree-nav {
			display: flex;
			flex-direction: column;
			gap: 2px;
		}

		.tree-group {
			display: flex;
			align-items: center;
			gap: 6px;
			padding: 6px 4px;
			cursor: pointer;
			user-select: none;
			&:hover { background-color: var(--border-color-light); border-radius: 4px; }

			.tree-toggle {
				display: inline-flex;
				align-items: center;
				justify-content: center;
				width: 16px;
				height: 16px;
				flex-shrink: 0;
				transition: transform 0.2s;
			}
		}

		.tree-group-label {
			font-weight: 600;
			font-size: 0.85rem;
			color: var(--font-color-heading);
		}

		.tree-link {
			text-decoration: none;
			color: var(--font-color-secondary, inherit);
			display: flex;
			align-items: center;
			padding: 5px 8px 5px 26px;
			border-radius: 4px;
			font-size: 0.9rem;
			&:hover { color: var(--primary-500); background-color: var(--border-color-light); }
			&.active { color: var(--primary-500); font-weight: 500; background-color: var(--neutral-200); }
		}

		.tree-root-link {
			padding-left: 8px;
		}
	} // end aside

	main {
		flex: 1;
		min-width: 0; // prevent flex overflow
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
		.content-wrapper {
			flex-direction: column;
		}

		aside {
			width: 100%;
			max-height: none;
			position: relative;
			top: 0;
			border-right: none;
			border-bottom: 1px solid var(--border-color-light);
			padding: 10px 16px;

			.sidebar-mobile-bar {
				display: flex;
			}

			.tree-nav.mobile-collapsed {
				display: none;
			}

			.tree-nav {
				margin-top: 10px;
			}
		}

		main {
			padding: 20px 16px;
		}
	}
}


.app-footer {
	margin-top: auto;
}
</style>
