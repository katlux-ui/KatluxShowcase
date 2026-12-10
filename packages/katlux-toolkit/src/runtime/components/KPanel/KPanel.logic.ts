import type { KPanelProps } from '@katlux/toolkit/types'

export type { KPanelProps } from '@katlux/toolkit/types'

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

export function useKPanelLogic(_props: KPanelProps) {
	return {}
}
