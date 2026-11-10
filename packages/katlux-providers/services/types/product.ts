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
