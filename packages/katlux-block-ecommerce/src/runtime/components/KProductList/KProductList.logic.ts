import type { ADataProvider } from '@katlux/providers'
import type { KProductItemData, KProductRowAction } from '../../types/product'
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
	watch([() => props.currentPage, () => props.pageSize], ([page, size]) => {
		if (size !== undefined && size !== dpPageSize.value) {
			const targetPage = page !== undefined ? page : dpCurrentPage.value
			if (typeof (props.dataProvider as any)?.setPageSize === 'function') {
				(props.dataProvider as any).setPageSize(size, false)
				if (targetPage !== dpCurrentPage.value) {
					setCurrentPage(targetPage)
				}
			} else {
				setPageSize(size)
			}
		} else if (page !== undefined && page !== dpCurrentPage.value) {
			setCurrentPage(page)
		}
	}, { immediate: true })

	// Watch internal provider state and emit events
	let lastEmittedPage: number | undefined
	const emitPageUpdate = (val: number) => {
		if (lastEmittedPage === val) return
		lastEmittedPage = val
		queueMicrotask(() => {
			if (lastEmittedPage === val) lastEmittedPage = undefined
		})
		emit?.('update:currentPage', val)
	}

	watch(dpCurrentPage, (val) => {
		emitPageUpdate(val)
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
		setPageSize,
		emitPageUpdate
	}
}
