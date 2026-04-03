export interface KPanelProps {
	title?: string
	noGap?: boolean
	flexContent?: boolean
	scrollable?: boolean
	color?: 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info'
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
	color: {
		type: String,
		default: 'default',
	},
}

export function useKPanelLogic(props: KPanelProps) {
	return {}
}
