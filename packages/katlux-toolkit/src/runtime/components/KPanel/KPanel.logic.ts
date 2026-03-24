export interface KPanelProps {
	title?: string
	noGap?: boolean
	flexContent?: boolean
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
}

export function useKPanelLogic(props: KPanelProps) {
	return {}
}
