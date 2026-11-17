import type { TDataRow, IDataResult, IDataProviderOptions } from './data'
import type { IDataFilter, IDataSort } from './filter'

export interface ITreeNode<TRow = TDataRow> {
	data: TRow
	id: string | number
	parentId: string | number | null
	depth: number
	hasChildren: boolean
	isExpanded: boolean
}

// Internal node without expansion state (static structure)
export interface ITreeNodeStatic<TRow = TDataRow> {
	data: TRow
	id: string | number
	parentId: string | number | null
	depth: number
	hasChildren: boolean
	childIds?: (string | number)[]
}

/**
 * A row enriched with tree metadata by a tree data provider
 */
export type TTreeRow<TRow = TDataRow> = TRow & {
	id?: string | number
	__treeNode?: ITreeNode<TRow>
	depth?: number
	hasChildren?: boolean
	isExpanded?: boolean
	parentId?: string | number | null
}

export type TreePaginationMode = 'all' | 'root'

/**
 * Interface describing a DataProvider with hierarchical tree capabilities
 */
export interface ITreeDataProvider<TRow = TDataRow> {
	toggleNode(id: string | number): void
	expandedNodes: Set<string | number> | { value: Set<string | number> }
	parentKey?: string
	expandedByDefault?: boolean
	paginateBy?: TreePaginationMode
	collapseAll?(): void
	expandAll?(): void
	isExpanded?(id: string | number): boolean
	allVisibleNodes?: ITreeNode<TRow>[]
	allVisibleRows?: (TRow & ITreeNode<TRow>)[]
}

export interface ITreeDataProviderOptions extends IDataProviderOptions {
	parentKey?: string
	idKey?: string
	expandedByDefault?: boolean
	paginateBy?: TreePaginationMode
}

/**
 * Tree-specific page data handler that includes tree parameters
 * Server handles tree building, visibility, and pagination
 */
export type TTreePageDataHandler<TRow = TDataRow> = (
	currentPage: number,
	pageSize: number,
	filter: IDataFilter | null,
	sortList: IDataSort[],
	treeParams: {
		expandedNodes: (string | number)[] | Set<string | number>,
		parentKey: string,
		idKey: string,
		paginateBy: TreePaginationMode,
		expandedByDefault: boolean
	},
	options?: { disableCache?: boolean; signal?: AbortSignal; sideChannel?: boolean }
) => IDataResult<TRow> | Promise<IDataResult<TRow>>
