import type { ADataProvider, KProductItemData, KProductRowAction } from '@katlux/providers'
import { computed, type PropType } from 'vue'
import { useDataProvider } from '#toolkit/composables/useDataProvider'

export interface KProductListProps {
	dataProvider: ADataProvider
	layout?: 'grid' | 'list'
	rowActions?: KProductRowAction[]
	gridColumns?: number | string
	gap?: string
	locale?: string
}

export const KProductListDefaultProps = {
	dataProvider: {
		type: Object as PropType<ADataProvider>,
		required: true,
	},
	layout: {
		type: String as PropType<'grid' | 'list'>,
		default: 'grid',
	},
	rowActions: {
		type: Array as PropType<KProductRowAction[]>,
		default: () => [],
	},
	gridColumns: {
		type: [Number, String],
		default: 4,
	},
	gap: {
		type: String,
		default: '1rem',
	}
}

export function useKProductListLogic(props: KProductListProps) {
	const isGrid = computed(() => props.layout !== 'list')
	const { pageData, loading, initialLoad, rowCount } = useDataProvider(() => props.dataProvider)
	const pageRows = computed<KProductItemData[]>(() => (pageData.value as KProductItemData[]) || [])

	const gridStyles = computed(() => {
		if (!isGrid.value) return {}

		const cols = props.gridColumns
		return {
			display: 'grid',
			gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
			gap: props.gap
		}
	})

	const listStyles = computed(() => {
		if (isGrid.value) return {}

		return {
			display: 'flex',
			flexDirection: 'column' as const,
			gap: props.gap
		}
	})

	return {
		isGrid,
		gridStyles,
		listStyles,
		pageRows,
		loading,
		initialLoad,
		rowCount
	}
}

