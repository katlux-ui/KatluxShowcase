import { computed, type PropType } from 'vue'
import type { KProductItemData, KProductRowAction } from '@katlux/providers'


export interface KProductListItemProps {
	item: KProductItemData
	rowActions?: KProductRowAction[]
}

export const KProductListItemDefaultProps = {
	item: {
		type: Object as PropType<KProductItemData>,
		required: true as const,
	},
	rowActions: {
		type: Array as PropType<KProductRowAction[]>,
		default: () => [],
	},
}

export function useKProductListItemLogic(props: KProductListItemProps) {
	const hasActions = computed(() => props.rowActions && props.rowActions.length > 0)

	const formattedPrice = computed(() => {
		if (props.item.price === undefined) return ''
		return new Intl.NumberFormat('en-US', {
			style: 'currency',
			currency: props.item.currency || 'USD'
		}).format(props.item.price)
	})

	return {
		hasActions,
		formattedPrice
	}
}
