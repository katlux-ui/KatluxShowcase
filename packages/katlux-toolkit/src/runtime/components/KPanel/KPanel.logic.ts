export interface KPanelProps {
	noGap?: boolean
	flexContent?: boolean
}

export const KPanelDefaultProps = {
	noGap: {
		type: Boolean,
		default: true,
	},
	flexContent: {
		type: Boolean,
		default: false,
	},
}

export function useUIPanelLogic(props: KPanelProps) {
	return {}
}
