/**
 * Global ambient declarations for @katlux/providers.
 * Provides zero-import typing for core interfaces and data types.
 */
import type {
	IDataFilter as _IDataFilter,
	IDataSort as _IDataSort,
	IDataResult as _IDataResult,
	IDataProviderOptions as _IDataProviderOptions,
	IDataProviderState as _IDataProviderState,
	IRowCountMeta as _IRowCountMeta,
	TRowCountAccuracy as _TRowCountAccuracy,
	TDataRow as _TDataRow,
	TPageDataHandler as _TPageDataHandler,
	TDataProviderListener as _TDataProviderListener,
	TUnsubscribe as _TUnsubscribe,
	ITreeNode as _ITreeNode,
	ITreeNodeStatic as _ITreeNodeStatic,
	ITreeDataProvider as _ITreeDataProvider,
	ITreeDataProviderOptions as _ITreeDataProviderOptions,
	TreePaginationMode as _TreePaginationMode,
	TTreeRow as _TTreeRow,
	IKDatatableAction as _IKDatatableAction,
	KProductItemData as _KProductItemData,
	KProductRowAction as _KProductRowAction,
	ICacheEntry as _ICacheEntry,
	ICacheQuotaOptions as _ICacheQuotaOptions,
	ICookieCacheOptions as _ICookieCacheOptions,
	IRequestOptions as _IRequestOptions,
	IQueuedOperation as _IQueuedOperation,
	IDeadLetterItem as _IDeadLetterItem,
	IFlushOptions as _IFlushOptions,
	IEncryptedPayload as _IEncryptedPayload,
	IEncryptionContext as _IEncryptionContext,
	IFieldEncryptionConfig as _IFieldEncryptionConfig,
	IHybridKeyExport as _IHybridKeyExport,
	IExportedKeyStore as _IExportedKeyStore,
	ISearchIndexDump as _ISearchIndexDump
} from './dist/index'

declare global {
	type IDataFilter = _IDataFilter
	type IDataSort = _IDataSort
	type IDataResult<TRow = _TDataRow> = _IDataResult<TRow>
	type IDataProviderOptions<_TRow = _TDataRow> = _IDataProviderOptions
	type IDataProviderState<TRow = _TDataRow> = _IDataProviderState<TRow>
	type IRowCountMeta = _IRowCountMeta
	type TRowCountAccuracy = _TRowCountAccuracy
	type TDataRow = _TDataRow
	type TPageDataHandler<TRow = _TDataRow> = _TPageDataHandler<TRow>
	type TDataProviderListener<T = unknown> = _TDataProviderListener<T>
	type TUnsubscribe = _TUnsubscribe
	type ITreeNode<TRow = _TDataRow> = _ITreeNode<TRow>
	type ITreeNodeStatic<TRow = _TDataRow> = _ITreeNodeStatic<TRow>
	type ITreeDataProvider<TRow = _TDataRow> = _ITreeDataProvider<TRow>
	type ITreeDataProviderOptions = _ITreeDataProviderOptions
	type TreePaginationMode = _TreePaginationMode
	type TTreeRow<TRow = _TDataRow> = _TTreeRow<TRow>
	type IKDatatableAction = _IKDatatableAction
	type KProductItemData = _KProductItemData
	type KProductRowAction = _KProductRowAction
	type ICacheEntry<T = unknown> = _ICacheEntry<T>
	type ICacheQuotaOptions = _ICacheQuotaOptions
	type ICookieCacheOptions = _ICookieCacheOptions
	type IRequestOptions = _IRequestOptions
	type IQueuedOperation = _IQueuedOperation
	type IDeadLetterItem = _IDeadLetterItem
	type IFlushOptions = _IFlushOptions
	type IEncryptedPayload = _IEncryptedPayload
	type IEncryptionContext = _IEncryptionContext
	type IFieldEncryptionConfig = _IFieldEncryptionConfig
	type IHybridKeyExport = _IHybridKeyExport
	type IExportedKeyStore = _IExportedKeyStore
	type ISearchIndexDump = _ISearchIndexDump
}

export {}
