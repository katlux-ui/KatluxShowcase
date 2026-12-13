export interface ShowcaseTreeNode {
	id: string
	label: string
	parentId: string | null
	hasChildren?: boolean
	path?: string
	depth: number
}

export interface IShowcaseMenuItem {
	title?: string
	label?: string
	path?: string
	items?: IShowcaseMenuItem[]
}

/**
 * Resolves the top-level navigation section key from the active route path.
 */
export function getSectionForPath(path: string): string | null {
	const p = path || ''
	if (p === '/' || p.startsWith('/home')) return 'home'
	if (p.startsWith('/components') || p.startsWith('/directives')) return 'components'
	if (p.startsWith('/blocks')) return 'blocks'
	if (p.startsWith('/providers')) return 'providers'
	if (p.startsWith('/presetting')) return 'presetting'
	if (p.startsWith('/mcp')) return 'mcp'
	if (p.startsWith('/developers')) return 'developers'
	return null
}

/**
 * Returns the human-readable label for a showcase navigation section key.
 */
export function getSectionLabel(section: string | null): string {
	switch (section) {
		case 'home': return 'Home'
		case 'components': return 'Components'
		case 'blocks': return 'Blocks'
		case 'providers': return 'Providers'
		case 'presetting': return 'Presetting'
		case 'mcp': return 'MCP'
		case 'developers': return 'Developers'
		default: return 'Menu'
	}
}

/**
 * Normalizes trailing slashes and compares whether `routePath` matches `currentPath`.
 */
export function isRouteMatch(routePath: string, currentPath: string): boolean {
	if (!routePath) return false
	const a = routePath.endsWith('/') ? routePath.slice(0, -1) : routePath
	const normalizedCurrent = currentPath || ''
	const b = normalizedCurrent.endsWith('/') ? normalizedCurrent.slice(0, -1) : normalizedCurrent
	return b === a
}

/**
 * Flattens hierarchical showcase menu configuration into depth-annotated tree nodes.
 */
export function transformMenuToTree(menuItems: IShowcaseMenuItem[]): ShowcaseTreeNode[] {
	const nodes: ShowcaseTreeNode[] = []
	if (!menuItems) return nodes

	function traverse(items: IShowcaseMenuItem[], parentId: string | null, depth: number) {
		items.forEach(item => {
			if (item.title) {
				const groupId = parentId ? `${parentId}-${item.title}` : item.title
				nodes.push({ id: groupId, label: item.title, parentId, hasChildren: true, depth })
				if (item.items) {
					traverse(item.items, groupId, depth + 1)
				}
			} else {
				nodes.push({ id: item.path ?? '', label: item.label ?? '', parentId, path: item.path, depth })
			}
		})
	}

	traverse(menuItems, null, 0)
	return nodes
}

/**
 * Computes which group IDs should be auto-expanded for the given active route path.
 */
export function getAutoExpandedGroupIds(nodes: ShowcaseTreeNode[], currentPath: string): string[] {
	const active = nodes.find(
		n => n.path && (isRouteMatch(n.path, currentPath) || currentPath.startsWith(n.path))
	)
	if (active?.parentId) {
		const expanded: string[] = []
		let currentParentId: string | null = active.parentId
		while (currentParentId) {
			expanded.push(currentParentId)
			const parentNode = nodes.find(n => n.id === currentParentId)
			currentParentId = parentNode ? parentNode.parentId : null
		}
		return expanded
	}
	if (nodes.length > 0) {
		const firstGroup = nodes.find(n => n.hasChildren)
		if (firstGroup) {
			return [firstGroup.id]
		}
	}
	return []
}

