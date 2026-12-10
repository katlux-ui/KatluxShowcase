<template lang="pug">
.sidebar-mobile-wrapper
	.sidebar-mobile-bar(
		role="button"
		tabindex="0"
		:aria-expanded="isSidebarMobileOpen"
		aria-label="Section navigation menu"
		@click="toggleMobileMenu"
		@keydown.enter.prevent="toggleMobileMenu"
		@keydown.space.prevent="toggleMobileMenu"
	)
		.sidebar-mobile-info
			.sidebar-mobile-badge
				KIcon(iconname="folder" :width="13" :height="13")
				span.badge-text {{ sectionLabel }}
			span.sidebar-mobile-separator /
			span.sidebar-active-label {{ activeNodeLabel || 'Navigation' }}
		.sidebar-mobile-action
			span.action-label {{ isSidebarMobileOpen ? 'Close' : 'Select' }}
			.sidebar-mobile-chevron
				KIcon(iconname="chevron" :width="12" :height="12" :rotate="isSidebarMobileOpen ? '90' : '0'")

	transition(name="fade")
		.sidebar-mobile-backdrop(
			v-if="isSidebarMobileOpen"
			@click="isSidebarMobileOpen = false"
		)

nav.tree-nav(:class="{ 'is-mobile-open': isSidebarMobileOpen }")
	.mobile-search-box
		KIcon(iconname="search" :width="14" :height="14")
		input.mobile-search-input(
			v-model="mobileSearchQuery"
			:placeholder="`Search ${sectionLabel}...`"
			@click.stop
		)
		button.mobile-search-clear(
			v-if="mobileSearchQuery"
			type="button"
			aria-label="Clear search"
			@click.stop="mobileSearchQuery = ''"
		) ✕

	.tree-nav-content
		// Search results when searching on mobile
		template(v-if="mobileSearchQuery.trim()")
			.search-results-list
				NuxtLink.tree-link.search-result-link(
					v-for="item in searchResults"
					:key="item.path"
					:to="item.path"
					:class="{ active: isCurrentRoute(item.path) }"
					@click="isSidebarMobileOpen = false; mobileSearchQuery = ''"
				)
					span.search-result-label {{ item.label }}
					span.search-result-parent(v-if="item.parentLabel") {{ item.parentLabel }}
				.no-results(v-if="searchResults.length === 0")
					span No components match "{{ mobileSearchQuery }}"

		// Standard tree hierarchy
		template(v-else)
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
</template>

<script lang="ts" setup>
import { ref, computed, watch, nextTick } from 'vue'
import { useRoute } from '#app'
import {
	transformMenuToTree,
	isRouteMatch,
	getAutoExpandedGroupIds,
	type IShowcaseMenuItem,
	type ShowcaseTreeNode,
} from '~/utils/navigationTree'

const props = defineProps<{
	menu: IShowcaseMenuItem[]
	sectionLabel: string
}>()

const route = useRoute()

const isSidebarMobileOpen = ref(false)
const mobileSearchQuery = ref('')
const treeNodes = ref<ShowcaseTreeNode[]>([])
const expandedGroups = ref<Record<string, boolean>>({})

const activeNodeLabel = computed(() => {
	const active = treeNodes.value.find(n => n.path && isCurrentRoute(n.path))
	return active ? active.label : null
})

const leafNodes = computed(() => treeNodes.value.filter(n => n.path))

const searchResults = computed(() => {
	const q = mobileSearchQuery.value.trim().toLowerCase()
	if (!q) return []
	return leafNodes.value
		.filter(n => n.label && n.label.toLowerCase().includes(q))
		.map(n => {
			let parentLabel: string | null = null
			if (n.parentId) {
				const parent = treeNodes.value.find(p => p.id === n.parentId)
				if (parent) parentLabel = parent.label
			}
			return { ...n, parentLabel }
		})
})

function toggleMobileMenu() {
	isSidebarMobileOpen.value = !isSidebarMobileOpen.value
}

function toggleGroup(id: string) {
	expandedGroups.value[id] = !expandedGroups.value[id]
}

function isExpanded(id: string) {
	return Boolean(expandedGroups.value[id])
}

function isVisible(node: ShowcaseTreeNode): boolean {
	if (!node.parentId) return true
	if (!isExpanded(node.parentId)) return false
	const parentNode = treeNodes.value.find(n => n.id === node.parentId)
	if (parentNode) return isVisible(parentNode)
	return true
}

function isCurrentRoute(routePath: string) {
	return isRouteMatch(routePath, route?.path || '')
}

function autoExpandActive(nodes: ShowcaseTreeNode[]) {
	const groupIds = getAutoExpandedGroupIds(nodes, route?.path || '')
	for (const id of groupIds) {
		expandedGroups.value[id] = true
	}
}

watch(() => props.menu, (newMenu) => {
	expandedGroups.value = {}
	const nodes = transformMenuToTree(newMenu || [])
	treeNodes.value = nodes
	nextTick(() => autoExpandActive(nodes))
}, { immediate: true })

watch(() => route.path, () => {
	autoExpandActive(treeNodes.value)
	isSidebarMobileOpen.value = false
	mobileSearchQuery.value = ''
})
</script>

<style lang="scss">
.layout {
	.KLayout__aside,
	aside {
		.sidebar-mobile-wrapper {
			display: none;
		}

		.mobile-search-box {
			display: none;
		}

		.search-results-list {
			display: none;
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
			border-radius: 4px;
			transition: background-color 0.15s ease;

			&:hover {
				background-color: var(--border-color-light);
			}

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
			padding: 6px 8px 6px 26px;
			border-radius: 6px;
			font-size: 0.9rem;
			transition: color 0.15s ease, background-color 0.15s ease;

			&:hover {
				color: var(--link-color, #1565c0);
				background-color: var(--border-color-light);
			}

			&.active {
				color: var(--link-color, #1565c0);
				font-weight: 600;
				background-color: var(--neutral-200);
			}
		}

		.tree-root-link {
			padding-left: 8px;
		}
	}

	@media (max-width: 900px) {
		.KLayout__aside,
		aside {
			.sidebar-mobile-wrapper {
				display: block;
				position: relative;
			}

			.sidebar-mobile-bar {
				display: flex;
				align-items: center;
				justify-content: space-between;
				padding: 8px 14px;
				min-height: 42px;
				background-color: var(--input-bg, var(--background-color-medium));
				border: 1px solid var(--border-color-medium);
				border-radius: 10px;
				cursor: pointer;
				user-select: none;
				box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
				transition: border-color 0.2s ease, box-shadow 0.2s ease;

				&:hover,
				&:focus-visible {
					border-color: var(--primary-500);
					box-shadow: 0 0 0 2px var(--primary-200, rgba(59, 130, 246, 0.15));
					outline: none;
				}

				.sidebar-mobile-info {
					display: flex;
					align-items: center;
					gap: 8px;
					min-width: 0;
					flex: 1;

					.sidebar-mobile-badge {
						display: inline-flex;
						align-items: center;
						gap: 4px;
						padding: 2px 7px;
						background-color: var(--neutral-100, rgba(0, 0, 0, 0.05));
						border-radius: 5px;
						font-size: 0.72rem;
						font-weight: 600;
						color: var(--font-color-secondary);
						text-transform: uppercase;
						letter-spacing: 0.5px;
						flex-shrink: 0;
					}

					.sidebar-mobile-separator {
						color: var(--font-color-secondary);
						opacity: 0.4;
						font-size: 0.85rem;
						flex-shrink: 0;
					}

					.sidebar-active-label {
						font-size: 0.9rem;
						font-weight: 600;
						color: var(--font-color-heading);
						white-space: nowrap;
						overflow: hidden;
						text-overflow: ellipsis;
					}
				}

				.sidebar-mobile-action {
					display: flex;
					align-items: center;
					gap: 6px;
					flex-shrink: 0;
					margin-left: 8px;

					.action-label {
						font-size: 0.78rem;
						font-weight: 600;
						color: var(--primary-500);
					}

					.sidebar-mobile-chevron {
						display: inline-flex;
						align-items: center;
						color: var(--primary-500);
						transition: transform 0.2s ease;
					}
				}
			}

			.sidebar-mobile-backdrop {
				position: fixed;
				top: var(--layout-header-height, 60px);
				left: 0;
				right: 0;
				bottom: 0;
				background-color: rgba(0, 0, 0, 0.45);
				backdrop-filter: blur(2px);
				z-index: 35;
			}

			.tree-nav {
				display: none;

				&.is-mobile-open {
					display: flex;
					flex-direction: column;
					position: absolute;
					top: calc(100% + 6px);
					left: 16px;
					right: 16px;
					z-index: 40;
					background-color: var(--layout-sidebar-bg, #ffffff);
					border: 1px solid var(--border-color-medium);
					border-radius: 12px;
					box-shadow: 0 12px 28px rgba(0, 0, 0, 0.2), 0 4px 10px rgba(0, 0, 0, 0.08);
					max-height: min(450px, calc(100dvh - var(--layout-header-height, 60px) - 80px));
					overflow: hidden;
				}

				.mobile-search-box {
					display: flex;
					align-items: center;
					gap: 8px;
					padding: 8px 12px;
					background-color: var(--background-color-medium, rgba(0, 0, 0, 0.03));
					border-bottom: 1px solid var(--border-color-light);

					.mobile-search-input {
						flex: 1;
						border: none;
						outline: none;
						background: transparent;
						font-size: 0.88rem;
						color: var(--font-color-heading);

						&::placeholder {
							color: var(--font-color-secondary);
							opacity: 0.7;
						}
					}

					.mobile-search-clear {
						background: none;
						border: none;
						padding: 2px 6px;
						cursor: pointer;
						font-size: 0.8rem;
						color: var(--font-color-secondary);
					}
				}

				.tree-nav-content {
					flex: 1;
					overflow-y: auto;
					padding: 6px;
					-webkit-overflow-scrolling: touch;
				}

				.search-results-list {
					display: flex;
					flex-direction: column;
					gap: 2px;

					.search-result-link {
						display: flex;
						align-items: center;
						justify-content: space-between;
						padding: 10px 12px;
						min-height: 40px;

						.search-result-label {
							font-weight: 500;
							color: var(--font-color-heading);
						}

						.search-result-parent {
							font-size: 0.75rem;
							color: var(--font-color-secondary);
							background-color: var(--neutral-100, rgba(0, 0, 0, 0.05));
							padding: 2px 6px;
							border-radius: 4px;
						}
					}

					.no-results {
						padding: 20px;
						text-align: center;
						font-size: 0.85rem;
						color: var(--font-color-secondary);
					}
				}

				.tree-group {
					padding: 8px 6px;
					min-height: 38px;
				}

				.tree-link {
					padding: 8px 10px 8px 28px;
					min-height: 38px;
					font-size: 0.92rem;
				}

				.tree-root-link {
					padding-left: 10px;
				}
			}
		}
	}
}
</style>

