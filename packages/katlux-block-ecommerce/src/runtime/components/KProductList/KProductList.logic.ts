import type { ADataProvider, KProductItemData, KProductRowAction } from '@katlux/providers'
import { computed, watch, type PropType } from 'vue'
import { useDataProvider } from '#toolkit/composables/useDataProvider'

export interface KProductListProps {
	dataProvider: ADataProvider
	layout?: 'grid' | 'list'
	rowActions?: KProductRowAction[]
	gridColumns?: number | string
	gap?: string
	locale?: string
	emptyText?: string
	currentPage?: number
	pageSize?: number
	virtualScroll?: boolean
	itemHeight?: number
	viewportHeight?: number
	buffer?: number
}

export type KProductListEmits = {
	(e: 'update:currentPage', page: number): void
	(e: 'update:pageSize', size: number): void
	(e: 'page-change', page: number): void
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
	},
	locale: {
		type: String,
		default: undefined,
	},
	emptyText: {
		type: String,
		default: undefined,
	},
	currentPage: {
		type: Number,
		default: undefined,
	},
	pageSize: {
		type: Number,
		default: undefined,
	},
	virtualScroll: {
		type: Boolean,
		default: false,
	},
	itemHeight: {
		type: Number,
		default: undefined,
	},
	viewportHeight: {
		type: Number,
		default: 600,
	},
	buffer: {
		type: Number,
		default: 2,
	}
}

export function useKProductListLogic(props: KProductListProps, emit?: KProductListEmits) {
	const isGrid = computed(() => props.layout !== 'list')
	const {
		pageData,
		loading,
		initialLoad,
		rowCount,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		setCurrentPage,
		setPageSize
	} = useDataProvider(() => props.dataProvider)

	// Watch external props and sync to provider
	watch(() => props.currentPage, (val) => {
		if (val !== undefined && val !== dpCurrentPage.value) {
			setCurrentPage(val)
		}
	}, { immediate: true })

	watch(() => props.pageSize, (val) => {
		if (val !== undefined && val !== dpPageSize.value) {
			setPageSize(val)
		}
	}, { immediate: true })

	// Watch internal provider state and emit events
	watch(dpCurrentPage, (val) => {
		emit?.('update:currentPage', val)
		emit?.('page-change', val)
	})

	watch(dpPageSize, (val) => {
		emit?.('update:pageSize', val)
	})

	const pageRows = computed<KProductItemData[]>(() => (pageData.value as KProductItemData[]) || [])

	return {
		isGrid,
		pageRows,
		loading,
		initialLoad,
		rowCount,
		currentPage: dpCurrentPage,
		pageSize: dpPageSize,
		setCurrentPage,
		setPageSize
	}
}
