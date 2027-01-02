export type ModuleOptions = Record<string, unknown>

export interface IOldSchoolTabRegisteredItem {
	title: string
}

export interface OldSchoolKTabsProps {
	items: IOldSchoolTabRegisteredItem[]
	toggleItem: (index: number) => void
	isOpen: (index: number) => boolean
	onTabKeyDown?: (e: KeyboardEvent, index: number) => number | undefined
}

export interface OldSchoolKModalProps {
	modalId: string
	opened: boolean
	closeOnOutsideClick: boolean
	closeModal: () => void
}
