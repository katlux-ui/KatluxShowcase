### `RequestProvider`
The core engine for all HTTP communication, supporting deduplication, tag-based registry auto-refreshes, offline mutation queuing, and caching.
- **Methods**:
| Method | Params | Description |
| --- | --- | --- |
| `registerRequest<T>(url, opts)` | `string, IRequestOptions` | Executes a request with deduplication, offline enqueuing (for mutations with `queue: true`), or tag-based registry notifications |
| `setCacheProvider(provider)` | `ACacheProvider \| ECacheStrategy` | Configures global caching strategy |
| `setCacheLifetime(ms)` | `number` | Sets default global expiration (milliseconds) |
| `setDeduplicate(bool)` | `boolean` | Toggle request deduplication |
| `onDataReceived(cb)` | `<T = unknown>(data: T, generation?: number) => void` | Registers a callback triggered when data is successfully received (passes request generation if available) |
| `setEncryption(opts)` | `IProviderEncryptionOptions \| undefined` | Configures payload/field encryption, disposes replaced ciphers, and registers a client-only `WeakRef` entry for offline queue cipher lookup (never registered on SSR) |
| `clearEncryption()` | None | Disposes cached cipher instances, clears encryption options, and removes the provider from client cipher resolution |
| `dispose()` | None | Calls `clearEncryption()`, unregisters from `RequestProviderRegistry`, and releases last request state and callbacks |
| `RequestProvider.resolveCipherProvider(kid?)` | `string \| undefined` | Static client-only cipher lookup used by `RequestQueue`. Always returns `undefined` on SSR, returns `undefined` when an explicit `kid` has no exact match (never falls back to another provider), and only resolves an unspecified `kid` when a single unambiguous client encrypted provider is active |
| `refresh(hardRefresh)` | `boolean` | Re-runs the last GET request (non-GET mutations are never recorded or replayed). Cache will only be overridden if `hardRefresh` parameter is true. |

- **Constructor**: `new RequestProvider(provider?, lifetime?, deduplicate?, tags?)`
  - `provider`: `ACacheProvider | ECacheStrategy` — optional default cache backend
  - `lifetime`: `number` — optional default cache lifetime in ms
  - `deduplicate`: `boolean` — optional deduplication toggle (default `true`)
  - `tags`: `string[]` — optional tag array for subscription to `RequestProviderRegistry`

- **`IRequestOptions` Properties**:
| Property | Type | Description |
| --- | --- | --- |
| `method` | `string` | HTTP method (`'GET'`, `'POST'`, `'PUT'`, `'DELETE'`, `'PATCH'`. Default: `'GET'`) |
| `body` | `any` | Request body data (transport payload) |
| `query` | `Record<string, unknown>` | URL query parameters |
| `headers` | `Record<string, string>` | Custom HTTP headers |
| `cacheStrategy` | `ECacheStrategy` | Override global strategy for this request |
| `lifetime` | `number` | Override global expiration for this request |
| `key` | `string` | Custom unique key for caching/deduplication |
| `cacheKey` | `string` | Namespace/context key for shared cache storage |
| `deduplicate` | `boolean` | Override global deduplication setting |
| `disableCache` | `boolean` | Explicitly override cache for this request |
| `signal` | `AbortSignal` | Caller abort signal; bridged across deduplicated callers so aborting one does not cancel others |
| `context` | `any` | Framework or SSR request context (e.g., `{ event }` or Nitro H3Event) |
| `event` | `any` | Direct H3Event/SSR event forwarding for server cookie and tenant resolution |
| `tags` | `string[]` | Associated tags for invalidation / auto-refresh upon mutation |
| `queue` | `boolean` | When true (for non-GET requests), enqueues the mutation into `RequestQueue` instead of dispatching immediately |
| `label` | `string` | Human-readable description for queued mutation display in UI |
| `encryption` | `IProviderEncryptionOptions` | Per-request encryption overrides (e.g. `encryptBinary: true` for offline queue) |
| `nuxtApp` | `unknown` | Nuxt app instance — enables SSR cookie forwarding via h3 |
| `_generation` | `number` | Internal request generation counter to discard stale responses |

- **Static Context Resolution & Multi-Subscriber Abort Bridge**:
  - `RequestProvider.setContextResolver(fn)`: Pluggable resolver returning `{ event, headers }` for SSR environments (e.g. Nuxt `useRequestEvent()` and `useRequestHeaders(['cookie'])`).
  - **Per-Request Isolated SSR Context Resolution**: Ambient SSR context is resolved dynamically per request (never captured or retained at constructor/setup time on `RequestProvider` or `ADataProvider` instances, preventing cross-request cookie/identity leaks on module-level singletons). Each resolution step (`contextResolver`, `useRequestEvent`, `useNuxtApp`, `__katlux_event`/`__h3_event`, AsyncLocalStorage `__katlux_get_event`, and `useRequestHeaders`) runs in its own isolated `try/catch` block so a throwing Nuxt composable never blocks AsyncLocalStorage fallback.
  - **Multi-Subscriber Abort Bridge**: Concurrent GET requests joining an in-flight deduplication promise register independent subscriber listeners. The underlying network request is only aborted when **all** active subscribers have aborted their signals.
  - **Offline Queue Binary Encryption**: When `encryption.enabled = true` and `encryption.encryptBinary = true`, binary payloads (`FormData`, `Blob`, `File`, `ArrayBuffer`) are encrypted into ciphertext envelopes before persistence into IndexedDB, and transparently decrypted on flush.
  - **SSR Cache & Tenant Isolation**: On SSR (`isServer`), when request context is uncontextualized (`!event`) and per-tenant encryption key ID is missing, shared server cache reads and writes are automatically bypassed to prevent cross-tenant data leaks. When inside a Nuxt SSR context, cookies are automatically forwarded on same-origin requests via `event` or `useRequestHeaders(['cookie'])`. A developer warning is logged only if relative same-origin requests lack both event context and Nuxt request headers to forward cookies.

### `RequestProviderRegistry`
Framework-agnostic static registry mapping active `RequestProvider` instances to tag arrays. When mutations complete (or offline queues flush), `RequestProviderRegistry` automatically triggers `refresh(true)` on all matching registered GET providers.

- **Static Methods**:
| Method | Params | Description |
| --- | --- | --- |
| `register(provider, tags)` | `RequestProvider, string[]` | Subscribes a provider instance to the specified tags |
| `unregister(provider)` | `RequestProvider` | Removes a provider instance from the registry |
| `notifyMutation(tags)` | `string[]` | Refreshes all GET providers registered under any of the specified tags (deduplicated) |
| `refreshByTag(tag)` | `string` | Refreshes all GET providers registered under the given tag |
| `getEntries()` | None | Returns all active `{ provider, tags }` registry entries |
| `clear()` | None | Clears all registered providers |
