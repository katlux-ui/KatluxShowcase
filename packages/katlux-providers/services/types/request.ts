import type { H3Event } from 'h3'
import type { ECacheStrategy } from './cache'
import type { IProviderEncryptionOptions } from '../EncryptionProvider/types'
import type { RequestProvider } from '../RequestProvider/RequestProvider'

/**
 * Server request event contract. Compatible with H3Event (Nuxt 3 / Nitro),
 * Node.js HTTP incoming messages, and mock/custom server context stubs.
 */
export type TServerRequestEvent =
	| H3Event
	| {
			headers?: Headers | Record<string, string | string[] | undefined> | { get?(name: string): string | null | undefined }
			node?: { req?: unknown; res?: unknown }
			context?: Record<string, unknown>
			[key: string]: unknown
	  }

export interface IRequestOptions {
	method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
	body?: unknown
	headers?: Record<string, string>
	cacheStrategy?: ECacheStrategy
	lifetime?: number // milliseconds
	key?: string // Unique key for caching, required if cacheStrategy is used
	cacheKey?: string // context/namespace key for shared cache storage
	query?: Record<string, unknown>
	deduplicate?: boolean
	context?: Record<string, unknown>
	/** Active SSR request event (e.g. H3Event from useRequestEvent() or Nitro event handler) */
	event?: TServerRequestEvent
	disableCache?: boolean
	// Offline queue options
	queue?: boolean      // If true, enqueue this request instead of sending immediately
	queueLabel?: string  // Human-readable label for queue UI: "Saving Invoice #1024"
	label?: string
	tags?: string[]
	signal?: AbortSignal
	_generation?: number
	/** When true, marks a background/side-channel fetch: does not update lastUrl/lastOptions or fire onDataReceived. */
	sideChannel?: boolean
	encryption?: IProviderEncryptionOptions
	/** If true, returns raw response without decrypting, useful for DataProvider lazy page-level decryption */
	skipDecryption?: boolean
	/**
	 * Marks a non-GET request (such as a `POST` JSON-body search query) as an idempotent read query.
	 * Enables caching, in-flight deduplication, `lastUrl`/`lastOptions` tracking for `refresh()`,
	 * `onDataReceived` emission, and bypasses mutation queue/notification and outer request-body wrapping.
	 */
	isQuery?: boolean
	credentials?: RequestCredentials
}

/** Queue persistence backend with automatic fallback: IndexedDB → LocalStorage → Memory */
export enum EQueueStorage {
	Memory       = 'Memory',
	LocalStorage = 'LocalStorage',
	IndexedDB    = 'IndexedDB'
}

/** Status of an item currently in the pending queue */
export type TQueueItemStatus = 'pending' | 'flushing'

/** A single mutation operation waiting to be sent */
export interface IQueuedOperation {
	id: string                     // Stable UUID — used for flushOne / discard / reorder
	url: string
	method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'
	options: IRequestOptions       // Full request options (body, headers, query, etc.)
	tags: string[]                 // Registry tags for post-flush refresh
	label?: string                 // Human-readable: "Saving Invoice #1024"
	createdAt: number              // Unix timestamp ms
	flushAttempts: number          // How many flush runs this item has survived (for UI display)
	status: TQueueItemStatus
}

/** An operation that failed permanently and was moved to the dead-letter store */
export interface IDeadLetterItem extends IQueuedOperation {
	failedAt: number               // Unix timestamp ms
	lastError: string              // Error message or HTTP status description
	httpStatus?: number            // HTTP status code if available (undefined for network errors)
}

/** Options for flush operations */
export interface IFlushOptions {
	tag?: string                   // Only flush items whose tags include this value
}

export interface IQueuedRequest {
	url: string
	options?: IRequestOptions
	instance: RequestProvider
	context?: unknown
	resolve?: (value: unknown) => void
	reject?: (error: Error) => void
}

export interface InFlightSubscriber {
	id: number
	signal?: AbortSignal
	cleanup?: () => void
	resolve: (val: unknown) => void
	reject: (err: unknown) => void
}

export interface IRequestHeaderBag {
	get?: (name: string) => string | null | undefined
	cookie?: string
	Cookie?: string
	host?: string
	Host?: string
}

export interface IRequestEventLike {
	headers?: IRequestHeaderBag
	node?: { req?: { headers?: Record<string, string | string[] | undefined> }; res?: unknown }
	req?: { headers?: Record<string, string | string[] | undefined> }
	context?: Record<string, unknown> & {
		user?: unknown
		auth?: unknown
		tenant?: unknown
		tenantId?: unknown
	}
}

export interface IRequestContextLike {
	event?: IRequestEventLike | TServerRequestEvent
	ssrContext?: { event?: IRequestEventLike | TServerRequestEvent; payload?: { data?: Record<string, unknown> } }
	payload?: { data?: Record<string, unknown> }
	node?: { req?: { headers?: Record<string, string | string[] | undefined> }; res?: unknown }
	req?: { headers?: Record<string, string | string[] | undefined> }
	headers?: IRequestHeaderBag
	isServer?: boolean
	ssr?: boolean
	user?: unknown
	auth?: unknown
	tenant?: unknown
	tenantId?: unknown
	[key: string]: unknown
}

export interface INodeCryptoLike {
	createHash?: (alg: string) => { update: (str: string) => { digest: (enc: 'hex') => string } }
}

export type TAmbientGlobals = typeof globalThis & {
	__non_webpack_require__?: (id: string) => INodeCryptoLike | undefined
	useRequestHeaders?: (fields: string[]) => Record<string, string> | undefined
	useRequestEvent?: () => IRequestEventLike | TServerRequestEvent | undefined
	useNuxtApp?: () => { ssrContext?: { event?: IRequestEventLike | TServerRequestEvent } } | undefined
	__katlux_event?: IRequestEventLike | TServerRequestEvent
	__h3_event?: IRequestEventLike | TServerRequestEvent
	__katlux_get_event?: () => IRequestEventLike | TServerRequestEvent | undefined
}

export interface InFlightBridge {
	controller: AbortController
	subscribers: Map<number, InFlightSubscriber>
	nextId: number
}
