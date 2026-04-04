export interface KPanelProps {
	title?: string
	noGap?: boolean
	flexContent?: boolean
	scrollable?: boolean
	type?: 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info'
}

export const KPanelDefaultProps = {
	title: {
		type: String,
		default: '',
	},
	noGap: {
		type: Boolean,
		default: true,
	},
	flexContent: {
		type: Boolean,
		default: false,
	},
	scrollable: {
		type: Boolean,
		default: false,
	},
	type: {
		type: String,
		default: 'default',
	},
}

export function useKPanelLogic(props: KPanelProps) {
	return {}
}
