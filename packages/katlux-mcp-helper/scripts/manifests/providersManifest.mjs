import { writeFileSync } from 'fs'
import { join } from 'path'

const PROVIDERS_MANIFEST = {
	ADataProvider: {
		name: 'ADataProvider',
		description: 'Abstract base data provider class in @katlux/providers. Manages pagination, filtering AST, sorting, batching lifecycle, observer pattern subscriptions, and SSR context.',
		type: 'base',
		constructorOptions: [
			{ name: 'pageSize', type: 'number', description: 'Items per page (default: 10). Set <= 0 for unpaged mode. It shows how many rows will be rendered in page' },
			{ name: 'currentPage', type: 'number', description: 'Starting page number (default: 1)' },
			{ name: 'filter', type: 'IDataFilter', description: 'Initial filter AST' },
			{ name: 'sortList', type: 'IDataSort[]', description: 'Initial sort configuration' },
			{ name: 'SSR', type: 'boolean', description: 'Server-side rendering flag (default: false)' },
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Persistence engine' },
			{ name: 'cacheLifetime', type: 'number', description: 'Cache expiration in ms' },
			{ name: 'context', type: 'Record<string, unknown>', description: 'Framework-agnostic SSR context' },
			{ name: 'refreshOnMutation', type: 'boolean', description: 'Reload data after mutations (default: true)' },
			{ name: 'maxCandidateRefillPages', type: 'number', description: 'Maximum sequential server page fetches per page load or range fill during encrypted candidate verification (default: 3, hard cap: 20)' }
		],
		methods: [
			{ name: 'subscribe', signature: '(listener: TDataProviderListener) => TUnsubscribe', description: 'Subscribes to provider state changes' },
			{ name: 'setCurrentPage', signature: '(page: number) => Promise<void>', description: 'Changes current page' },
			{ name: 'setPageSize', signature: '(pageSize: number) => Promise<void>', description: 'Updates page size' },
			{ name: 'setFilter', signature: '(filter: IDataFilter) => Promise<void>', description: 'Applies filter criteria' },
			{ name: 'setSortList', signature: '(sortList: IDataSort[]) => Promise<void>', description: 'Applies sorting order' },
			{ name: 'refresh', signature: '(hardRefresh?: boolean) => Promise<void>', description: 'Refreshes provider data' },
			{ name: 'cancelPending', signature: '() => void', description: 'Cancels pending debounced filter/sort loads and clears hasPendingDebounce' },
			{ name: 'fetchAll', signature: '(options?: { disableCache?: boolean; signal?: AbortSignal }) => Promise<TRow[]>', description: 'Optional side-channel unpaginated full-dataset fetch (implemented by server providers into unpaginatedData/allData without mutating pageData, currentPage, pageSize, or rowCount)' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple mutations to trigger a single notification' }
		],
		protectedMethods: [
			{ name: 'onFilterUpdated', signature: 'protected () => void', description: 'Subclass hook invoked when filter or locale changes' },
			{ name: 'onSortUpdated', signature: 'protected () => void', description: 'Subclass hook invoked when sortList or locale changes' },
			{ name: '_querySignature', signature: 'protected () => string', description: 'Returns deterministic signature of filter, sortList, and pageSize for cache validation' },
			{ name: '_guardEncryptedSorting', signature: 'protected (sortList: IDataSort[]) => void', description: 'Warns if sorting on encrypted fields without shadow range buckets or decryptedCache' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `// Abstract base class extended by CFlatClientDataProvider, CAPIFlatServerDataProvider, etc.`
	},
	CFlatClientDataProvider: {
		name: 'CFlatClientDataProvider',
		description: 'In-memory client-side data provider for flat tabular datasets. Supports client-side sorting, filtering, pagination, field encryption on ingest, chunked loading, and sequential batch ingestion.',
		type: 'client',
		constructorOptions: [
			{ name: 'pageSize', type: 'number', description: 'Items per page (default: 10). Set <= 0 for unpaged mode.' },
			{ name: 'batchSize', type: 'number | false', description: 'Batch ingestion size (default: false). When set, yields to event loop between chunks.' },
			{ name: 'batchLoad', type: "'initially' | 'onDemand'", description: "Batch loading strategy (default: 'initially')" },
			{ name: 'maxCachedBatches', type: 'number', description: 'Maximum number of batches to retain in allData; oldest loaded batches are evicted when exceeded' },
			{ name: 'onBatchLoaded', type: '(event: IBatchLoadedEvent) => void', description: 'Telemetry callback fired when each sequential batch is ingested' },
			{ name: 'encryption', type: 'IProviderEncryptionOptions', description: 'AES-GCM / Web Crypto client-side encryption options' },
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Client persistence (Memory, LocalStorage, IndexedDB)' },
			{ name: 'cacheLifetime', type: 'number', description: 'Expiration in ms' }
		],
		methods: [
			{ name: 'setData', signature: '(data: TDataRow[]) => Promise<void>', description: 'Ingests array of data rows with automatic eager encryption for plaintext rows, lazy on-demand decryption for pre-encrypted rows, and progressive batching if batchSize is configured' },
			{ name: 'setDataChunked', signature: '(rows: TDataRow[], options?: { chunkSize?: number }) => Promise<void>', description: 'Ingests large datasets yielding to the event loop every chunk' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple state updates or mutations so notify() fires once upon completion' },
			{ name: 'setFilter', signature: '(filter: IDataFilter) => Promise<void>', description: 'Applies query filter condition' },
			{ name: 'setSortList', signature: '(sortList: IDataSort[]) => Promise<void>', description: 'Sets sort criteria' },
			{ name: 'setCurrentPage', signature: '(page: number) => Promise<void>', description: 'Changes current page' },
			{ name: 'setEncryption', signature: '(options: IProviderEncryptionOptions) => Promise<void>', description: 'Updates encryption keys or settings dynamically' }
		],
		protectedMethods: [
			{ name: '_assignAllData', signature: 'protected (data: TRow[], preserveDecryptedCache?: boolean) => void', description: 'Replaces _allData, marks filter/sort dirty, and optionally preserves decrypted cache' },
			{ name: '_setDataBatched', signature: 'protected (data: TRow[]) => Promise<void>', description: 'Internal progressive batch ingestion pipeline' },
			{ name: '_setDataEncrypted', signature: 'protected (data: TRow[]) => Promise<void>', description: 'Internal eager encryption ingestion pipeline' },
			{ name: '_evictOldestBatchesIfNeeded', signature: 'protected (activeBatch?: number) => void', description: 'Evicts oldest loaded batches when maxCachedBatches is exceeded' },
			{ name: '_getEncryptionHost', signature: 'protected () => IProviderEncryptionHost<TRow>', description: 'Adapts protected encryption/cache hooks for stateless batch helpers' },
			{ name: '_executeLoadPageDataSync', signature: 'protected () => void', description: 'Synchronous page-computation pipeline for unencrypted datasets' },
			{ name: '_executeLoadPageData', signature: 'protected () => Promise<void>', description: 'Async/encrypted page-computation pipeline' },
			{ name: '_computeFilteredOnly', signature: 'protected () => void', description: 'Evaluates active filters into filteredData' },
			{ name: '_buildSortedRowMap', signature: 'protected (sortKeyMap?: Map<object, Record<string, any>>) => TRow[]', description: 'Builds sorted _rowMap reference array' },
			{ name: '_filterEncryptedRowsStreaming', signature: 'protected (rows: TRow[], filter: IDataFilter) => Promise<TRow[]>', description: 'Streams encrypted rows in bounded chunks for decryptedCache filtering' },
			{ name: 'encryptRows', signature: 'protected (rows: TRow[]) => Promise<TRow[]>', description: 'Inherited from AEncryptedClientProvider; encrypts rows and populates searchIndex' },
			{ name: '_decryptRowsOnDemandInChunks', signature: 'protected (items, extractRow, onChunk, options?) => Promise<void>', description: 'Inherited from AEncryptedClientProvider; bounded chunked decryption for filtering/sorting' },
			{ name: '_resolveDecryptedRowsForSlice', signature: 'protected (slice: TRow[]) => Promise<TRow[]>', description: 'Inherited from AEncryptedClientProvider; resolves decrypted rows for output slice without LRU eviction loss' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CFlatClientDataProvider({
  pageSize: 20,
  batchSize: 50,
  cacheStrategy: ECacheStrategy.LocalStorage,
  cacheLifetime: 3600000
})
await provider.setData(items)`
	},
	CAPIFlatClientDataProvider: {
		name: 'CAPIFlatClientDataProvider',
		description: 'Client-side data provider that fetches records once or via sequential background batching from an API endpoint, then manages sorting, filtering, and pagination locally.',
		type: 'client',
		constructorOptions: [
			{ name: 'apiUrl', type: 'string', description: 'Remote REST endpoint URL' },
			{ name: 'pageSize', type: 'number', description: 'Visible items per page (default: 10). Set <= 0 for unpaged mode.' },
			{ name: 'batchSize', type: 'number | false', description: 'When number, renders Batch 1 immediately and streams remaining batches sequentially in the background, replacing allData with a new array reference on each chunk so shallowRef consumers (e.g. charts) re-render reactively' },
			{ name: 'batchLoad', type: "'initially' | 'onDemand'", description: "Batch loading strategy ('initially' streams immediately, 'onDemand' defers until accessed)" },
			{ name: 'onDemandFilterPolicy', type: "'ingestAll' | 'warnOnly'", description: "Filter & sort invalidation policy for on-demand batches (default: 'ingestAll')" },
			{ name: 'maxCachedBatches', type: 'number', description: 'Maximum number of batches to retain in allData; oldest loaded batches are evicted during initial streaming and on-demand loading when exceeded' },
			{ name: 'onBatchLoaded', type: '(event: IBatchLoadedEvent) => void', description: 'Callback triggered whenever a sequential background batch arrives' },
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Cache engine (Memory, LocalStorage, IndexedDB)' },
			{ name: 'cacheLifetime', type: 'number', description: 'Cache expiration in ms' }
		],
		methods: [
			{ name: 'setAPIUrl', signature: '(url: string) => Promise<void>', description: 'Sets API endpoint and initiates fetch or batch streaming' },
			{ name: 'refresh', signature: '(hardRefresh?: boolean) => Promise<void>', description: 'Refetches data or restarts batch ingestion from source' },
			{ name: 'loadBatch', signature: '(batchNumber: number) => Promise<void>', description: 'Loads a specific batch on demand into allData' },
			{ name: 'ensureRangeLoaded', signature: '(startIndex: number, endIndex: number) => Promise<void>', description: 'Ensures batches covering record range are loaded' },
			{ name: 'ingestAllBatches', signature: '() => Promise<void>', description: 'Sequentially ingests all remaining batches in background' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple state updates or mutations so notify() fires once upon completion' },
			{ name: 'setFilter', signature: '(filter: IDataFilter, immediate?: boolean) => void', description: 'Applies client-side filter AST (debounced by default, immediate optional)' },
			{ name: 'setSortList', signature: '(sortList: IDataSort[], immediate?: boolean) => void', description: 'Applies client-side sorting (debounced by default, immediate optional)' },
			{ name: 'setCurrentPage', signature: '(page: number) => void', description: 'Navigates to page, loading missing batches on demand if needed' }
		],
		protectedMethods: [
			{ name: '_getApiUrl', signature: 'protected () => string | undefined', description: 'Returns apiUrl for AAD context binding in inherited encryption helpers' },
			{ name: '_assignAllData', signature: 'protected (data: TRow[], preserveDecryptedCache?: boolean) => void', description: 'Updates allData and resets internal row ID and sparse-buffer trackers' },
			{ name: '_extractRowId', signature: 'protected (row: any) => string | number | undefined', description: 'Extracts row identifier using idKey' },
			{ name: '_resetIndexTrackers', signature: 'protected (rows?: TRow[]) => void', description: 'Rebuilds _knownIds and _loadedRowCount trackers' },
			{ name: '_evictOldestBatchesIfNeeded', signature: 'protected (activeBatch?: number) => void', description: 'Evicts oldest loaded batches when maxCachedBatches is exceeded and refreshes index trackers' },
			{ name: '_bumpRequestGeneration', signature: 'protected (nextUrl?: string) => number', description: 'Increments request/batch generations, aborts in-flight requests, and clears stream timers' },
			{ name: '_processIncomingRows', signature: 'protected (incomingRows: TRow[], isStale: () => boolean) => Promise<TRow[] | null>', description: 'Encrypts or indexes incoming API rows; returns null if stale' },
			{ name: '_placeBatchRowsAt', signature: 'protected (processed: TRow[], targetIndex: number) => void', description: 'Splices batch rows into allData at targetIndex preserving sparse holes' },
			{ name: '_scheduleStreamRefresh', signature: 'protected (reqGen: number) => void', description: 'Coalesces background batch streaming page refreshes' },
			{ name: '_clearStreamRefreshTimer', signature: 'protected () => void', description: 'Cancels pending stream refresh timer' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CAPIFlatClientDataProvider({
  pageSize: 10,
  batchSize: 50,
  onBatchLoaded: (e) => console.log(\`Loaded \${e.totalLoaded}/\${e.rowCount}\`)
})
provider.setAPIUrl('/api/users')`
	},
	CAPIFlatServerDataProvider: {
		name: 'CAPIFlatServerDataProvider',
		description: 'Remote HTTP REST API server-side data provider. Offloads filtering, sorting, and pagination to the backend endpoint.',
		type: 'server',
		constructorOptions: [
			{ name: 'url', type: 'string', description: 'API endpoint URL (e.g. /api/users)' },
			{ name: 'pageSize', type: 'number', description: 'Page size requested from server (default: 15). Set <= 0 for unpaged mode.' },
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Cache strategy (ServerSession, BrowserSession, Memory)' },
			{ name: 'cacheLifetime', type: 'number', description: 'Cache TTL in ms' },
			{ name: 'maxCandidateRefillPages', type: 'number', description: 'Bounded cap on sequential server candidate-verification refill requests per page fetch (default: 3, hard cap: 20); while unverified candidate pages remain, rowCount is an upper-bound approximation indicated by isRowCountApproximate and rowCountMeta' },
			{ name: 'queryMethod', type: "'GET' | 'POST'", description: "Opt-in HTTP method for read queries (default: 'GET'). Set to 'POST' to transmit pagination, sort, and rewritten encrypted filters in the JSON request body." },
			{ name: 'queryUrl', type: 'string', description: 'Optional dedicated endpoint URL for POST JSON-body query requests so read queries do not collide with POST create() on apiUrl' },
			{ name: 'filterTransport', type: "'query' | 'body' | 'auto'", description: "Opt-in query transport mode: 'query' (default GET), 'body' (always POST JSON body), or 'auto' (switches to POST JSON body when resolved GET URL exceeds queryLengthThreshold)" },
			{ name: 'queryLengthThreshold', type: 'number', description: "URL character-length threshold for filterTransport: 'auto' (default: 2048)" }
		],
		methods: [
			{ name: 'loadPageData', signature: '() => Promise<void>', description: 'Fetches current page from backend' },
			{ name: 'fetchAll', signature: '(options?: { disableCache?: boolean; signal?: AbortSignal }) => Promise<TRow[]>', description: 'Fetches full unpaginated dataset (pageSize: 0, sideChannel: true) into unpaginatedData/allData without mutating pageData, currentPage, pageSize, or rowCount; guards against stale/aborted responses and invalidates on filter, sort, refresh, and mutations' },
			{ name: 'setFilter', signature: '(filter: IDataFilter) => Promise<void>', description: 'Transmits serialized filter payload to server' },
			{ name: 'setSortList', signature: '(sortList: IDataSort[]) => Promise<void>', description: 'Transmits sort array to server; when encryption is enabled, rewrites range-bucketed encrypted fields to their companion bucket column and rejects unindexed encrypted sorts with ERR_ENCRYPTED_SORT_UNSUPPORTED' },
			{ name: 'refresh', signature: '() => Promise<void>', description: 'Refetches current view from server' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple state updates or mutations so notify() fires once upon completion' }
		],
		protectedMethods: [
			{ name: '_invalidateUnpaginatedData', signature: 'protected () => void', description: 'Inherited from CFlatServerDataProvider; clears cached fetchAll() results and increments fetch request ID' },
			{ name: '_invalidateRangeCache', signature: 'protected () => void', description: 'Inherited from CFlatServerDataProvider; clears side-channel virtual scroll range cache' },
			{ name: '_invalidateVerifiedStream', signature: 'protected () => void', description: 'Inherited from CFlatServerDataProvider; resets post-verified candidate stream for encrypted server filtering' },
			{ name: 'onFilterUpdated', signature: 'protected () => void', description: 'Inherited from CFlatServerDataProvider; invalidates unpaginated cache on filter change' },
			{ name: 'onSortUpdated', signature: 'protected () => void', description: 'Inherited from CFlatServerDataProvider; invalidates unpaginated cache on sort change' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CAPIFlatServerDataProvider({
  url: '/api/customers',
  pageSize: 15,
  cacheStrategy: ECacheStrategy.ServerSession,
  cacheLifetime: 300000
})`
	},
	CTreeClientDataProvider: {
		name: 'CTreeClientDataProvider',
		description: 'Client-side hierarchical tree provider supporting parent-child node relationships, recursive expansion, node selection, and sequential batching.',
		type: 'client',
		constructorOptions: [
			{ name: 'idKey', type: 'string', description: 'Key identifying node ID (default: id)' },
			{ name: 'parentIdKey', type: 'string', description: 'Key identifying parent node (default: parentId)' },
			{ name: 'expandedByDefault', type: 'boolean', description: 'Expands parent nodes automatically while preserving manually collapsed nodes across chunk updates' },
			{ name: 'batchSize', type: 'number | false', description: 'Progressive chunked ingestion size with incremental O(chunk) tree updates' },
			{ name: 'batchLoad', type: "'initially' | 'onDemand'", description: "Batch loading strategy (default: 'initially')" },
			{ name: 'onBatchLoaded', type: '(event: IBatchLoadedEvent) => void', description: 'Telemetry callback fired when each sequential batch is ingested' }
		],
		methods: [
			{ name: 'setData', signature: '(data: TDataRow[]) => Promise<void>', description: 'Loads flat array and builds tree node hierarchy, batching progressively if batchSize is set' },
			{ name: 'toggleNode', signature: '(nodeId: any) => void', description: 'Expands or collapses node' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple state updates or mutations so notify() fires once upon completion' }
		],
		protectedMethods: [
			{ name: '_assignAllData', signature: 'protected (data: TRow[], preserveDecryptedCache?: boolean) => void', description: 'Replaces allData, updates _knownIds, and invalidates cached static tree structures' },
			{ name: '_applyTreeData', signature: 'protected (rows: TRow[], preserveDecryptedCache?: boolean) => void', description: 'Invalidates static tree caches, assigns rows, and reconciles expandedNodes' },
			{ name: '_appendUniqueTreeRows', signature: 'protected (rows: TRow[]) => boolean', description: 'Appends unique rows in-place and updates cached static tree in O(chunk) time' },
			{ name: '_setDataBatchedTree', signature: 'protected (data: TRow[]) => Promise<void>', description: 'Internal progressive hierarchical batch ingestion pipeline' },
			{ name: '_setDataEncrypted', signature: 'protected (data: TRow[]) => Promise<void>', description: 'Internal eager tree encryption ingestion pipeline' },
			{ name: '_executeLoadPageDataSync', signature: 'protected () => void', description: 'Synchronous tree filtering, sorting, and pagination pipeline' },
			{ name: '_executeLoadPageData', signature: 'protected () => Promise<void>', description: 'Async/encrypted tree filtering, sorting, and pagination pipeline' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CTreeClientDataProvider({
  idKey: 'id',
  parentIdKey: 'parentId',
  batchSize: 50
})
await provider.setData(nodes)`
	},
	CAPITreeClientDataProvider: {
		name: 'CAPITreeClientDataProvider',
		description: 'Client-side hierarchical tree provider that fetches records from an API and builds tree hierarchy locally with progressive sequential batch streaming.',
		type: 'client',
		constructorOptions: [
			{ name: 'idKey', type: 'string', description: 'Key identifying node ID (default: id)' },
			{ name: 'parentIdKey', type: 'string', description: 'Key identifying parent node (default: parentId)' },
			{ name: 'expandedByDefault', type: 'boolean', description: 'Expands parent nodes automatically while preserving manually collapsed nodes across streamed and on-demand batches' },
			{ name: 'batchSize', type: 'number | false', description: 'Progressive batch ingestion size (queries ?pageNumber=1&pageSize=batchSize initially, then streams remaining incrementally with coalesced page refreshes)' },
			{ name: 'batchLoad', type: "'initially' | 'onDemand'", description: "Batch loading strategy (default: 'initially')" },
			{ name: 'onBatchLoaded', type: '(event: IBatchLoadedEvent) => void', description: 'Telemetry callback fired when each sequential batch is ingested' }
		],
		methods: [
			{ name: 'setAPIUrl', signature: '(url: string) => Promise<void>', description: 'Sets API endpoint and initiates hierarchical batch streaming' },
			{ name: 'refresh', signature: '(hardRefresh?: boolean) => Promise<void>', description: 'Restarts tree data fetching or batch streaming' },
			{ name: 'toggleNode', signature: '(nodeId: any) => void', description: 'Expands or collapses node' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple state updates or mutations so notify() fires once upon completion' }
		],
		protectedMethods: [
			{ name: '_getApiUrl', signature: 'protected () => string | undefined', description: 'Returns apiUrl for AAD context binding in inherited encryption helpers' },
			{ name: '_bumpRequestGeneration', signature: 'protected (nextUrl?: string) => number', description: 'Increments request/batch generations, aborts in-flight requests, and clears stream timers' },
			{ name: '_processIncomingTreeRows', signature: 'protected (incomingRows: TRow[], isStale: () => boolean) => Promise<TRow[] | null>', description: 'Encrypts or indexes incoming tree rows; returns null if stale' },
			{ name: '_mergeTreeRows', signature: 'protected (rows: TRow[]) => void', description: 'Deduplicates incoming tree rows by idKey and appends incrementally' },
			{ name: '_scheduleStreamRefresh', signature: 'protected (reqGen: number) => void', description: 'Coalesces background tree batch streaming page refreshes' },
			{ name: '_clearStreamRefreshTimer', signature: 'protected () => void', description: 'Cancels pending stream refresh timer' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CAPITreeClientDataProvider({
  idKey: 'id',
  parentIdKey: 'parentId',
  batchSize: 50
})
provider.setAPIUrl('/api/tree-nodes')`
	},
	CTreeServerDataProvider: {
		name: 'CTreeServerDataProvider',
		description: 'Tree-based server-side data provider delegating hierarchical data retrieval to a custom async handler function and syncing expandedNodes.',
		type: 'server',
		constructorOptions: [
			{ name: 'idKey', type: 'string', description: 'Key identifying node ID (default: id)' },
			{ name: 'parentIdKey', type: 'string', description: 'Key identifying parent node (default: parentId)' },
			{ name: 'pageSize', type: 'number', description: 'Page size requested from server (default: 10). Set <= 0 for unpaged mode.' },
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Cache strategy (ServerSession, BrowserSession, Memory)' },
			{ name: 'cacheLifetime', type: 'number', description: 'Cache TTL in ms' },
			{ name: 'maxCandidateRefillPages', type: 'number', description: 'Bounded cap on sequential server candidate-verification refill requests per page fetch (default: 3, hard cap: 20); while unverified candidate pages remain, rowCount is an upper-bound approximation indicated by isRowCountApproximate and rowCountMeta' },
			{ name: 'queryMethod', type: "'GET' | 'POST'", description: "Opt-in HTTP method for read queries (default: 'GET'). Set to 'POST' to transmit pagination, sort, and rewritten encrypted filters in the JSON request body." },
			{ name: 'queryUrl', type: 'string', description: 'Optional dedicated endpoint URL for POST JSON-body query requests so read queries do not collide with POST create() on apiUrl' },
			{ name: 'filterTransport', type: "'query' | 'body' | 'auto'", description: "Opt-in query transport mode: 'query' (default GET), 'body' (always POST JSON body), or 'auto' (switches to POST JSON body when resolved GET URL exceeds queryLengthThreshold)" },
			{ name: 'queryLengthThreshold', type: 'number', description: "URL character-length threshold for filterTransport: 'auto' (default: 2048)" }
		],
		methods: [
			{ name: 'setPageDataHandler', signature: '(handler: TTreePageDataHandler<TRow>) => void', description: 'Registers custom async handler for hierarchical page data' },
			{ name: 'fetchAll', signature: '(options?: { disableCache?: boolean; signal?: AbortSignal }) => Promise<TRow[]>', description: 'Fetches full unpaginated tree dataset (pageSize: 0, sideChannel: true), exposes rows via allData/unpaginatedData without mutating pageData, currentPage, pageSize, or rowCount, notifies subscribers, and invalidates cache on refresh, filter, sort, expansion, and encryption changes' },
			{ name: 'setContextKey', signature: '(key: string) => void', description: 'Sets SSR context key for hydration' },
			{ name: 'setCurrentPage', signature: '(currentPage: number) => void | Promise<void>', description: 'Changes current page and reloads tree data' },
			{ name: 'setEncryption', signature: '(encryption?: IProviderEncryptionOptions) => void', description: 'Configures payload/field encryption' },
			{ name: 'clearEncryption', signature: '() => void', description: 'Clears encryption configuration' }
		],
		protectedMethods: [
			{ name: '_invalidateUnpaginatedData', signature: 'protected () => void', description: 'Clears cached fetchAll() unpaginated tree results and increments fetch request ID' },
			{ name: '_invalidateRangeCache', signature: 'protected () => void', description: 'Clears side-channel virtual scroll range cache and in-flight range promises' },
			{ name: '_invalidateVerifiedStream', signature: 'protected () => void', description: 'Resets post-verified tree candidate stream for encrypted server-side filtering' },
			{ name: 'onFilterUpdated', signature: 'protected () => void', description: 'Invalidates unpaginated tree cache on filter change' },
			{ name: 'onSortUpdated', signature: 'protected () => void', description: 'Invalidates unpaginated tree cache on sort change' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CTreeServerDataProvider({
  idKey: 'id',
  parentIdKey: 'parentId',
  pageSize: 15
})
provider.setPageDataHandler(async (page, size, filter, sort, treeParams) => {
  return await fetchTreeNodes({ page, size, filter, sort, treeParams })
})`
	},
	CAPITreeServerDataProvider: {
		name: 'CAPITreeServerDataProvider',
		description: 'API-based server-side tree data provider extending CTreeServerDataProvider with RequestProvider, caching, deduplication, and automatic expandedNodes query serialization.',
		type: 'server',
		constructorOptions: [
			{ name: 'idKey', type: 'string', description: 'Key identifying node ID (default: id)' },
			{ name: 'parentIdKey', type: 'string', description: 'Key identifying parent node (default: parentId)' },
			{ name: 'pageSize', type: 'number', description: 'Page size requested from server (default: 10). Set <= 0 for unpaged mode.' },
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Cache strategy (ServerSession, BrowserSession, Memory)' },
			{ name: 'cacheLifetime', type: 'number', description: 'Cache TTL in ms' },
			{ name: 'refreshOnMutation', type: 'boolean', description: 'Reload data after mutations (default: true)' },
			{ name: 'encryption', type: 'IProviderEncryptionOptions', description: 'Optional payload/field encryption configuration' },
			{ name: 'queryMethod', type: "'GET' | 'POST'", description: "Opt-in HTTP method for tree read queries (default: 'GET'). Set to 'POST' to transmit tree and encrypted filter payloads in the JSON request body." },
			{ name: 'queryUrl', type: 'string', description: 'Optional dedicated endpoint URL for POST JSON-body tree queries so read queries do not collide with POST create() on apiUrl' },
			{ name: 'filterTransport', type: "'query' | 'body' | 'auto'", description: "Opt-in query transport mode: 'query' (default GET), 'body' (always POST JSON body), or 'auto' (switches to POST JSON body when resolved GET URL exceeds queryLengthThreshold)" },
			{ name: 'queryLengthThreshold', type: 'number', description: "URL character-length threshold for filterTransport: 'auto' (default: 2048)" }
		],
		methods: [
			{ name: 'setAPIUrl', signature: '(url: string) => void', description: 'Sets API endpoint URL and triggers initial tree load; rewrites outbound encrypted filters and guards encrypted sort clauses (rewriting range-bucketed fields and rejecting unindexed encrypted sorts with ERR_ENCRYPTED_SORT_UNSUPPORTED)' },
			{ name: 'fetchAll', signature: '(options?: { disableCache?: boolean; signal?: AbortSignal }) => Promise<TRow[]>', description: 'Fetches full unpaginated tree dataset (pageSize: 0, sideChannel: true) into allData/unpaginatedData without mutating pageData, currentPage, pageSize, or rowCount; cache is invalidated on refresh(true) and create/update/delete mutations' },
			{ name: 'refresh', signature: '(hardRefresh?: boolean) => Promise<void>', description: 'Refreshes tree data from the server and invalidates unpaginated cache' },
			{ name: 'refreshData', signature: '(options?: { disableCache?: boolean }) => Promise<void>', description: 'Refreshes tree data with optional cache bypass' },
			{ name: 'create', signature: '(item: TRow) => Promise<void>', description: 'Creates a node via POST and invalidates the unpaginated cache' },
			{ name: 'update', signature: '(item: TRow) => Promise<void>', description: 'Updates a node via PUT and invalidates the unpaginated cache' },
			{ name: 'delete', signature: '(items: TRow[]) => Promise<void>', description: 'Deletes nodes via DELETE and invalidates the unpaginated cache' },
			{ name: 'setEncryption', signature: '(encryption?: IProviderEncryptionOptions) => void', description: 'Configures payload/field encryption on provider and RequestProvider' },
			{ name: 'clearEncryption', signature: '() => void', description: 'Clears encryption configuration' }
		],
		protectedMethods: [
			{ name: '_invalidateUnpaginatedData', signature: 'protected () => void', description: 'Clears cached fetchAll() unpaginated tree results and increments fetch request ID' },
			{ name: '_invalidateRangeCache', signature: 'protected () => void', description: 'Clears side-channel virtual scroll range cache and in-flight range promises' },
			{ name: '_invalidateVerifiedStream', signature: 'protected () => void', description: 'Resets post-verified tree candidate stream for encrypted server-side filtering' },
			{ name: 'onFilterUpdated', signature: 'protected () => void', description: 'Invalidates unpaginated tree cache on filter change' },
			{ name: 'onSortUpdated', signature: 'protected () => void', description: 'Invalidates unpaginated tree cache on sort change' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CAPITreeServerDataProvider({
  cacheStrategy: ECacheStrategy.Memory,
  cacheLifetime: 30000
})
provider.setAPIUrl('/api/v1/taxonomy')`
	},
	RequestProvider: {
		name: 'RequestProvider',
		description: 'Composable HTTP client with in-flight request deduplication, multi-tier caching, payload encryption, SSR isolation, and offline mutation queue.',
		type: 'client',
		constructorOptions: [
			{ name: 'provider', type: 'ACacheProvider | ECacheStrategy', description: 'Optional default cache backend or strategy' },
			{ name: 'lifetime', type: 'number', description: 'Default cache TTL in milliseconds' },
			{ name: 'deduplicate', type: 'boolean', description: 'Toggle in-flight GET request deduplication (default: true)' }
		],
		methods: [
			{ name: 'registerRequest', signature: '<T>(url: string, options?: IRequestOptions) => Promise<T>', description: 'Executes a deduplicated request (GET or POST with isQuery: true), enqueues offline mutations, or notifies tagged providers' },
			{ name: 'request', signature: '<T>(url: string, options?: IRequestOptions) => Promise<T>', description: 'Executes an HTTP request with caching (GET or isQuery: true), SSR cookie forwarding, and payload encryption' },
			{ name: 'setEncryption', signature: '(encryption?: IProviderEncryptionOptions) => void', description: 'Configures payload/field encryption and registers client-only WeakRef cipher lookup' },
			{ name: 'clearEncryption', signature: '() => void', description: 'Disposes cached ciphers, removes encryption config, and unregisters from client cipher lookup' },
			{ name: 'dispose', signature: '() => void', description: 'Clears encryption, unregisters from RequestProviderRegistry, and releases cached request state and callbacks' },
			{ name: 'setContextResolver', signature: '(resolver?: (options?: IRequestOptions) => any) => void', description: 'Static per-request SSR context resolver with isolated fallback to AsyncLocalStorage (never captured at setup time)' },
			{ name: 'resolveCipherProvider', signature: '(kid?: string) => IEncryptionProvider | undefined', description: 'Static client-only strict cipher lookup by exact kid (returns undefined in SSR, on missing kid, or on ambiguous multi-provider lookup)' },
			{ name: 'refresh', signature: '(hardRefresh?: boolean) => Promise<any>', description: 'Re-runs the last recorded GET or isQuery request with optional cache bypass' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const request = new RequestProvider(ECacheStrategy.Memory, 60000)
const data = await request.registerRequest('/api/stats', { method: 'GET' })`
	},
	EncryptionProviderFactory: {
		name: 'EncryptionProviderFactory',
		description: 'Canonical static factory for creating Katlux encryption providers with strict compile-time EEncryptionAlgorithm type safety and concrete provider return-type inference.',
		type: 'hybrid',
		constructorOptions: [],
		methods: [
			{ name: 'create', signature: '(options?: IProviderEncryptionOptions) => CWebCryptoEncryptionProvider | CWebCryptoAESCBCProvider | CNodeCryptoEncryptionProvider | CRSAEncryptionProvider | CECDHEncryptionProvider', description: 'Creates and infers the concrete encryption provider for the given EEncryptionAlgorithm' },
			{ name: 'aesGcm', signature: '(options?: IAesGcmProviderCreateOptions) => CWebCryptoEncryptionProvider', description: 'Creates a CWebCryptoEncryptionProvider' },
			{ name: 'aesCbc', signature: '(options?: IAesCbcProviderCreateOptions) => CWebCryptoAESCBCProvider', description: 'Creates a CWebCryptoAESCBCProvider' },
			{ name: 'node', signature: '(options?: INodeCryptoProviderCreateOptions) => CNodeCryptoEncryptionProvider', description: 'Creates a CNodeCryptoEncryptionProvider' },
			{ name: 'rsa', signature: '(options?: IRSAProviderCreateOptions) => CRSAEncryptionProvider', description: 'Creates a CRSAEncryptionProvider' },
			{ name: 'ecdh', signature: '(options?: IECDHProviderCreateOptions) => CECDHEncryptionProvider', description: 'Creates a CECDHEncryptionProvider' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const cipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  key: process.env.DATA_KEY!,
  kid: 'v1'
})`
	},
	EncryptionProvider: {
		name: 'EncryptionProvider',
		description: 'Zero-dependency native cryptographic provider suite. Canonical static factory EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.* }) for AES-GCM, AES-CBC, RSA-OAEP+AES-GCM, ECDH+AES-GCM, and Node sync ciphers.',
		type: 'client',
		constructorOptions: [
			{ name: 'algorithm', type: 'TProviderEncryptionAlgorithm (EEncryptionAlgorithm)', description: 'Strict type-safe algorithm enum/literal (default: EEncryptionAlgorithm.AES_GCM)' },
			{ name: 'key', type: 'TKeyProvider', description: 'Passphrase string, Uint8Array/ArrayBuffer, CryptoKey, or key callback function' },
			{ name: 'kid', type: 'string', description: 'Key version identifier (e.g. tenant-key-2026)' },
			{ name: 'fields', type: 'string[]', description: 'Field-level encryption target field list (unlisted in blindIndexFields/trigramFields stay pure randomized AEAD ciphertext with zero search tokens)' },
			{ name: 'hmacKey', type: 'TKeyProvider', description: 'Dedicated HMAC key used strictly for fields explicitly opted into blindIndexFields and/or trigramFields (never auto-indexes all fields)' },
			{ name: 'blindIndexFields', type: 'string[] | Record<string, IBlindIndexFieldConfig | IBlindIndexKeyring>', description: 'Explicit opt-in list or keyring map for deterministic HMAC-SHA256 blind-index (*_bidx) equality tokens' },
			{ name: 'trigramFields', type: 'string[] | Record<string, ITrigramFieldConfig | IBlindIndexKeyring>', description: 'Explicit opt-in list or keyring map for HMAC-SHA256 trigram (*_trigrams) substring search tokens' },
			{ name: 'searchIndex', type: 'boolean', description: 'Controls HMAC search indexing behavior (set false to disable; indexed fields must still be explicitly declared via blindIndexFields/trigramFields)' },
			{ name: 'kdf', type: "'pbkdf2' | 'hkdf' | 'none'", description: "KDF strategy (default: 'pbkdf2')" },
			{ name: 'kdfIterations', type: 'number', description: 'PBKDF2 iterations (default: 600,000 for cipher providers and blind-index HMAC derivation, enforced [1,000, maxAllowedIterations (1,000,000)] without clamping; respected even when kdf is omitted). No hardcoded edge limit: use 600,000 by default for browsers/standard servers, or recommend kdf: hkdf / kdfIterations: 100_000 on constrained edge runtimes (e.g. Cloudflare Workers 100,000 cap) unless the developer specifies requirements for their own server/serverless environment.' },
			{ name: 'decryptedCache', type: 'boolean', description: 'Enables bounded in-memory decrypted row cache for local filtering/sorting without blind index; populated lazily on demand for pre-encrypted ingestion and SSR hydration' },
			{ name: 'preEncrypted', type: 'boolean', description: 'Marks incoming rows as pre-encrypted ciphertext envelopes; indexes searchIndex when enabled and avoids eager full-batch decryptedCache population during ingestion or SSR hydration' }
		],
		methods: [
			{ name: 'encrypt', signature: '(data: any, options?: IEncryptionContext) => Promise<IEncryptedPayload>', description: 'Encrypts payload or fields into authenticated envelope' },
			{ name: 'decrypt', signature: '(payload: any, options?: IEncryptionContext) => Promise<any>', description: 'Decrypts envelope back into original object' },
			{ name: 'clearKeys', signature: '() => void', description: 'Wipes cached keys and zeroes memory buffers upon session termination' }
		],
		protectedMethods: [
			{ name: '_assertSupportedEnvelopeAlgorithm', signature: 'protected abstract (alg?: string) => void', description: 'AEncryptionProvider subclass contract: validates envelope alg before decryption' },
			{ name: '_resolveEncryptKeyMaterial', signature: 'protected abstract (options?: IEncryptionContext, session?: IEncryptRecordSession) => Promise<any>', description: 'AEncryptionProvider subclass contract: resolves key material for sealing' },
			{ name: '_sealPayload', signature: 'protected abstract (plaintextBytes: Uint8Array, keyMaterial: any, aadBytes: Uint8Array | undefined, options?: IEncryptionContext) => Promise<IEncryptedPayload>', description: 'AEncryptionProvider subclass contract: low-level authenticated encryption' },
			{ name: '_resolveDecryptKeyMaterial', signature: 'protected abstract (payload: IEncryptedPayload, options?: IEncryptionContext, session?: IDecryptBatchSession) => Promise<any>', description: 'AEncryptionProvider subclass contract: resolves key material for unsealing' },
			{ name: '_unsealPayload', signature: 'protected abstract (payload: IEncryptedPayload, keyMaterial: any, aadBytes: Uint8Array | undefined, options?: IEncryptionContext) => Promise<ArrayBuffer | Uint8Array>', description: 'AEncryptionProvider subclass contract: low-level authenticated decryption' },
			{ name: '_allowsCbcKeyPair', signature: 'protected () => boolean', description: 'Returns true if subclass accepts separate encryption + MAC key pairs' },
			{ name: '_assertKdfAllowed', signature: 'protected (kdf: string, isEncrypt: boolean, options?: IEncryptionContext) => void', description: 'Enforces KDF strategy allow-list and rejects kdf: none on encryption' },
			{ name: 'resolveRawKey', signature: 'protected (keyProvider?: TCbcKeyProvider | IKeyPair) => Promise<TRawKey>', description: 'Evaluates key callbacks/keyring and validates non-empty key material' },
			{ name: '_resolveEffectiveAad', signature: 'protected (options?: IEncryptionContext, isDecrypt?: boolean) => string | Uint8Array | ArrayBuffer | undefined', description: 'Resolves effective Additional Authenticated Data (AAD)' },
			{ name: '_bindFieldAad', signature: 'protected (data: any, field: string, options?: IEncryptionContext) => IEncryptionContext', description: 'Binds per-field contextual AAD for record encryption' },
			{ name: '_validateEnvelopeMetadata', signature: 'protected (payload: any, options?: IEncryptionContext) => Error | undefined', description: 'Validates envelope algorithm, kid allow-list, KDF iterations, and AAD policies' },
			{ name: '_beginEncryptRecordSession', signature: 'protected (options?: IEncryptionContext) => Promise<IEncryptRecordSession | undefined>', description: 'Optional session hook to share derived/wrapped keys across record fields' },
			{ name: '_beginDecryptBatchSession', signature: 'protected (options?: IEncryptionContext) => IDecryptBatchSession | undefined', description: 'Optional session hook to share unwrapped keys across batch rows' },
			{ name: '_handleDecryptError', signature: 'protected (err, record, field, value, index, options?) => any', description: 'Centralized decryption error handler for strict vs. fallback modes' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const cipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  key: process.env.DATA_KEY!,
  kid: 'v1'
})
const envelope = await cipher.encrypt({ ssn: '000-11-2222' })`
	},
	CWebCryptoEncryptionProvider: {
		name: 'CWebCryptoEncryptionProvider',
		description: 'Native Web Crypto API AES-GCM-256 authenticated encryption engine. Prefer EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.AES_GCM, ... }) or CWebCryptoEncryptionProvider.create(options), or call new CWebCryptoEncryptionProvider(key, options).',
		type: 'client',
		constructorOptions: [
			{ name: 'key (arg 1)', type: 'TKeyProvider', description: 'Positional 1st argument: string passphrase, Uint8Array/ArrayBuffer, CryptoKey, or callback (never an options object)' },
			{ name: 'options.kid (arg 2)', type: 'string', description: 'Key version identifier (inside 2nd argument options object)' },
			{ name: 'options.kdf (arg 2)', type: "'pbkdf2' | 'hkdf' | 'none'", description: 'Key derivation mode (inside 2nd argument options object)' },
			{ name: 'options.kdfIterations (arg 2)', type: 'number', description: 'PBKDF2 iterations (default: 600,000, enforced [1,000, maxAllowedIterations (1,000,000)] without clamping; respected even when kdf is omitted). No hardcoded edge limit: recommend 600,000 for browsers/standard servers, or kdfIterations: 100_000 / kdf: hkdf on capped edge runtimes (e.g. Cloudflare Workers 100,000 cap) unless the developer specifies their own server/serverless environment requirements.' }
		],
		methods: [
			{ name: 'encrypt', signature: '(data: any) => Promise<IEncryptedPayload>', description: 'AES-GCM 256-bit encryption' },
			{ name: 'decrypt', signature: '(payload: any) => Promise<any>', description: 'AES-GCM decryption enforcing 12-byte IV and 16-byte tag with memory zeroing' },
			{ name: 'clearKeys', signature: '() => void', description: 'Clears cached keys and zeroes buffers' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const cipher = EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.AES_GCM, key: process.env.DATA_KEY!, kid: 'v1' })
// Static constructor equivalent: CWebCryptoEncryptionProvider.create({ key: process.env.DATA_KEY!, kid: 'v1' })
const envelope = await cipher.encrypt({ sensitive: 'data' })`
	},
	CECDHEncryptionProvider: {
		name: 'CECDHEncryptionProvider',
		description: 'Forward-secure Elliptic Curve Diffie-Hellman (P-256/384/521) + HKDF + AES-GCM hybrid cipher. Ideal for tenant Account Symmetric Key wrapping.',
		type: 'client',
		constructorOptions: [
			{ name: 'curve', type: "'P-256' | 'P-384' | 'P-521'", description: 'Curve identifier' },
			{ name: 'recipientPublicKey', type: 'CryptoKey', description: 'Recipient public key for encryption' },
			{ name: 'privateKey', type: 'CryptoKey', description: 'Recipient private key for decryption' }
		],
		methods: [
			{ name: 'encrypt', signature: '(data: any) => Promise<IEncryptedPayload>', description: 'Encrypts payload with ephemeral ECDH keypair' },
			{ name: 'decrypt', signature: '(payload: any) => Promise<any>', description: 'Decrypts payload using private key and envelope epk' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const cipher = EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.ECDH_P256_AES_GCM_256, recipientPublicKey })
// Shorthand: EncryptionProviderFactory.ecdh({ recipientPublicKey })
const envelope = await cipher.encrypt({ sharedTenantKey })`
	},
	CNodeCryptoEncryptionProvider: {
		name: 'CNodeCryptoEncryptionProvider',
		description: 'Server-side synchronous AES-GCM via node:crypto (encryptSync/decryptSync). Prefer EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.NODE_CRYPTO, key, kid }) or CNodeCryptoEncryptionProvider.create(options).',
		type: 'server',
		constructorOptions: [
			{ name: 'key (arg 1)', type: 'TKeyProvider', description: 'Positional 1st argument: string passphrase, 32-byte Buffer/Uint8Array, or sync callback (never an options object)' },
			{ name: 'options.kid (arg 2)', type: 'string', description: 'Key version identifier (inside 2nd argument options object)' },
			{ name: 'options.kdfIterations (arg 2)', type: 'number', description: 'PBKDF2 iterations (default: 600,000, enforced [1,000, maxAllowedIterations (1,000,000)] without clamping; respected even when kdf is omitted)' }
		],
		methods: [
			{ name: 'encryptSync', signature: '(data: any) => IEncryptedPayload', description: 'Synchronous AES-GCM encryption' },
			{ name: 'decryptSync', signature: '(payload: any) => any', description: 'Synchronous AES-GCM decryption enforcing 12-byte IV and 16-byte tag' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const nodeCipher = EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.NODE_CRYPTO, key: process.env.KEY! })
// Static constructor equivalent: CNodeCryptoEncryptionProvider.create({ key: process.env.KEY!, kid: 'v1' })
const envelope = nodeCipher.encryptSync(payload)`
	},
	CKeyManager: {
		name: 'CKeyManager',
		description: 'Key management, non-extractable CryptoKey generation (extractable: false), tenant key wrapping, and PEM SPKI/PKCS#8 import/export.',
		type: 'client',
		constructorOptions: [],
		methods: [
			{ name: 'generateAccountDataKey', signature: '() => Promise<CryptoKey>', description: 'Generates 256-bit AES-GCM tenant key' },
			{ name: 'wrapAccountKeyForUser', signature: '(key: CryptoKey, pub: CryptoKey) => Promise<IEncryptedPayload>', description: 'Wraps tenant key with user public key' },
			{ name: 'unwrapAccountKeyForUser', signature: '(env: IEncryptedPayload, priv: CryptoKey) => Promise<CryptoKey>', description: 'Unwraps tenant key into non-extractable CryptoKey' },
			{ name: 'deriveKey', signature: '(passphrase: string | Uint8Array | ArrayBuffer, options: IKDFOptions) => Promise<IDerivedKeyResult>', description: 'Derives an AES-GCM CryptoKey via PBKDF2 or HKDF; returns { key, salt, iterations } for PBKDF2 and { key, salt } for HKDF so callers can persist salt and iterations together' },
			{ name: 'deriveAuthAndEncryptionKeys', signature: '(password: string | Uint8Array | ArrayBuffer, salt?: Uint8Array | ArrayBuffer | string, options?: IDeriveAuthAndEncryptionOptions) => Promise<IDomainDerivedKeys>', description: 'Derives domain-separated authKey and encryptionKey via PBKDF2 + HKDF-Expand, returning { authKey, encryptionKey, salt, iterations }' },
			{ name: 'computeBlindIndex', signature: '(value: unknown, hmacKey: CryptoKey, options?: IBlindIndexOptions) => Promise<string>', description: "Computes length-prefixed ('lp1') domain-separated HMAC-SHA256 blind index token (rejects legacy unframed protocols with ERR_BIDX_UNSUPPORTED_FRAMING)" },
			{ name: 'computeWriteBlindIndex', signature: '(value: unknown, keyring: IBlindIndexKeyring, options?: IBlindIndexOptions) => Promise<string>', description: 'Computes write-time blind index token using the active keyring entry' },
			{ name: 'computeMultiBlindIndex', signature: '(value: unknown, keyring: IBlindIndexKeyring, options?: IBlindIndexOptions) => Promise<string[]>', description: 'Computes candidate query tokens across active and search-only keyring entries' },
			{ name: 'computeBlindIndexSchemeId', signature: '(options?: IBlindIndexSchemeOptions) => string', description: "Computes canonical scheme identifier covering 'lp1' framing, domain scope, and normalization options" }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const tenantKey = await CKeyManager.generateAccountDataKey()
const wrapped = await CKeyManager.wrapAccountKeyForUser(tenantKey, userPublicKey)`
	},
	CKeyPinningStore: {
		name: 'CKeyPinningStore',
		description: 'Umbrella factory and namespace for Katlux Trust-On-First-Use (TOFU) key pinning storage adapters (Memory, LocalStorage, IndexedDB).',
		type: 'hybrid',
		constructorOptions: [],
		methods: [],
		cachingSupported: false,
		encryptionSupported: true,
		recipe: `const memoryStore = new CKeyPinningStore.Memory()
const localStore = new CKeyPinningStore.LocalStorage('my-namespace')
const idbStore = new CKeyPinningStore.IndexedDB('my_pins')`
	},
	CMemoryKeyPinningStore: {
		name: 'CMemoryKeyPinningStore',
		description: 'In-memory Map key pinning storage adapter implementing IKeyPinningStore. Ideal for server runtimes, worker pools, and automated testing.',
		type: 'hybrid',
		constructorOptions: [],
		methods: [
			{ name: 'get', signature: '(entityId: string) => Promise<IKeyPin | null>', description: 'Retrieves pinned public key and fingerprint' },
			{ name: 'compareAndSet', signature: '(entityId: string, expectedFingerprint: string | null, next: IKeyPin) => Promise<boolean>', description: 'Atomic compare-and-set key pinning' },
			{ name: 'delete', signature: '(entityId: string) => Promise<void>', description: 'Deletes key pin for entity' },
			{ name: 'clear', signature: '() => Promise<void>', description: 'Clears all pinned keys in memory' }
		],
		cachingSupported: false,
		encryptionSupported: true,
		recipe: `const store = new CMemoryKeyPinningStore()
await store.compareAndSet('tenant-01', null, { entityId: 'tenant-01', fingerprint, pinnedAt: Date.now(), attestationSequence: 0 })`
	},
	CLocalStorageKeyPinningStore: {
		name: 'CLocalStorageKeyPinningStore',
		description: 'Browser LocalStorage key pinning storage adapter implementing IKeyPinningStore. Namespaces keys under katlux:pin:<namespace>:<entityId>.',
		type: 'client',
		constructorOptions: [
			{ name: 'namespace', type: 'string', description: "Storage namespace prefix (default: 'default')" }
		],
		methods: [
			{ name: 'get', signature: '(entityId: string) => Promise<IKeyPin | null>', description: 'Retrieves pinned public key and fingerprint' },
			{ name: 'compareAndSet', signature: '(entityId: string, expectedFingerprint: string | null, next: IKeyPin) => Promise<boolean>', description: 'Atomic compare-and-set key pinning' },
			{ name: 'delete', signature: '(entityId: string) => Promise<void>', description: 'Deletes key pin for entity' },
			{ name: 'clear', signature: '() => Promise<void>', description: 'Clears all pinned keys in namespace' }
		],
		cachingSupported: false,
		encryptionSupported: true,
		recipe: `const store = new CLocalStorageKeyPinningStore('auth-service')
await store.compareAndSet('tenant-01', null, keyPinRecord)`
	},
	CIndexedDBKeyPinningStore: {
		name: 'CIndexedDBKeyPinningStore',
		description: 'High-capacity, transactionally safe browser IndexedDB key pinning storage adapter implementing IKeyPinningStore. Backed by KatluxIndexedDB.',
		type: 'client',
		constructorOptions: [
			{ name: 'dbName', type: 'string', description: "IndexedDB database name (default: 'katlux_pins')" },
			{ name: 'storeName', type: 'string', description: "Object store name (default: 'key_pins')" }
		],
		methods: [
			{ name: 'get', signature: '(entityId: string) => Promise<IKeyPin | null>', description: 'Retrieves pinned public key and fingerprint' },
			{ name: 'compareAndSet', signature: '(entityId: string, expectedFingerprint: string | null, next: IKeyPin) => Promise<boolean>', description: 'Atomic compare-and-set key pinning' },
			{ name: 'delete', signature: '(entityId: string) => Promise<void>', description: 'Deletes key pin for entity' },
			{ name: 'clear', signature: '() => Promise<void>', description: 'Clears all pinned keys in store' }
		],
		cachingSupported: false,
		encryptionSupported: true,
		recipe: `const store = new CIndexedDBKeyPinningStore('app_pins')
await store.compareAndSet('peer-server', null, keyPinRecord)`
	}
}

/** Write `providers.manifest.json` from the provider API catalog. */
export function buildProvidersManifest(dataDir) {
	writeFileSync(
		join(dataDir, 'providers.manifest.json'),
		JSON.stringify(PROVIDERS_MANIFEST, null, 2),
		'utf-8'
	)
	console.log(`  ✔ providers.manifest.json: ${Object.keys(PROVIDERS_MANIFEST).length} provider classes cataloged`)
}

