/**
 * Backward-compatible barrel re-export.
 * Domain-specific atomic types are modularized in `./types/`:
 * - `./types/data`: TDataRow, IDataResult, IDataProviderOptions, etc.
 * - `./types/filter`: IDataFilter, IDataSort, EDataFilterOperator
 * - `./types/cache`: ECacheStrategy, ICacheEntry, ICacheQuotaOptions, ICookieCacheOptions
 * - `./types/request`: IRequestOptions, EQueueStorage, IQueuedOperation, etc.
 * - `./types/tree`: ITreeNode, ITreeDataProvider, TTreePageDataHandler, etc.
 */
export * from './types/index'
