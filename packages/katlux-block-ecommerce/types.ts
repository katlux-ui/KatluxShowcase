import type { ADataProvider } from '@katlux/providers'

// ============================================================================
// Nuxt Module Options
// ============================================================================

export type ModuleOptions = Record<string, unknown>

// ============================================================================
// Product & Action Types
// ============================================================================

export interface KProductItemData {
	id: string | number
	title: string
	image?: string
	price?: number
	currency?: string
	description?: string
	[key: string]: unknown
}

export interface KProductRowAction {
	label: string
	icon?: string
	action: (item: KProductItemData) => void
	color?: 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark' | 'default'
}

// ============================================================================
// Component Props & Emits
// ============================================================================

export interface KProductListProps {
	dataProvider: ADataProvider
	layout?: 'grid' | 'list'
	rowActions?: KProductRowAction[]
	gridColumns?: number | string
	gap?: string
	locale?: string
	emptyText?: string
	currentPage?: number
	pageSize?: number
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
	urlPageParam?: string
}

export type KProductListEmits = {
	(e: 'update:currentPage' | 'update:pageSize', value: number): void
}

export interface KProductListItemProps {
	item: KProductItemData
	rowActions?: KProductRowAction[]
	locale?: string
}
