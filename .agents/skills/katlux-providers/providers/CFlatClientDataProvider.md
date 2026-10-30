### `CFlatClientDataProvider`
Manages local arrays with client-side logic, extending `AEncryptedClientProvider`.
- **`setData(data: TRow[]): Promise<void> | void`**: Ingests dataset into provider. When `batchSize` is set to a number (default `false`), ingests the dataset in sequential batches: Batch 1 is loaded immediately and rendered to `pageData` so the UI is interactive without delay, while remaining batches are ingested in the background yielding to the event loop (`setTimeout(0)`), updating `isBatchLoading`, `batchProgress`, and firing `onBatchLoaded`. When encryption is enabled, eagerly encrypts designated `fields` before storing in `allData`. Plaintext never persists in `allData`. Pre-encrypted envelopes (`__encrypted: true`) pass through unchanged (idempotent). Zero overhead synchronous fast-path when encryption is disabled and `batchSize` is `false`.
- **`setDataChunked(data: TRow[], options?: ISetDataChunkedOptions): Promise<void>`**: Ingests massive datasets in batches, yielding to the event loop between chunks to keep the browser UI responsive (`chunkSize`, `onProgress`, `yieldStrategy`).
- **`setEncryption(options)` / `clearEncryption()`**: Dynamically updates, rotates, or wipes cryptographic keys and cached ciphers at runtime.
- **`allData`**: `Ref<TRow[]>` - The complete source dataset (holds ciphertext for encrypted fields in JS memory).
- **`pageData`**: `Ref<TRow[]>` - Active visible page slice (lazily decrypted into plaintext on active page render). Only `pageSize` rows are plaintext in JS memory.
- **`decryptedCache`**: In-memory decrypted cache (`encryption.decryptedCache: true`) enabling instant client-side filtering on encrypted fields without blind indexing. When disabled, filters evaluate via `searchIndex` (HMAC blind indexing), or log a warning if neither is enabled. Sorting on encrypted fields without deterministic sortable shadow buckets (`TASK-031`) emits a development warning.
- **`rowMap`**: `readonly TRow[]` - Reference map array maintaining the active filtered & sorted row references. When a page is requested, a portion of this array is served directly in $O(1)$ without re-evaluating filters or sorts.
- **`updateMap()`**: Explicitly forces recalculation of the `rowMap` if items inside `allData` were modified in-place.
- **`filter`**: `Ref<IDataFilter | null>` - The currently active filter configuration.
- **Batch Ingestion Options & Properties (Client-side Only)**:
  - `batchSize`: `number | false` (default: `false`) - Size of sequential batches for chunked in-memory loading. When a positive integer, `setData()` ingests batch 1 immediately and streams subsequent batches via `setTimeout(0)`.
  - `batchLoad`: `'initially' | 'onDemand'` (default: `'initially'`) - When `'initially'`, streams all remaining batches sequentially into `allData`. When `'onDemand'`, stops after batch 1 until subsequent batches are explicitly triggered.
  - `onBatchLoaded`: `(event: IBatchLoadedEvent) => void` - Callback executed every time a batch chunk is ingested.
  - `isBatchLoading`: `boolean` - Reactive state property indicating whether background batch streaming is actively in progress.
  - `batchProgress`: `IBatchProgress | undefined` - `{ loaded: number, total: number, percent: number }` representing current streaming completion percentage.
