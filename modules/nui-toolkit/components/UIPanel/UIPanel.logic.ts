export interface UIPanelProps {
	noGap?: boolean
	flexContent?: boolean
}

export const UIPanelDefaultProps = {
	noGap: {
		type: Boolean,
		default: true,
	},
	flexContent: {
		type: Boolean,
		default: false,
	},
}

export function useUIPanelLogic(props: UIPanelProps) {
	return {}
}
