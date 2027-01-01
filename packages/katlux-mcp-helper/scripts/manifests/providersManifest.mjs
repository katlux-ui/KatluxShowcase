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
			{ name: 'maxCandidateRefillPages', type: 'number', description: 'Bounded cap on server candidate-verification refill requests per page fetch (default: 3, hard cap: 20); while unverified candidate pages remain, rowCount is an upper-bound approximation indicated by isRowCountApproximate and rowCountMeta. Under negated trigram/range-bucket filters rewritten to match-all, expected rows scanned per page ≈ pageSize / p (short pages when capped; deep-page jumps unavailable/approximate). Negated blind-index equality (!=, ne, nin with Array/Set on *_bidx) remains exact server-side NotIn.' },
			{ name: 'candidateRefillConcurrency', type: 'number', description: 'Maximum concurrent candidate-verification refill requests issued per wave once serverRowCount is known (default: 2, hard cap: 10; set to 1 for sequential refills). Reduces wall-clock latency (fewer sequential round trips), NOT the number of rows scanned, decrypted, or transferred.' }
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
			{ name: 'maxCandidateRefillPages', type: 'number', description: 'Bounded cap on server candidate-verification refill requests per page fetch (default: 3, hard cap: 20); while unverified candidate pages remain, rowCount is an upper-bound approximation indicated by isRowCountApproximate and rowCountMeta. Negated trigram/range-bucket filters rewrite to match-all (zero query-term leakage; ≈ pageSize / p rows scanned/page, short pages when capped; deep-page jumps unavailable/approximate). Pair with positive AND clauses, prefer keyset pagination on large backends, avoid very common negated terms, keep decryptOnSSR: false, and use minSearchLength >= 3. Negated blind-index equality (!=, ne, nin with Array/Set on *_bidx) stays exact server-side NotIn.' },
			{ name: 'candidateRefillConcurrency', type: 'number', description: 'Maximum concurrent candidate-verification refill requests issued per wave once serverRowCount is known (default: 2, hard cap: 10; set to 1 for sequential refills). Reduces wall-clock latency (fewer sequential round trips), NOT the number of rows scanned, decrypted, or transferred.' },
			{ name: 'queryMethod', type: "'GET' | 'POST'", description: "Explicit HTTP method override for read queries. When omitted, encrypted-field filters and sorts default to 'POST' JSON body while non-encrypted queries keep 'GET'. Set 'POST' for all queries or 'GET' to opt out for legacy GET-only servers." },
			{ name: 'queryUrl', type: 'string', description: 'Optional dedicated endpoint URL for POST JSON-body query requests so read queries do not collide with POST create() on apiUrl' },
			{ name: 'filterTransport', type: "'query' | 'body' | 'auto'", description: "Query transport mode. Default (omitted): POST JSON body when an active filter or sort list references encrypted fields, GET otherwise. 'query' forces GET (opt-out for legacy GET-only servers), 'body' always uses POST JSON body, 'auto' uses POST for encrypted queries or when resolved GET URL exceeds queryLengthThreshold." },
			{ name: 'queryLengthThreshold', type: 'number', description: "URL character-length threshold for non-encrypted queries under filterTransport: 'auto' (default: 2048)" }
		],
		methods: [
			{ name: 'loadPageData', signature: '() => Promise<void>', description: 'Fetches current page from backend' },
			{ name: 'fetchAll', signature: '(options?: { disableCache?: boolean; signal?: AbortSignal }) => Promise<TRow[]>', description: 'Fetches full unpaginated dataset (pageSize: 0, sideChannel: true) into unpaginatedData/allData without mutating pageData, currentPage, pageSize, or rowCount; guards against stale/aborted responses and invalidates on filter, sort, refresh, and mutations. For negated trigram/range-bucket queries, runs client-side verification on a single pageSize: 0 response — enforce backend row limits for multi-million-row tables.' },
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
			{ name: 'maxCandidateRefillPages', type: 'number', description: 'Bounded cap on server candidate-verification refill requests per page fetch (default: 3, hard cap: 20); while unverified candidate pages remain, rowCount is an upper-bound approximation indicated by isRowCountApproximate and rowCountMeta. Negated trigram/range-bucket filters rewrite to match-all (zero query-term leakage; ≈ pageSize / p rows scanned/page, short pages when capped; deep-page jumps unavailable/approximate). Pair with positive AND clauses, prefer keyset pagination on large backends, avoid very common negated terms, keep decryptOnSSR: false, and use minSearchLength >= 3. Negated blind-index equality (!=, ne, nin with Array/Set on *_bidx) stays exact server-side NotIn.' },
			{ name: 'candidateRefillConcurrency', type: 'number', description: 'Maximum concurrent candidate-verification refill requests issued per wave once serverRowCount is known (default: 2, hard cap: 10; set to 1 for sequential refills). Reduces wall-clock latency (fewer sequential round trips), NOT the number of rows scanned, decrypted, or transferred.' },
			{ name: 'queryMethod', type: "'GET' | 'POST'", description: "Explicit HTTP method override for read queries. When omitted, encrypted-field filters and sorts default to 'POST' JSON body while non-encrypted queries keep 'GET'. Set 'POST' for all queries or 'GET' to opt out for legacy GET-only servers." },
			{ name: 'queryUrl', type: 'string', description: 'Optional dedicated endpoint URL for POST JSON-body query requests so read queries do not collide with POST create() on apiUrl' },
			{ name: 'filterTransport', type: "'query' | 'body' | 'auto'", description: "Query transport mode. Default (omitted): POST JSON body when an active filter or sort list references encrypted fields, GET otherwise. 'query' forces GET (opt-out for legacy GET-only servers), 'body' always uses POST JSON body, 'auto' uses POST for encrypted queries or when resolved GET URL exceeds queryLengthThreshold." },
			{ name: 'queryLengthThreshold', type: 'number', description: "URL character-length threshold for non-encrypted queries under filterTransport: 'auto' (default: 2048)" }
		],
		methods: [
			{ name: 'setPageDataHandler', signature: '(handler: TTreePageDataHandler<TRow>) => void', description: 'Registers custom async handler for hierarchical page data' },
			{ name: 'fetchAll', signature: '(options?: { disableCache?: boolean; signal?: AbortSignal }) => Promise<TRow[]>', description: 'Fetches full unpaginated tree dataset (pageSize: 0, sideChannel: true), exposes rows via allData/unpaginatedData without mutating pageData, currentPage, pageSize, or rowCount, notifies subscribers, and invalidates cache on refresh, filter, sort, expansion, and encryption changes. Encrypted candidate verification scans are capped at MAX_FETCH_ALL_CANDIDATE_PAGES = 100 server pages.' },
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
			{ name: 'maxCandidateRefillPages', type: 'number', description: 'Bounded cap on server candidate-verification refill requests per page fetch (default: 3, hard cap: 20); while unverified candidate pages remain, rowCount is an upper-bound approximation indicated by isRowCountApproximate and rowCountMeta. Negated trigram/range-bucket filters rewrite to match-all (zero query-term leakage; ≈ pageSize / p rows scanned/page, short pages when capped; deep-page jumps unavailable/approximate). Pair with positive AND clauses, prefer keyset pagination on large backends, avoid very common negated terms, keep decryptOnSSR: false, and use minSearchLength >= 3. Negated blind-index equality (!=, ne, nin with Array/Set on *_bidx) stays exact server-side NotIn.' },
			{ name: 'candidateRefillConcurrency', type: 'number', description: 'Maximum concurrent candidate-verification refill requests issued per wave once serverRowCount is known (default: 2, hard cap: 10; set to 1 for sequential refills). Reduces wall-clock latency (fewer sequential round trips), NOT the number of rows scanned, decrypted, or transferred.' },
			{ name: 'encryption', type: 'IProviderEncryptionOptions', description: 'Optional payload/field encryption configuration' },
			{ name: 'queryMethod', type: "'GET' | 'POST'", description: "Explicit HTTP method override for tree read queries. When omitted, encrypted-field filters and sorts default to 'POST' JSON body while non-encrypted queries keep 'GET'. Set 'POST' for all queries or 'GET' to opt out for legacy GET-only servers." },
			{ name: 'queryUrl', type: 'string', description: 'Optional dedicated endpoint URL for POST JSON-body tree queries so read queries do not collide with POST create() on apiUrl' },
			{ name: 'filterTransport', type: "'query' | 'body' | 'auto'", description: "Query transport mode. Default (omitted): POST JSON body when an active filter or sort list references encrypted fields, GET otherwise. 'query' forces GET (opt-out for legacy GET-only servers), 'body' always uses POST JSON body, 'auto' uses POST for encrypted queries or when resolved GET URL exceeds queryLengthThreshold." },
			{ name: 'queryLengthThreshold', type: 'number', description: "URL character-length threshold for non-encrypted queries under filterTransport: 'auto' (default: 2048)" }
		],
		methods: [
			{ name: 'setAPIUrl', signature: '(url: string) => void', description: 'Sets API endpoint URL and triggers initial tree load; rewrites outbound encrypted filters and guards encrypted sort clauses (rewriting range-bucketed fields and rejecting unindexed encrypted sorts with ERR_ENCRYPTED_SORT_UNSUPPORTED)' },
			{ name: 'fetchAll', signature: '(options?: { disableCache?: boolean; signal?: AbortSignal }) => Promise<TRow[]>', description: 'Fetches full unpaginated tree dataset (pageSize: 0, sideChannel: true) into allData/unpaginatedData without mutating pageData, currentPage, pageSize, or rowCount; cache is invalidated on refresh(true) and create/update/delete mutations. Encrypted candidate verification scans are capped at MAX_FETCH_ALL_CANDIDATE_PAGES = 100 server pages.' },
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
			{ name: 'create', signature: '(options?: IProviderEncryptionOptions) => CWebCryptoEncryptionProvider | CWebCryptoAESCBCProvider | CNodeCryptoEncryptionProvider | CRSAEncryptionProvider | CECDHEncryptionProvider', description: 'Creates and infers the concrete encryption provider for the given canonical EEncryptionAlgorithm / TProviderEncryptionAlgorithm identifier using strict runtime allow-list matching (fails closed with Unsupported algorithm on unrecognized or non-canonical strings)' },
			{ name: 'aesGcm', signature: '(options?: IAesGcmProviderCreateOptions) => CWebCryptoEncryptionProvider', description: 'Creates a CWebCryptoEncryptionProvider' },
			{ name: 'aesCbc', signature: '(options?: IAesCbcProviderCreateOptions) => CWebCryptoAESCBCProvider', description: 'Creates a CWebCryptoAESCBCProvider' },
			{ name: 'node', signature: '(options?: INodeCryptoProviderCreateOptions) => CNodeCryptoEncryptionProvider', description: 'Creates a CNodeCryptoEncryptionProvider' },
			{ name: 'rsa', signature: '(options?: IRSAProviderCreateOptions) => CRSAEncryptionProvider', description: 'Creates a CRSAEncryptionProvider' },
			{ name: 'ecdh', signature: '(options?: IECDHProviderCreateOptions) => CECDHEncryptionProvider', description: 'Creates a CECDHEncryptionProvider' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

// Recommended for row, field, and datatable encryption:
// Supply a raw 32-byte binary DEK (Buffer / Uint8Array) or unwrapped non-extractable CryptoKey ADEK.
const cipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  key: Buffer.from(process.env.DATA_KEY_BASE64!, 'base64'),
  kid: 'v1'
})`
	},
	EncryptionProvider: {
		name: 'EncryptionProvider',
		description: 'Zero-dependency native cryptographic provider suite. Canonical static factory EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.* }) for AES-GCM, AES-CBC, RSA-OAEP+AES-GCM, ECDH+AES-GCM, and Node sync ciphers.',
		type: 'client',
		constructorOptions: [
			{ name: 'algorithm', type: 'TProviderEncryptionAlgorithm (EEncryptionAlgorithm)', description: 'Strict type-safe algorithm enum/literal (default: EEncryptionAlgorithm.AES_GCM)' },
			{ name: 'key', type: 'TKeyProvider', description: 'Raw 32-byte binary DEK (Uint8Array/Buffer), unwrapped non-extractable CryptoKey ADEK, async key callback, or passphrase string. Always use raw 32-byte DEKs or unwrapped CryptoKey ADEKs for row/field/datatable encryption; reserve passphrase + PBKDF2 for KEK derivation via CKeyManager.deriveAuthAndEncryptionKeys.' },
			{ name: 'kid', type: 'string', description: 'Key version identifier (e.g. tenant-key-2026). Rotate symmetric AES-GCM DEKs via keyrings and reencryptDataset well before 2^32 (~4.29B) random-IV encryptions per key (NIST SP 800-38D).' },
			{ name: 'fields', type: 'string[]', description: 'Field-level encryption target field list (unlisted in blindIndexFields/trigramFields stay pure randomized AEAD ciphertext with zero search tokens)' },
			{ name: 'hmacKey', type: 'TKeyProvider', description: 'Dedicated HMAC key used strictly for fields explicitly opted into blindIndexFields and/or trigramFields (never auto-indexes all fields). Must always be a cryptographically random 256-bit secret (32-byte Uint8Array/Buffer, random high-entropy secret, or pre-imported HMAC CryptoKey) — never a human passphrase, because deterministic string hmacKey derivation uses a static domain salt (katlux-blind-index-salt-v1) vulnerable to offline dictionary attacks if a database dump leaks. Client-side zero-knowledge search (rewriteEncryptedFilters) grants every authorized tenant session an HMAC query oracle (even with extractable: false under active XSS); model insider enumeration and web-origin JS integrity accordingly.' },
			{ name: 'blindIndexFields', type: 'string[] | Record<string, IBlindIndexFieldConfig | IBlindIndexKeyring>', description: 'Explicit opt-in list or keyring map for deterministic HMAC-SHA256 blind-index (*_bidx) equality tokens. Under GDPR Art. 4(5)/Art. 32 and EDPB guidance, *_bidx tokens are pseudonymised personal data (not anonymised). Restrict strictly to genuinely high-entropy unique identifiers (email, random UUID, cryptographic tokens). Never apply to low-cardinality fields or structured/bounded identifiers (national IDs, document numbers, SSNs, tax IDs, phone numbers) due to offline enumeration risk.' },
			{ name: 'trigramFields', type: 'string[] | Record<string, ITrigramFieldConfig | IBlindIndexKeyring>', description: 'Explicit opt-in list or keyring map for HMAC-SHA256 trigram (*_trigrams) substring search tokens. Per-row _trigrams leak approximate length and character co-occurrence graphs vulnerable to auxiliary-dataset statistical reconstruction even without hmacKey — NEVER enable trigramFields (or rangeBuckets) on GDPR Article 9 special-category data (medical, biometric, political, religious, criminal records); use pure unindexed AES-256-GCM instead.' },
			{ name: 'searchIndex', type: 'boolean', description: 'Controls HMAC search indexing behavior (set false to disable; indexed fields must still be explicitly declared via blindIndexFields/trigramFields)' },
			{ name: 'kdf', type: "'pbkdf2' | 'hkdf' | 'none'", description: "KDF strategy for string keys (raw 32-byte binary DEKs and CryptoKeys bypass KDF automatically). Reserve 'pbkdf2' for user-passphrase KEK derivation (CKeyManager.deriveAuthAndEncryptionKeys), not direct row/datatable encryption." },
			{ name: 'kdfIterations', type: 'number', description: 'PBKDF2 iterations (default: 600,000 for cipher providers and blind-index HMAC derivation, enforced [1,000, maxAllowedIterations (1,000,000)] without clamping; respected even when kdf is omitted). No hardcoded edge limit: use raw 32-byte DEKs / CryptoKeys for record encryption, 600,000 for browser/server user-passphrase KEKs, or recommend kdf: hkdf / kdfIterations: 100_000 on constrained edge runtimes (e.g. Cloudflare Workers 100,000 cap).' },
			{ name: 'maxSaltDerivations', type: 'number', description: 'Batch PBKDF2 salt-derivation DoS cap (DEFAULT_MAX_SALT_DERIVATIONS = 5 in strict: true mode, 20 in non-strict mode; throws ERR_KDF_SALT_LIMIT_EXCEEDED). Direct passphrase PBKDF2 row encryption generates a new random 16-byte salt per provider instance (browser sessions, serverless cold starts, or perRowSalt: true migrations), causing 25-50 row datatable pages across multiple sessions to hit ERR_KDF_SALT_LIMIT_EXCEEDED and multi-second CPU latency — use raw 32-byte DEKs or unwrapped CryptoKey ADEKs for rows instead.' },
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
			{ name: '_allowsAsymmetricKeyPair', signature: 'protected () => boolean', description: 'Returns true if subclass accepts asymmetric key pair containers ({ publicKey, privateKey }) in keyrings' },
			{ name: '_assertKdfAllowed', signature: 'protected (kdf: string, isEncrypt: boolean, options?: IEncryptionContext) => void', description: 'Enforces KDF strategy allow-list and rejects kdf: none on encryption' },
			{ name: 'resolveRawKey', signature: 'protected (keyProvider?: TCbcKeyProvider | IKeyPair) => Promise<TRawKey>', description: 'Evaluates key callbacks/keyring/defaultKey via nullish-only fallback (undefined/null) and rejects falsy invalid values (0, false, NaN, empty string) with ERR_INVALID_KEY_TYPE or an empty-key error' },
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

// Use a raw 32-byte binary DEK (Uint8Array/Buffer) or unwrapped CryptoKey ADEK for row/record encryption
const cipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_GCM,
  key: Buffer.from(process.env.DATA_KEY_BASE64!, 'base64'),
  kid: 'v1'
})
const envelope = await cipher.encrypt({ ssn: '000-11-2222' })`
	},
	CWebCryptoEncryptionProvider: {
		name: 'CWebCryptoEncryptionProvider',
		description: 'Native Web Crypto API AES-GCM-256 authenticated encryption engine for browsers, Node.js, and V8 edge isolates (Cloudflare Workers workerd — keep decryptOnSSR: false with zero Worker DEKs for true zero-knowledge E2EE, or invoke lazily inside request handlers without global-scope crypto.getRandomValues()). Prefer EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.AES_GCM, ... }) or CWebCryptoEncryptionProvider.create(options), or call new CWebCryptoEncryptionProvider(key, options). Use raw 32-byte binary DEKs or unwrapped CryptoKey ADEKs for row/datatable encryption and rotate keys well before 2^32 (~4.29B) encryptions per key (NIST SP 800-38D).',
		type: 'client',
		constructorOptions: [
			{ name: 'key (arg 1)', type: 'TKeyProvider', description: 'Positional 1st argument: raw 32-byte Uint8Array/Buffer DEK, unwrapped CryptoKey ADEK, async callback, or passphrase string (never an options object)' },
			{ name: 'options.kid (arg 2)', type: 'string', description: 'Key version identifier (inside 2nd argument options object)' },
			{ name: 'options.kdf (arg 2)', type: "'pbkdf2' | 'hkdf' | 'none'", description: 'Key derivation mode for string keys (inside 2nd argument options object; raw 32-byte DEKs and CryptoKeys bypass KDF). Reserve pbkdf2 for user-passphrase KEK derivation.' },
			{ name: 'options.kdfIterations (arg 2)', type: 'number', description: 'PBKDF2 iterations (default: 600,000, enforced [1,000, maxAllowedIterations (1,000,000)] without clamping; respected even when kdf is omitted). No hardcoded edge limit: use raw 32-byte DEKs / CryptoKeys for record encryption, 600,000 for browser/server user-passphrase KEKs, or kdfIterations: 100_000 / kdf: hkdf on capped edge runtimes (e.g. Cloudflare Workers 100,000 cap).' },
			{ name: 'options.maxSaltDerivations (arg 2)', type: 'number', description: 'Batch PBKDF2 salt-derivation DoS cap (DEFAULT_MAX_SALT_DERIVATIONS = 5 in strict: true, 20 in non-strict; throws ERR_KDF_SALT_LIMIT_EXCEEDED when multi-session/serverless passphrase salts exceed the budget).' }
		],
		methods: [
			{ name: 'encrypt', signature: '(data: any) => Promise<IEncryptedPayload>', description: 'AES-GCM 256-bit encryption over JSON.stringify(data) UTF-8 bytes with 12-byte IV and 16-byte GCM tag (rotate symmetric DEKs via keyrings and reencryptDataset well before 2^32 / ~4.29B invocations per key). For field-level encryption, generate immutable client-side IDs (UUIDv4/v7) before INSERT to avoid DB auto-increment primary-key AAD mismatch.' },
			{ name: 'decrypt', signature: '(payload: any) => Promise<any>', description: 'AES-GCM decryption enforcing 12-byte IV and 16-byte tag with memory zeroing' },
			{ name: 'clearKeys', signature: '() => void', description: 'Clears cached keys and zeroes buffers' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

const dek = Buffer.from(process.env.DATA_KEY_BASE64!, 'base64')
const cipher = EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.AES_GCM, key: dek, kid: 'v1' })
// Static constructor equivalent: CWebCryptoEncryptionProvider.create({ key: dek, kid: 'v1' })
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
		description: 'Node.js server-side synchronous AES-GCM via node:crypto (encryptSync/decryptSync). Prefer EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.NODE_CRYPTO, key, kid }) or CNodeCryptoEncryptionProvider.create(options). On V8 edge isolate runtimes without node:crypto (e.g. Cloudflare Workers), use CWebCryptoEncryptionProvider lazily inside request handlers instead.',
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

const dek = Buffer.from(process.env.DATA_KEY_BASE64!, 'base64')
const nodeCipher = EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.NODE_CRYPTO, key: dek, kid: 'v1' })
// Static constructor equivalent: CNodeCryptoEncryptionProvider.create({ key: dek, kid: 'v1' })
const envelope = nodeCipher.encryptSync(payload)`
	},
	CKeyManager: {
		name: 'CKeyManager',
		description: 'Key management, non-extractable CryptoKey generation (extractable: false), tenant key wrapping, and PEM SPKI/PKCS#8 import/export.',
		type: 'client',
		constructorOptions: [],
		methods: [
			{ name: 'generateAccountDataKey', signature: '(length?: 128 | 192 | 256, extractable?: boolean) => Promise<CryptoKey>', description: 'Generates AES-GCM tenant key (default: 256-bit, extractable: false; pass extractable: true for wrapAccountKeyForUser)' },
			{ name: 'wrapAccountKeyForUser', signature: '(adek: CryptoKey, userPublicKey: CryptoKey) => Promise<string>', description: 'Wraps extractable tenant key with user RSA-OAEP public key, returning Base64 string' },
			{ name: 'unwrapAccountKeyForUser', signature: '(wrappedKeyBase64: string, userPrivateKey: CryptoKey, unwrappedKeyAlgorithm?: AlgorithmIdentifier | RsaHashedImportParams | AesKeyGenParams, extractable?: boolean) => Promise<CryptoKey>', description: 'Unwraps tenant key into non-extractable CryptoKey by default' },
			{ name: 'resolveSalt', signature: '(salt?: Uint8Array | ArrayBuffer | string) => Uint8Array', description: "Resolves binary or string salt into Uint8Array. Only auto-decodes Base64 strings prefixed with 'base64:' or ending in '='; pass Uint8Array or 'base64:<encoded>' for unpadded 12-byte or 24-byte Base64 salts from external systems so they are not treated as UTF-8 text." },
			{ name: 'deriveKey', signature: '(passphrase: string | Uint8Array | ArrayBuffer, options: IKDFOptions) => Promise<IDerivedKeyResult>', description: 'Derives an AES-GCM CryptoKey via PBKDF2 or HKDF; returns { key, salt, iterations } for PBKDF2 and { key, salt } for HKDF so callers can persist salt and iterations together' },
			{ name: 'deriveAuthAndEncryptionKeys', signature: '(password: string | Uint8Array | ArrayBuffer, salt?: Uint8Array | ArrayBuffer | string, options?: IDeriveAuthAndEncryptionOptions) => Promise<IDomainDerivedKeys>', description: 'Derives domain-separated authKey and encryptionKey via PBKDF2 + HKDF-Expand, returning { authKey, encryptionKey, salt, iterations }' },
			{ name: 'computeBlindIndex', signature: '(value: unknown, hmacKey: CryptoKey, options?: IBlindIndexOptions) => Promise<string>', description: "Computes UTF-8 byte-length-prefixed ('lp1') domain-separated HMAC-SHA256 blind index token ('${bytes(kid)}:${kid}|${bytes(field)}:${field}|${bytes(type)}:${type}|${bytes(val)}:${val}'); use raw 32-byte binary HMAC keys for cross-language services (rejects legacy unframed protocols with ERR_BIDX_UNSUPPORTED_FRAMING)" },
			{ name: 'computeWriteBlindIndex', signature: '(value: unknown, keyring: IBlindIndexKeyring, options?: IBlindIndexOptions) => Promise<string>', description: 'Computes write-time blind index token using the active keyring entry' },
			{ name: 'computeMultiBlindIndex', signature: '(value: unknown, keyring: IBlindIndexKeyring, options?: IBlindIndexOptions) => Promise<string[]>', description: 'Computes candidate query tokens across active and search-only keyring entries' },
			{ name: 'computeBlindIndexSchemeId', signature: '(options?: IBlindIndexSchemeOptions) => string', description: "Computes canonical scheme identifier covering 'lp1' framing, domain scope, and normalization options" },
			{ name: 'assertSupportedBlindIndexFraming', signature: '(framing: unknown) => void', description: "Validates that blind-index framing is undefined or 'lp1', throwing ERR_BIDX_UNSUPPORTED_FRAMING otherwise" },
			{ name: 'parseBlindIndexSchemeId', signature: '(schemeId: unknown) => IParsedBlindIndexScheme | null', description: 'Parses canonical computeBlindIndexSchemeId string into framing, scope, locale, asciiFold, and norm components' },
			{ name: 'assertValidBlindIndexSchemeId', signature: '(schemeId: unknown, expectedSchemeId?: string, context?: IAssertBlindIndexSchemeOptions) => IParsedBlindIndexScheme', description: 'Verifies persisted blind-index scheme tag at query time, throwing coded ERR_BIDX_SCHEME_MISSING, ERR_BIDX_SCHEME_UNKNOWN, or ERR_BIDX_SCHEME_MISMATCH pointing to reencryptDataset' },
			{ name: 'verifyRowBlindIndexScheme', signature: '(row: unknown, field: string, options?: IVerifyRowBlindIndexSchemeOptions) => void', description: 'Verifies a persisted row *_bidx_scheme / *_trigrams_scheme metadata and inline version tags at query time, throwing coded errors pointing to reencryptDataset instead of returning silent empty results' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const tenantKey = await CKeyManager.generateAccountDataKey(256, true) // extractable: true required for wrapAccountKeyForUser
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
	},
	CFlatServerDataProvider: {
		name: 'CFlatServerDataProvider',
		description: 'Handler-based server-side flat data provider delegating pagination, filtering, and sorting to a custom async handler function (GraphQL, gRPC, RPC, or custom endpoints).',
		type: 'server',
		constructorOptions: [
			{ name: 'pageSize', type: 'number', description: 'Items per page (default: 10). Set <= 0 for unpaged mode.' },
			{ name: 'currentPage', type: 'number', description: 'Initial 1-based page number (default: 1)' },
			{ name: 'filter', type: 'IDataFilter | null', description: 'Initial filter AST' },
			{ name: 'sortList', type: 'IDataSort[]', description: 'Initial sort configuration' },
			{ name: 'SSR', type: 'boolean', description: 'Enable Nuxt SSR hydration via getAsyncData (default: false)' },
			{ name: 'deduplicate', type: 'boolean', description: 'Prevent duplicate concurrent fetches (default: true)' },
			{ name: 'maxCandidateRefillPages', type: 'number', description: 'Bounded cap on server candidate-verification refill requests per page load (default: 3, hard cap: 20). Under negated trigram/range-bucket filters rewritten to match-all, expected rows scanned per page ≈ pageSize / p (short pages when capped; approximate rowCount; deep-page jumps unavailable/approximate). Negated blind-index equality (!=, ne, nin with Array/Set on *_bidx) stays exact server-side NotIn.' },
			{ name: 'candidateRefillConcurrency', type: 'number', description: 'Maximum concurrent candidate-verification refill requests issued per wave once serverRowCount is known (default: 2, hard cap: 10; set to 1 for sequential refills). Reduces wall-clock latency (fewer sequential round trips), NOT the number of rows scanned, decrypted, or transferred.' }
		],
		methods: [
			{ name: 'setContextKey', signature: '(key: string) => void', description: 'Sets stable unique key for Nuxt SSR hydration caching' },
			{ name: 'setPageDataHandler', signature: '(handler: TPageDataHandler<TRow>) => Promise<void>', description: 'Registers async page data fetcher and triggers initial load' },
			{ name: 'loadPageData', signature: '(options?: { disableCache?: boolean; page?: number }) => Promise<void>', description: 'Invokes the registered handler for the current or requested page' },
			{ name: 'fetchAll', signature: '(options?: { disableCache?: boolean; signal?: AbortSignal }) => Promise<TRow[]>', description: 'Fetches unpaginated dataset (pageSize: 0, sideChannel: true) into unpaginatedData/allData without mutating pageData, currentPage, pageSize, or rowCount. Under negated trigram/range-bucket filters, runs client verification on a single pageSize: 0 response — enforce backend row limits for multi-million-row tables.' },
			{ name: 'refresh', signature: '(hardRefresh?: boolean) => Promise<void>', description: 'Re-runs the handler and invalidates cached unpaginated/range state' },
			{ name: 'setFilter', signature: '(filter: IDataFilter | null) => Promise<void>', description: 'Updates active filter criteria and resets to page 1' },
			{ name: 'setSortList', signature: '(sortList: IDataSort[]) => Promise<void>', description: 'Updates sort order and resets to page 1' },
			{ name: 'resolveRangeRows', signature: '(startIndex: number, endIndex: number) => Promise<TRow[]>', description: 'Fetches and caches side-channel virtual scroll window slices' },
			{ name: 'batchUpdates', signature: '<R>(fn: () => R) => R', description: 'Batches multiple mutations so notify() fires once' }
		],
		protectedMethods: [
			{ name: '_invalidateUnpaginatedData', signature: 'protected () => void', description: 'Clears cached fetchAll() results and increments fetch request ID' },
			{ name: '_invalidateRangeCache', signature: 'protected () => void', description: 'Clears side-channel virtual scroll range cache' },
			{ name: '_invalidateVerifiedStream', signature: 'protected () => void', description: 'Resets post-verified candidate stream for encrypted server filtering' },
			{ name: 'onFilterUpdated', signature: 'protected () => void', description: 'Invalidates unpaginated cache on filter change' },
			{ name: 'onSortUpdated', signature: 'protected () => void', description: 'Invalidates unpaginated cache on sort change' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `const provider = new CFlatServerDataProvider({ pageSize: 15, SSR: true })
provider.setContextKey('users-list')
await provider.setPageDataHandler(async (page, pageSize, filter, sortList) => {
  return await $fetch('/api/users', { params: { page, pageSize, filter, sortList } })
})`
	},
	AEncryptedClientProvider: {
		name: 'AEncryptedClientProvider',
		description: 'Abstract base class extending ADataProvider for client-side data providers with field-level encryption, CSearchIndex blind/trigram indexing, and bounded LRU decrypted row caching synchronized with useVirtualDataset component-level row eviction (KDatatable, KDataIterator, KTree).',
		type: 'base',
		constructorOptions: [
			{ name: 'encryption', type: 'IProviderEncryptionOptions', description: 'Client-side cipher, fields, blindIndexFields, trigramFields, rangeBuckets, decryptedCache (controls both provider _decryptedCache and useVirtualDataset deliveredRowsCache eviction), and maxDecryptedCacheSize (default 5000) options' }
		],
		methods: [
			{ name: 'getDecryptedRow', signature: '(rowOrId: unknown) => TRow | undefined', description: 'Returns cached decrypted row by object reference or ID if present' },
			{ name: 'cacheDecryptedRow', signature: '(encryptedRow: unknown, decryptedRow: TRow) => void', description: 'Stores decrypted row in bounded LRU and WeakRef caches' },
			{ name: 'invalidateDecryptedRow', signature: '(rowOrId: unknown) => void', description: 'Evicts decrypted row entries on mutation' },
			{ name: 'clearDecryptedCache', signature: '() => void', description: 'Clears all decrypted row caches' },
			{ name: 'setEncryption', signature: '(encryption?: IProviderEncryptionOptions) => void | Promise<void>', description: 'Updates encryption settings and re-initializes search index' }
		],
		protectedMethods: [
			{ name: 'encryptRows', signature: 'protected (rows: TRow[]) => Promise<TRow[]>', description: 'Encrypts plaintext rows and updates CSearchIndex' },
			{ name: '_decryptRowsOnDemandInChunks', signature: 'protected (items, extractRow, onChunk, options?) => Promise<void>', description: 'Bounded chunked decryption for filtering/sorting' },
			{ name: '_resolveDecryptedRowsForSlice', signature: 'protected (slice: TRow[]) => Promise<TRow[]>', description: 'Resolves decrypted rows for the active page slice' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `// Abstract base class extended by CFlatClientDataProvider, CAPIFlatClientDataProvider, CTreeClientDataProvider, CAPITreeClientDataProvider`
	},
	AAPIDataProvider: {
		name: 'AAPIDataProvider',
		description: 'Abstract API provider base contract managing apiUrl, cacheStrategy, cacheLifetime, RequestProvider instance, refreshOnMutation, and encryption lifecycle.',
		type: 'base',
		constructorOptions: [
			{ name: 'cacheStrategy', type: 'ECacheStrategy', description: 'Persistence strategy for API responses' },
			{ name: 'cacheLifetime', type: 'number', description: 'Cache expiration in ms (default: 60000)' },
			{ name: 'refreshOnMutation', type: 'boolean', description: 'Reload data after create/update/delete mutations' },
			{ name: 'encryption', type: 'IProviderEncryptionOptions', description: 'Optional payload/field encryption options' }
		],
		methods: [
			{ name: 'setAPIUrl', signature: '(url: string) => void', description: 'Sets remote API endpoint URL and triggers fetch' },
			{ name: 'create', signature: '(item: TRow) => Promise<void>', description: 'Creates a record via POST' },
			{ name: 'update', signature: '(item: TRow) => Promise<void>', description: 'Updates a record via PUT' },
			{ name: 'delete', signature: '(items: TRow[]) => Promise<void>', description: 'Deletes records via DELETE' },
			{ name: 'setEncryption', signature: '(encryption?: IProviderEncryptionOptions) => void', description: 'Configures encryption on provider and underlying RequestProvider' },
			{ name: 'clearEncryption', signature: '() => void', description: 'Clears cached ciphers and RequestProvider encryption' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `// Abstract contract implemented by API-backed providers such as CAPIFlatServerDataProvider and CAPITreeServerDataProvider`
	},
	RequestQueue: {
		name: 'RequestQueue',
		description: 'Static persistent offline PWA mutation queue manager supporting IndexedDB/LocalStorage/Memory backends, FIFO flushing, dead-letter queue handling, and tag-based cache invalidation.',
		type: 'client',
		constructorOptions: [],
		methods: [
			{ name: 'init', signature: 'static () => Promise<void>', description: 'Initializes queue storage backend, scrubs legacy keys, and loads persisted queue/dead-letter state' },
			{ name: 'setStorageBackend', signature: 'static (type: EQueueStorage) => void', description: 'Switches queue persistence backend (IndexedDB, LocalStorage, Memory)' },
			{ name: 'enqueue', signature: 'static (item: IQueuedOperationInput) => Promise<string>', description: 'Enqueues an offline HTTP mutation and returns its operation ID' },
			{ name: 'flushAll', signature: 'static (options?: IFlushOptions) => Promise<void>', description: 'Flushes queued operations in FIFO order (halts on network error; moves 4xx/5xx to dead-letter)' },
			{ name: 'flushOne', signature: 'static (id: string) => Promise<void>', description: 'Dispatches a specific queued operation by ID' },
			{ name: 'retryOne', signature: 'static (id: string) => Promise<void>', description: 'Moves a dead-letter item back to the front of the pending queue' },
			{ name: 'discard', signature: 'static (id: string) => Promise<void>', description: 'Removes an item permanently from queue or deadLetterQueue' },
			{ name: 'reorder', signature: 'static (ids: string[]) => Promise<void>', description: 'Reorders pending operations by ID array' },
			{ name: 'subscribe', signature: 'static (listener: () => void) => () => void', description: 'Subscribes to queue, deadLetterQueue, and isFlushing changes' },
			{ name: 'onDeadLetter', signature: 'static (cb: (item: IDeadLetterItem, err: unknown) => void) => () => void', description: 'Registers dead-letter callback' },
			{ name: 'onFlushComplete', signature: 'static (cb: (succeededTags: string[]) => void) => () => void', description: 'Registers flush completion callback' },
			{ name: 'onNetworkError', signature: 'static (cb: (err: unknown) => void) => () => void', description: 'Registers offline network error callback' }
		],
		cachingSupported: true,
		encryptionSupported: true,
		recipe: `await RequestQueue.init()
await RequestQueue.enqueue({ url: '/api/orders', method: 'POST', body: { itemId: 42 }, tags: ['orders'] })
await RequestQueue.flushAll()`
	},
	RequestProviderRegistry: {
		name: 'RequestProviderRegistry',
		description: 'Static singleton registry mapping RequestProvider instances to string tags so mutations automatically trigger refresh(true) on matching tagged providers.',
		type: 'client',
		constructorOptions: [],
		methods: [
			{ name: 'register', signature: 'static (provider: RequestProvider, tags: string[]) => void', description: 'Registers a RequestProvider with invalidation tags (client-only; skipped in SSR)' },
			{ name: 'unregister', signature: 'static (provider: RequestProvider) => void', description: 'Removes a provider from the registry' },
			{ name: 'refreshByTag', signature: 'static (tag: string, hardRefresh?: boolean) => Promise<void>', description: 'Manually refreshes all providers registered with the specified tag' },
			{ name: 'notifyMutation', signature: 'static (succeededTags: string[]) => Promise<void>', description: 'Refreshes all deduplicated providers sharing any succeeded tag' },
			{ name: 'getEntries', signature: 'static () => IRegistryEntry[]', description: 'Returns a shallow copy of all registry entries' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `RequestProviderRegistry.register(ordersProvider, ['orders', 'dashboard'])
await RequestProviderRegistry.refreshByTag('orders', true)`
	},
	QueueStorageFactory: {
		name: 'QueueStorageFactory',
		description: 'Storage adapter factory for RequestQueue resolving IndexedDB, LocalStorage, or Memory queue adapters with automatic graceful fallback.',
		type: 'client',
		constructorOptions: [],
		methods: [
			{ name: 'getAdapter', signature: 'static (backend: EQueueStorage) => IQueueStorageAdapter', description: 'Returns adapter for requested EQueueStorage backend with IndexedDB -> LocalStorage -> Memory fallback' },
			{ name: '_reset', signature: 'static () => void', description: 'Resets cached adapter instances (for testing)' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `const adapter = QueueStorageFactory.getAdapter(EQueueStorage.IndexedDB)
const queued = await adapter.loadQueue()`
	},
	KatluxIndexedDB: {
		name: 'KatluxIndexedDB',
		description: 'Centralized IndexedDB singleton (DB_NAME = "KatluxDB", DB_VERSION = 3) managing shared object stores (cache, queue, dead_letter) without version conflicts.',
		type: 'client',
		constructorOptions: [],
		methods: [
			{ name: 'open', signature: 'static () => Promise<IDBDatabase>', description: 'Opens or retrieves the shared KatluxDB IndexedDB connection' },
			{ name: 'getStore', signature: "static (storeName: 'cache' | 'queue' | 'dead_letter', mode?: IDBTransactionMode) => Promise<IDBObjectStore>", description: 'Opens a transaction and returns the requested object store' },
			{ name: 'clearStore', signature: "static (storeName: 'cache' | 'queue' | 'dead_letter') => Promise<void>", description: 'Clears all entries in the specified object store' },
			{ name: 'close', signature: 'static () => void', description: 'Closes the open IndexedDB connection' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `const store = await KatluxIndexedDB.getStore('cache', 'readonly')
await KatluxIndexedDB.clearStore('cache')`
	},
	ACacheProvider: {
		name: 'ACacheProvider',
		description: 'Abstract base class for all Katlux cache persistence tiers (Memory, LocalStorage, BrowserSession, IndexedDB, Cookie, ServerSession, Application). All methods return Promises.',
		type: 'base',
		constructorOptions: [],
		methods: [
			{ name: 'get', signature: '<T>(key: string, context?: unknown) => Promise<T | null>', description: 'Retrieves cached entry if present and unexpired' },
			{ name: 'set', signature: '<T>(key: string, data: T, lifetime: number, context?: unknown) => Promise<void>', description: 'Persists entry with TTL in milliseconds' },
			{ name: 'remove', signature: '(key: string, context?: unknown) => Promise<void>', description: 'Evicts a single cache key' },
			{ name: 'removeByPrefix', signature: '(prefix: string, context?: unknown) => Promise<void>', description: 'Bulk-evicts all keys matching prefix' },
			{ name: 'getRemainingTime', signature: '(key: string, context?: unknown) => Promise<number | null>', description: 'Returns remaining TTL in milliseconds or null' },
			{ name: 'cleanupExpired', signature: '(context?: unknown) => Promise<void>', description: 'Purges expired entries' },
			{ name: 'getKeyList', signature: '(context?: unknown) => string[] | Promise<string[]>', description: 'Lists active cache keys' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `// Subclass ACacheProvider and register via CacheProviderFactory.registerDriver('Custom', CMyCache)`
	},
	CacheProviderFactory: {
		name: 'CacheProviderFactory',
		description: 'Lazy-loading singleton factory for all Katlux ACacheProvider tiers (Memory, BrowserSession, LocalStorage, IndexedDB, Cookie, ServerSession, Application) and custom cache drivers.',
		type: 'hybrid',
		constructorOptions: [],
		methods: [
			{ name: 'getProvider', signature: 'static (strategy: ECacheStrategy | string) => Promise<ACacheProvider | null>', description: 'Dynamically loads and returns the singleton ACacheProvider for strategy' },
			{ name: 'getProviderSync', signature: 'static (strategy: ECacheStrategy | string) => ACacheProvider | undefined', description: 'Synchronously returns an already-loaded cache singleton' },
			{ name: 'registerDriver', signature: 'static (strategy: string, loaderOrClass: CacheDriverLoader | { getInstance: () => ACacheProvider }) => void', description: 'Registers a custom cache backend driver' },
			{ name: 'clearInstances', signature: 'static () => void', description: 'Clears cached singleton instances' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `const cache = await CacheProviderFactory.getProvider(ECacheStrategy.IndexedDB)
await cache?.set('users:page1', rows, 60000)`
	},
	CApplicationCache: {
		name: 'CApplicationCache',
		description: 'Global server-level in-memory cache tier shared across all visitors on stateful Node.js servers (never hydrated to client; not for stateless edge workers).',
		type: 'server',
		constructorOptions: [],
		methods: [
			{ name: 'getInstance', signature: 'static () => CApplicationCache', description: 'Returns singleton CApplicationCache instance' },
			{ name: 'get', signature: '<T>(key: string, context?: unknown) => Promise<T | null>', description: 'Reads global server cache entry' },
			{ name: 'set', signature: '<T>(key: string, data: T, lifetime: number, context?: unknown) => Promise<void>', description: 'Writes global server cache entry with TTL' },
			{ name: 'remove', signature: '(key: string, context?: unknown) => Promise<void>', description: 'Evicts key from server cache' },
			{ name: 'removeByPrefix', signature: '(prefix: string, context?: unknown) => Promise<void>', description: 'Evicts keys matching prefix' },
			{ name: 'getRemainingTime', signature: '(key: string, context?: unknown) => Promise<number | null>', description: 'Returns remaining TTL in ms' },
			{ name: 'cleanupExpired', signature: '() => Promise<void>', description: 'Purges expired server cache entries' },
			{ name: 'getKeyList', signature: '() => Promise<string[]>', description: 'Lists active server cache keys' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `const cache = CApplicationCache.getInstance()
await cache.set('catalog:featured', items, 300000, event)`
	},
	CServerSessionCache: {
		name: 'CServerSessionCache',
		description: 'Per-session server-side in-memory cache tier with lazy TTL eviction and bounded LRU capacity (MAX_SERVER_SESSIONS = 5000). Strictly server-only.',
		type: 'server',
		constructorOptions: [],
		methods: [
			{ name: 'getInstance', signature: 'static () => CServerSessionCache', description: 'Returns singleton CServerSessionCache instance' },
			{ name: 'get', signature: '<T>(key: string, context?: unknown) => Promise<T | null>', description: 'Reads session-scoped entry using H3 event session ID' },
			{ name: 'set', signature: '<T>(key: string, data: T, lifetime: number, context?: unknown) => Promise<void>', description: 'Writes session-scoped entry with TTL' },
			{ name: 'remove', signature: '(key: string, context?: unknown) => Promise<void>', description: 'Evicts key for current session' },
			{ name: 'removeByPrefix', signature: '(prefix: string, context?: unknown) => Promise<void>', description: 'Evicts prefixed keys for current session' },
			{ name: 'getRemainingTime', signature: '(key: string, context?: unknown) => Promise<number | null>', description: 'Returns remaining TTL in ms' },
			{ name: 'cleanupExpired', signature: '() => Promise<void>', description: 'Purges expired session entries' },
			{ name: 'getKeyList', signature: '(context?: unknown) => Promise<string[]>', description: 'Lists keys in the active session' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `const sessionCache = CServerSessionCache.getInstance()
await sessionCache.removeByPrefix('/api/orders', event)`
	},
	CBrowserSessionCache: {
		name: 'CBrowserSessionCache',
		description: 'Tab-lifetime browser sessionStorage cache tier ("bscache:" prefix) with SSR payload write and client hydration promotion.',
		type: 'client',
		constructorOptions: [],
		methods: [
			{ name: 'getInstance', signature: 'static () => CBrowserSessionCache', description: 'Returns singleton CBrowserSessionCache instance' },
			{ name: 'get', signature: '<T>(key: string, context?: unknown) => Promise<T | null>', description: 'Reads from sessionStorage or promotes SSR hydration payload' },
			{ name: 'set', signature: '<T>(key: string, data: T, lifetime: number, context?: unknown) => Promise<void>', description: 'Writes to sessionStorage (or SSR hydration payload on server)' },
			{ name: 'remove', signature: '(key: string, context?: unknown) => Promise<void>', description: 'Evicts key from sessionStorage' },
			{ name: 'removeByPrefix', signature: '(prefix: string, context?: unknown) => Promise<void>', description: 'Evicts prefixed keys from sessionStorage' },
			{ name: 'getRemainingTime', signature: '(key: string, context?: unknown) => Promise<number | null>', description: 'Returns remaining TTL in ms' },
			{ name: 'cleanupExpired', signature: '() => Promise<void>', description: 'Purges expired sessionStorage keys' },
			{ name: 'getKeyList', signature: '() => Promise<string[]>', description: 'Lists active sessionStorage cache keys' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `const cache = CBrowserSessionCache.getInstance()
await cache.set('filters:orders', currentFilter, 120000)`
	},
	CMemoryCache: {
		name: 'CMemoryCache',
		description: 'In-memory cache tier cleared on page reload on client, and strictly scoped to per-request SSR payload hydration on server.',
		type: 'hybrid',
		constructorOptions: [],
		methods: [
			{ name: 'getInstance', signature: 'static () => CMemoryCache', description: 'Returns singleton CMemoryCache instance' },
			{ name: 'get', signature: '<T>(key: string, context?: unknown) => Promise<T | null>', description: 'Reads from client memory or SSR hydration payload' },
			{ name: 'set', signature: '<T>(key: string, data: T, lifetime: number, context?: unknown) => Promise<void>', description: 'Stores entry in memory or per-request SSR payload' },
			{ name: 'remove', signature: '(key: string, context?: unknown) => Promise<void>', description: 'Evicts entry' },
			{ name: 'removeByPrefix', signature: '(prefix: string, context?: unknown) => Promise<void>', description: 'Evicts entries matching prefix' },
			{ name: 'getRemainingTime', signature: '(key: string, context?: unknown) => Promise<number | null>', description: 'Returns remaining TTL in ms' },
			{ name: 'cleanupExpired', signature: '() => Promise<void>', description: 'Purges expired entries' },
			{ name: 'getKeyList', signature: '() => Promise<string[]>', description: 'Lists active memory cache keys' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `const cache = CMemoryCache.getInstance()
await cache.set('stats:summary', summary, 60000)`
	},
	CLocalStorageCache: {
		name: 'CLocalStorageCache',
		description: 'Persistent browser localStorage cache tier surviving tab closes and browser restarts.',
		type: 'client',
		constructorOptions: [],
		methods: [
			{ name: 'getInstance', signature: 'static () => CLocalStorageCache', description: 'Returns singleton CLocalStorageCache instance' },
			{ name: 'get', signature: '<T>(key: string, context?: unknown) => Promise<T | null>', description: 'Reads entry from localStorage if unexpired' },
			{ name: 'set', signature: '<T>(key: string, data: T, lifetime: number, context?: unknown) => Promise<void>', description: 'Writes JSON entry with TTL to localStorage' },
			{ name: 'remove', signature: '(key: string, context?: unknown) => Promise<void>', description: 'Removes key from localStorage' },
			{ name: 'removeByPrefix', signature: '(prefix: string, context?: unknown) => Promise<void>', description: 'Removes all localStorage keys matching prefix' },
			{ name: 'getRemainingTime', signature: '(key: string, context?: unknown) => Promise<number | null>', description: 'Returns remaining TTL in ms' },
			{ name: 'cleanupExpired', signature: '() => Promise<void>', description: 'Purges expired localStorage cache entries' },
			{ name: 'getKeyList', signature: '() => Promise<string[]>', description: 'Lists active localStorage cache keys' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `const cache = CLocalStorageCache.getInstance()
await cache.set('prefs:columns', visibleCols, 86400000)`
	},
	CIndexedDBCache: {
		name: 'CIndexedDBCache',
		description: 'High-capacity persistent browser IndexedDB cache tier backed by the shared KatluxIndexedDB singleton.',
		type: 'client',
		constructorOptions: [],
		methods: [
			{ name: 'getInstance', signature: 'static () => CIndexedDBCache', description: 'Returns singleton CIndexedDBCache instance' },
			{ name: 'get', signature: '<T>(key: string, context?: unknown) => Promise<T | null>', description: 'Reads cached entry from KatluxIndexedDB cache store' },
			{ name: 'set', signature: '<T>(key: string, data: T, lifetime: number, context?: unknown) => Promise<void>', description: 'Stores large dataset entry in IndexedDB with TTL' },
			{ name: 'remove', signature: '(key: string, context?: unknown) => Promise<void>', description: 'Evicts key from IndexedDB cache store' },
			{ name: 'removeByPrefix', signature: '(prefix: string, context?: unknown) => Promise<void>', description: 'Evicts all keys matching prefix from IndexedDB' },
			{ name: 'getRemainingTime', signature: '(key: string, context?: unknown) => Promise<number | null>', description: 'Returns remaining TTL in ms' },
			{ name: 'cleanupExpired', signature: '() => Promise<void>', description: 'Purges expired IndexedDB cache entries' },
			{ name: 'getKeyList', signature: '() => Promise<string[]>', description: 'Lists active keys in IndexedDB cache store' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `const cache = CIndexedDBCache.getInstance()
await cache.set('dataset:customers', largeRows, 3600000)`
	},
	CCookieCache: {
		name: 'CCookieCache',
		description: 'Cookie-backed cache tier supporting browser document.cookie and server h3 cookies with configurable sameSite, secure, httpOnly, and path flags (~4 KB limit).',
		type: 'hybrid',
		constructorOptions: [
			{ name: 'sameSite', type: "'strict' | 'lax' | 'none'", description: "CSRF SameSite cookie attribute (default: 'lax')" },
			{ name: 'secure', type: 'boolean', description: 'Force Secure flag (defaults to auto-detect HTTPS/x-forwarded-proto)' },
			{ name: 'httpOnly', type: 'boolean', description: 'HttpOnly flag for server-written h3 cookies (default: true)' },
			{ name: 'path', type: 'string', description: "Cookie path scope (default: '/')" }
		],
		methods: [
			{ name: 'getInstance', signature: 'static () => CCookieCache', description: 'Returns default singleton CCookieCache instance' },
			{ name: 'get', signature: '<T>(key: string, context?: unknown) => Promise<T | null>', description: 'Reads cookie cache entry on client or via h3 event on server' },
			{ name: 'set', signature: '<T>(key: string, data: T, lifetime: number, context?: unknown) => Promise<void>', description: 'Writes cookie cache entry with TTL (skips oversized >4 KB payloads)' },
			{ name: 'remove', signature: '(key: string, context?: unknown) => Promise<void>', description: 'Deletes cookie entry' },
			{ name: 'removeByPrefix', signature: '(prefix: string, context?: unknown) => Promise<void>', description: 'Deletes cookies matching prefix' },
			{ name: 'getRemainingTime', signature: '(key: string, context?: unknown) => Promise<number | null>', description: 'Returns remaining TTL in ms' },
			{ name: 'cleanupExpired', signature: '(context?: unknown) => Promise<void>', description: 'Purges expired cookie entries' },
			{ name: 'getKeyList', signature: '(context?: unknown) => Promise<string[]>', description: 'Lists active cookie cache keys' }
		],
		cachingSupported: true,
		encryptionSupported: false,
		recipe: `const cache = new CCookieCache({ sameSite: 'strict', path: '/app' })
await cache.set('theme:mode', 'dark', 86400000)`
	},
	AEncryptionProvider: {
		name: 'AEncryptionProvider',
		description: 'Abstract base class for all Katlux cryptographic providers, enforcing envelope validation, KDF policy, AAD context binding, keyring rotation, and key memory hygiene.',
		type: 'base',
		constructorOptions: [
			{ name: 'key', type: 'TCbcKeyProvider | IKeyPair', description: 'Default key material or key callback' },
			{ name: 'kid', type: 'string', description: 'Active key identifier' },
			{ name: 'keys', type: 'Record<string, TKeyProvider | IKeyPair>', description: 'Multi-era keyring map for key rotation; every entry is eagerly validated at construction with ERR_INVALID_KEY_TYPE' },
			{ name: 'hmacKey', type: 'TKeyProvider', description: 'Dedicated HMAC key for blind indexing; eagerly validated at construction with ERR_INVALID_KEY_TYPE and checked against data key reuse' },
			{ name: 'activeKid', type: 'string', description: 'Active outbound key ID inside keys' },
			{ name: 'allowedKids', type: 'string[]', description: 'Explicit decryption kid allow-list' },
			{ name: 'strict', type: 'boolean', description: 'Fail-closed decryption and strict policy enforcement (default: true)' },
			{ name: 'fields', type: 'string[]', description: 'Field names targeted for record-level encryption' },
			{ name: 'aad', type: 'string | Uint8Array | ArrayBuffer', description: 'Additional Authenticated Data bound to ciphertext' }
		],
		methods: [
			{ name: 'encrypt', signature: '(data: any, options?: IEncryptionContext) => Promise<IEncryptedPayload>', description: 'Encrypts payload or selected fields into an authenticated Katlux envelope' },
			{ name: 'decrypt', signature: '(payload: any, options?: IEncryptionContext) => Promise<any>', description: 'Verifies metadata/AAD/tag and decrypts envelope back to original value' },
			{ name: 'setDefaultKey', signature: '(key: TCbcKeyProvider | IKeyPair) => void', description: 'Replaces default key material and clears derived caches' },
			{ name: 'setKeyring', signature: '(keys: Record<string, TKeyProvider | IKeyPair>, activeKid?: string) => void', description: 'Updates multi-era keyring and active key identifier; eagerly validates every entry with ERR_INVALID_KEY_TYPE' },
			{ name: 'setHmacKey', signature: '(key: TKeyProvider) => void', description: 'Updates dedicated blind-index HMAC key; eagerly validates key material with ERR_INVALID_KEY_TYPE and rejects data key reuse' },
			{ name: 'computeBlindIndex', signature: '(value: unknown, hmacKeyOrOptions?: CryptoKey | TKeyProvider | IBlindIndexOptions, options?: IBlindIndexOptions) => Promise<string>', description: 'Computes deterministic HMAC-SHA256 blind-index token; only pure IBlindIndexOptions objects are treated as options, while options bags like { key, kid } or invalid keys reject with ERR_INVALID_KEY_TYPE' },
			{ name: 'warmupKey', signature: '(options?: IWarmableEncryptionContext) => Promise<void>', description: 'Pre-derives KDF key material for zero-latency first encryption' },
			{ name: 'clearKeys', signature: '() => void', description: 'Wipes cached keys and zeroes buffers' },
			{ name: 'isEncrypted', signature: 'static (payload: unknown) => boolean', description: 'Checks whether a value is a Katlux encrypted envelope' }
		],
		protectedMethods: [
			{ name: '_assertSupportedEnvelopeAlgorithm', signature: 'protected abstract (alg?: string) => void', description: 'Validates envelope algorithm before decryption' },
			{ name: '_resolveEncryptKeyMaterial', signature: 'protected abstract (options?: IEncryptionContext, session?: IEncryptRecordSession) => Promise<any>', description: 'Resolves sealing key material' },
			{ name: '_sealPayload', signature: 'protected abstract (plaintextBytes, keyMaterial, aadBytes, options?) => Promise<IEncryptedPayload>', description: 'Seals plaintext bytes into authenticated envelope' },
			{ name: '_resolveDecryptKeyMaterial', signature: 'protected abstract (payload, options?, session?) => Promise<any>', description: 'Resolves unsealing key material' },
			{ name: '_unsealPayload', signature: 'protected abstract (payload, keyMaterial, aadBytes, options?) => Promise<ArrayBuffer | Uint8Array>', description: 'Unseals and authenticates ciphertext bytes' },
			{ name: '_allowsCbcKeyPair', signature: 'protected () => boolean', description: 'Returns true if subclass accepts separate encryption + MAC key pairs' },
			{ name: '_allowsAsymmetricKeyPair', signature: 'protected () => boolean', description: 'Returns true if subclass accepts asymmetric key pair containers in keyrings' }
		],
		cachingSupported: false,
		encryptionSupported: true,
		recipe: `// Extend AEncryptionProvider to implement custom cipher backends, or use EncryptionProviderFactory.create(...)`
	},
	CWebCryptoAESCBCProvider: {
		name: 'CWebCryptoAESCBCProvider',
		description: 'Native Web Crypto AES-CBC-256 + HMAC-SHA-256 Encrypt-then-MAC provider with canonical length-framed MAC authentication over domain, algorithm, IV, ciphertext, and AAD.',
		type: 'client',
		constructorOptions: [
			{ name: 'key (arg 1)', type: 'TCbcKeyProvider', description: 'Positional 1st argument: passphrase string, raw bytes, { encKey, macKey } pair, or callback' },
			{ name: 'options.kid (arg 2)', type: 'string', description: 'Key version identifier' },
			{ name: 'options.kdf (arg 2)', type: "'pbkdf2' | 'hkdf' | 'none'", description: "KDF strategy (default: 'pbkdf2')" },
			{ name: 'options.kdfIterations (arg 2)', type: 'number', description: 'PBKDF2 iterations (default: 600,000, range [1,000, 1,000,000])' }
		],
		methods: [
			{ name: 'create', signature: 'static (options?: ICWebCryptoAESCBCOptions & { key?: TCbcKeyProvider }) => CWebCryptoAESCBCProvider', description: 'Options-object factory constructor' },
			{ name: 'encrypt', signature: '(data: any, options?: IEncryptionContext) => Promise<IEncryptedPayload>', description: 'Encrypts payload with AES-CBC-256 and authenticates with HMAC-SHA-256' },
			{ name: 'decrypt', signature: '(payload: any, options?: IEncryptionContext) => Promise<any>', description: 'Verifies HMAC tag in constant time before decrypting AES-CBC ciphertext' },
			{ name: 'clearKeys', signature: '() => void', description: 'Wipes derived encryption and MAC key caches' },
			{ name: 'buildMacPayload', signature: 'static (iv, ciphertext, aadBytes?, alg?) => Uint8Array', description: 'Constructs length-prefixed canonical MAC input' }
		],
		cachingSupported: false,
		encryptionSupported: true,
		recipe: `const cbcCipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.AES_CBC,
  key: process.env.LEGACY_CIPHER_KEY!,
  kid: 'legacy-v1'
})
const envelope = await cbcCipher.encrypt({ token: 'secret' })`
	},
	CRSAEncryptionProvider: {
		name: 'CRSAEncryptionProvider',
		description: 'Hybrid RSA-OAEP (4096/2048) + AES-GCM-256 encryption provider with SPKI/PKCS#8 PEM support and optional fail-closed ECDSA sender signature verification.',
		type: 'hybrid',
		constructorOptions: [
			{ name: 'publicKey / recipientPublicKey', type: 'CryptoKey', description: 'Recipient RSA-OAEP public key for encryption' },
			{ name: 'privateKey / recipientPrivateKey', type: 'CryptoKey', description: 'Recipient RSA-OAEP private key for decryption' },
			{ name: 'senderSigningPrivateKey', type: 'CryptoKey', description: 'Optional ECDSA private key to sign outbound envelopes' },
			{ name: 'senderVerifyPublicKey', type: 'CryptoKey', description: 'Optional ECDSA public key to enforce fail-closed sender verification' },
			{ name: 'senderPinEntityId', type: 'string', description: 'Optional dedicated entity ID for pinning senderVerifyPublicKey on decrypt (fails closed with ERR_SENDER_SIGNATURE_KEY_MISSING when senderVerifyPublicKey is omitted)' }
		],
		methods: [
			{ name: 'create', signature: 'static (options?: IRSAProviderCreateOptions) => CRSAEncryptionProvider', description: 'Options-object factory constructor' },
			{ name: 'encrypt', signature: '(data: any, options?: IEncryptionContext) => Promise<IEncryptedPayload>', description: 'Wraps random 256-bit DEK with RSA-OAEP and encrypts payload with AES-GCM' },
			{ name: 'decrypt', signature: '(payload: any, options?: IEncryptionContext) => Promise<any>', description: 'Unwraps DEK using recipientPrivateKey and verifies sender signature if configured' },
			{ name: 'setPublicKey', signature: '(key?: CryptoKey) => void', description: 'Sets recipient RSA public key' },
			{ name: 'setPrivateKey', signature: '(key?: CryptoKey) => void', description: 'Sets recipient RSA private key' },
			{ name: 'clearKeys', signature: '() => void', description: 'Clears public/private keys and batch key caches' }
		],
		cachingSupported: false,
		encryptionSupported: true,
		recipe: `const rsaCipher = EncryptionProviderFactory.create({
  algorithm: EEncryptionAlgorithm.RSA_OAEP_4096_AES_GCM_256,
  recipientPublicKey: keypair.publicKey,
  recipientPrivateKey: keypair.privateKey
})
const envelope = await rsaCipher.encrypt({ doc: 'confidential' })`
	},
	CSearchIndex: {
		name: 'CSearchIndex',
		description: 'In-memory searchable encryption index evaluating HMAC-SHA256 blind-index tokens, trigram substring tokens, and deterministic shadow range buckets over encrypted rows using bounded HMAC memoization, compact interned Uint32Array token IDs, and chunked non-blocking indexing.',
		type: 'client',
		constructorOptions: [
			{ name: 'keyMaterial (arg 1)', type: 'TKeyProvider', description: 'Dedicated HMAC key material (never share with DEK)' },
			{ name: 'fields (arg 2)', type: 'string[]', description: 'Default indexed field names' },
			{ name: 'options.blindIndexFields (arg 3)', type: 'string[]', description: 'Explicit opt-in fields for exact-match blind-index tokens (genuinely high-entropy unique identifiers only). Never apply to low-cardinality fields or structured/bounded identifiers such as national IDs, document numbers, SSNs, tax IDs, or phone numbers due to offline enumeration risk.' },
			{ name: 'options.trigramFields (arg 3)', type: 'string[]', description: 'Explicit opt-in fields for trigram substring tokens' },
			{ name: 'options.rangeBuckets (arg 3)', type: 'Record<string, TRangeBucketConfig>', description: 'Shadow bucket configs for range operators (<, <=, >, >=, between); each field requires explicit sensitivity ("standard" or sensitive class) via config or rangeBucketPolicy.fieldPolicies. Enforces observed-domain bucket cap (DEFAULT_MAX_BUCKET_COUNT = 200) on open-ended stepped configs at index/query time and finite tier thresholds (ERR_BUCKET_INVALID_THRESHOLDS).' },
			{ name: 'options.rangeBucketPolicy (arg 3)', type: 'IRangeBucketPolicyOverride', description: 'Schema-driven range bucket policy (requireClassification defaults to true; fieldPolicies, defaultMinStep, defaultMaxBucketCount enforced on bounded and open-ended observed stepped domains, defaultAllowedDateGranularities, optional index-time k-anonymity minBucketOccupancy & minBucketOccupancyAction: "warn" | "throw")' },
			{ name: 'options.expectedTokenScheme (arg 3)', type: 'string | null', description: 'Expected canonical blind-index scheme identifier; validated fail-closed on construction' },
			{ name: 'options.persistedTokenScheme (arg 3)', type: 'string | null', description: 'Persisted blind-index scheme tag read from storage; throws ERR_BIDX_SCHEME_MISSING, ERR_BIDX_SCHEME_UNKNOWN, or ERR_BIDX_SCHEME_MISMATCH' },
			{ name: 'options.allowUntaggedLegacyTokens (arg 3)', type: 'boolean', description: 'Explicit migration opt-out permitting precomputed encrypted rows without *_scheme metadata (default: false -> throws ERR_BIDX_SCHEME_MISSING at query time pointing to reencryptDataset)' },
			{ name: 'options.maxTokenCacheSize (arg 3)', type: 'number', description: 'Bounded LRU cache size per token cache (trigram and term caches; default: 16384; 0 disables)' }
		],
		methods: [
			{ name: 'indexRow', signature: '(row: TDataRow, plaintextFields?: Record<string, unknown>) => Promise<void>', description: 'Computes memoized HMAC search tokens and range buckets for one row' },
			{ name: 'indexRows', signature: '(rows: TDataRow[], plaintextMap?: Map<TDataRow, Record<string, unknown>>, options?: { chunkSize?: number; yieldStrategy?: "microtask" | "timeout" }) => Promise<void>', description: 'Batch-indexes rows in bounded concurrent chunks with event-loop yields and evaluates index-time k-anonymity (minBucketOccupancy) when configured' },
			{ name: 'validateBucketOccupancy', signature: '() => IBucketOccupancyCheckResult', description: 'Evaluates index-time k-anonymity (minBucketOccupancy) across populated shadow buckets in O(F + B) time; warns or throws ERR_BUCKET_OCCUPANCY_TOO_LOW according to minBucketOccupancyAction' },
			{ name: 'createFilterEvaluator', signature: '(filter: IDataFilter | unknown) => Promise<((row: unknown) => boolean) | null>', description: 'Compiles a synchronous row evaluator over interned ciphertext tokens without decrypting rows' },
			{ name: 'requiresPostVerification', signature: '(filter: IDataFilter) => boolean', description: 'Returns true when candidate matches require Stage-2 decryption verification (trigrams, range buckets)' },
			{ name: 'setFields', signature: '(fields: string[]) => void', description: 'Replaces indexed field list and resets explicit selection' },
			{ name: 'clearKeys', signature: '() => void', description: 'Purges HMAC key material and all memoized plaintext-to-token caches' },
			{ name: 'dispose', signature: '() => void', description: 'Purges key material, token caches, intern tables, and all in-memory index structures' }
		],
		cachingSupported: false,
		encryptionSupported: true,
		recipe: `const searchIndex = new CSearchIndex(hmacKey, [], {
  blindIndexFields: ['email'],
  trigramFields: ['fullName']
})
await searchIndex.indexRows(encryptedRows)`
	},
	CWebCryptoStreamCipher: {
		name: 'CWebCryptoStreamCipher',
		description: 'Web Streams chunked AEAD cipher (KTLXSTRM v3) using AES-256-GCM, per-stream wrapped DEKs, deterministic 96-bit chunk nonces, and header AAD binding with constant memory.',
		type: 'hybrid',
		constructorOptions: [],
		methods: [
			{ name: 'createEncryptionStream', signature: 'static (options: IStreamEncryptionOptions) => IStreamWithBufferMetric<Uint8Array, Uint8Array>', description: 'Returns TransformStream encrypting chunks under KTLXSTRM v3 header' },
			{ name: 'createDecryptionStream', signature: 'static (options: IStreamDecryptionOptions) => IStreamWithBufferMetric<Uint8Array, Uint8Array>', description: 'Returns TransformStream authenticating and decrypting KTLXSTRM v1-v3 streams' },
			{ name: 'encryptBlob', signature: 'static (blob: Blob, options: IStreamEncryptionOptions) => Promise<Blob>', description: 'Encrypts a Blob/File using chunked streaming AEAD' },
			{ name: 'decryptBlob', signature: 'static (blob: Blob, options: IStreamDecryptionOptions, mimeType?: string) => Promise<Blob>', description: 'Decrypts an encrypted Blob back into plaintext Blob' }
		],
		cachingSupported: false,
		encryptionSupported: true,
		recipe: `const encryptedStream = file.stream().pipeThrough(
  CWebCryptoStreamCipher.createEncryptionStream({ key: wrappingKey, kid: 'v1', chunkSize: 65536 })
)`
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

