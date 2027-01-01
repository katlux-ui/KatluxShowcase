export type ModuleOptions = Record<string, unknown>

export interface IGlassTabRegisteredItem {
	title: string
}

export interface GlassmorphicKTabsProps {
	items: IGlassTabRegisteredItem[]
	toggleItem: (index: number) => void
	isOpen: (index: number) => boolean
	onTabKeyDown?: (e: KeyboardEvent, index: number) => number | undefined
}

export interface IGlassmorphicProductItem {
	id?: string | number
	title?: string
	image?: string
	price?: number
	currency?: string
	description?: string
	__error?: boolean
	error?: unknown
	[key: string]: unknown
}

export interface IGlassmorphicProductAction {
	label: string
	icon?: string
	action: (item: IGlassmorphicProductItem) => void
	color?: 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark' | 'default'
}
