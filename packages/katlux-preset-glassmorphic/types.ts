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
