import type { IRequestOptions, InFlightBridge, InFlightSubscriber } from '../../types'
import type { IProviderEncryptionOptions, IEncryptionProvider, IEncryptionContext } from '../../EncryptionProvider/types'
import type { ACacheProvider } from '../../CacheProvider/ACacheProvider'
import { CApplicationCache } from '../../CacheProvider/CApplicationCache'
import { CMemoryCache } from '../../CacheProvider/CMemoryCache'
import { ECacheStrategy } from '../../types'
import { serializeQueueBody, resolveFullRequestUrl } from './queueSerializationHelpers'
import { buildRequestEncryptionContext, isBinaryOrFormPayload, isPayloadEncrypted } from './requestIdentityHelpers'

/**
 * Attaches an `AbortSignal` listener to a deduplicated in-flight subscriber, aborting the
 * shared controller only if all subscribers abort.
 */
export function attachInFlightAbortListener(
	signal: AbortSignal | undefined,
	bridge: InFlightBridge,
	bridgeMap: Map<string, InFlightBridge>,
	inFlightMap: Map<string, Promise<unknown>>,
	uniqueKey: string,
	subId: number,
	subscriber: InFlightSubscriber,
	reject: (reason?: unknown) => void
): void {
	if (!signal) return
	const onAbort = () => {
		bridge.subscribers.delete(subId)
		subscriber.cleanup?.()
		if (bridge.subscribers.size === 0) {
			if (bridgeMap.get(uniqueKey) === bridge) {
				inFlightMap.delete(uniqueKey)
				bridgeMap.delete(uniqueKey)
			}
			bridge.controller.abort()
		}
		reject(new DOMException('The operation was aborted', 'AbortError'))
	}
	signal.addEventListener('abort', onAbort, { once: true })
	subscriber.cleanup = () => signal.removeEventListener('abort', onAbort)
}

/**
 * Verifies that a payload is genuinely a top-level encrypted envelope (not plaintext or
 * a partially field-encrypted record) before wrapping/queuing or replaying binary data.
 */
export function isEncryptedBinaryEnvelope(provider: IEncryptionProvider, payload: unknown): boolean {
	if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
		return false
	}
	const env = payload as Record<string, unknown>
	if (env.__encrypted !== true || typeof env.ciphertext !== 'string' || env.ciphertext.length === 0) {
		return false
	}
	if (env.iv !== undefined && (typeof env.iv !== 'string' || env.iv.length === 0)) {
		return false
	}
	if (typeof provider.isEncrypted === 'function') {
		return provider.isEncrypted(payload)
	}
	return true
}

/**
 * Encrypts an offline-queued mutation body (including optional binary/FormData serialization).
 */
export async function prepareEncryptedQueuedBody(
	url: string,
	method: string,
	query: unknown,
	rawBody: unknown,
	encOptions: IProviderEncryptionOptions,
	getCipherProvider: (opts: IProviderEncryptionOptions) => IEncryptionProvider
): Promise<unknown> {
	if (!encOptions.enabled || rawBody === undefined || rawBody === null) {
		return rawBody
	}
	const cipherProvider = getCipherProvider(encOptions)
	const isServer = typeof window === 'undefined'
	const effectiveUrl = resolveFullRequestUrl(url, query)

	if (isBinaryOrFormPayload(rawBody, true)) {
		if (!encOptions.encryptBinary) {
			return rawBody
		}
		const serialized = await serializeQueueBody(rawBody)
		const binaryContext: IEncryptionContext = buildRequestEncryptionContext(encOptions, effectiveUrl, method, isServer)
		delete binaryContext.fields
		delete binaryContext.unencryptedFields
		delete binaryContext.aadFields
		binaryContext.valueEncryption = false
		const encryptedPayload = await cipherProvider.encrypt(
			serialized,
			binaryContext
		)
		if (!isEncryptedBinaryEnvelope(cipherProvider, encryptedPayload)) {
			throw new Error(
				'[RequestProvider] ERR_BINARY_ENCRYPTION_FAILED: encryptBinary requires a valid encrypted envelope ' +
				'before queuing binary payloads, but the cipher provider returned an unencrypted or invalid payload.'
			)
		}
		const kid = encOptions.kid || encOptions.keyId || encOptions.activeKid
		let resolvedAad: string | undefined
		if (typeof encOptions.aad === 'string') {
			resolvedAad = encOptions.aad
		} else if (encOptions.aad instanceof Uint8Array || encOptions.aad instanceof ArrayBuffer) {
			resolvedAad = new TextDecoder().decode(encOptions.aad)
		} else if (typeof encOptions.aad === 'function') {
			try {
				const res = encOptions.aad(undefined, '')
				if (typeof res === 'string') resolvedAad = res
			} catch { /* fall back to baseAad when dynamic aad resolver throws without a request */ }
		}
		if (resolvedAad === undefined && encOptions.baseAad) {
			resolvedAad = encOptions.baseAad
		}
		return {
			__katlux_encrypted_binary_payload: true,
			payload: encryptedPayload,
			...(kid ? { kid } : {}),
			...(encOptions.bindRequestContextAad !== undefined ? { bindRequestContextAad: encOptions.bindRequestContextAad } : {}),
			...(encOptions.aadStripQueryParams ? { aadStripQueryParams: encOptions.aadStripQueryParams } : {}),
			...(resolvedAad ? { aad: resolvedAad } : {}),
			...(encOptions.algorithm ? { algorithm: encOptions.algorithm } : {})
		}
	}

	return cipherProvider.encrypt(
		rawBody,
		buildRequestEncryptionContext(encOptions, effectiveUrl, method, isServer)
	)
}

/**
 * Unwraps outer cache-at-rest and inner transport/field ciphertexts when configured and safe.
 */
export async function decryptResponsePayloadIfNeeded<T = unknown>(
	data: unknown,
	encOptions: IProviderEncryptionOptions | undefined,
	skipDecryption: boolean,
	url: string,
	requestMethod: string,
	isServer: boolean,
	query: unknown,
	getCipherProvider: (opts: IProviderEncryptionOptions) => IEncryptionProvider
): Promise<T> {
	if (!encOptions?.enabled || data === undefined || data === null) {
		return data as T
	}
	const decryptOnSSR = encOptions.decryptOnSSR ?? false
	if (isServer && !decryptOnSSR) {
		return data as T
	}
	const cipherProvider = getCipherProvider(encOptions)
	let result: unknown = data
	const effectiveUrl = resolveFullRequestUrl(url, query)

	const record = result && typeof result === 'object' ? (result as Record<string, unknown>) : null
	const isEnvelope = Boolean(
		record &&
		(record.__encrypted === true || (typeof cipherProvider.isEncrypted === 'function' && cipherProvider.isEncrypted(result)))
	)

	if (isEnvelope) {
		result = await cipherProvider.decrypt(
			result,
			buildRequestEncryptionContext(encOptions, effectiveUrl, requestMethod, isServer)
		)
	}

	if (skipDecryption) {
		return result as T
	}

	if (
		isPayloadEncrypted(cipherProvider, result) ||
		(encOptions.fields && encOptions.fields.length > 0 && result && typeof result === 'object') ||
		(encOptions.strict === true && !isEnvelope)
	) {
		result = await cipherProvider.decrypt(
			result,
			buildRequestEncryptionContext(encOptions, effectiveUrl, requestMethod, isServer)
		)
	}

	return result as T
}

/**
 * Determines cache eligibility for GET and idempotent POST query requests based on auth cookies and SSR isolation guarantees.
 */
export function evaluateCacheEligibility(params: {
	provider: ACacheProvider | null
	cacheStrategy?: ECacheStrategy
	cacheLifetime: number | null
	isGetRequest: boolean
	isQuery?: boolean
	disableCache?: boolean
	isServer: boolean
	event: unknown
	encOptions?: IProviderEncryptionOptions
	serverHeaders: Record<string, string>
	headers?: IRequestOptions['headers']
}): { canReadFromCache: boolean; canWriteToCache: boolean } {
	const {
		provider,
		cacheStrategy,
		cacheLifetime,
		isGetRequest,
		isQuery,
		disableCache,
		isServer,
		event,
		encOptions,
		serverHeaders,
		headers
	} = params
	const isCacheableMethod = isGetRequest || Boolean(isQuery)
	const headerRecord = headers as Record<string, string | undefined> | undefined
	const hasCookieOrAuth = !!(serverHeaders as Record<string, string | undefined>).cookie ||
		!!headerRecord?.cookie ||
		!!headerRecord?.Cookie ||
		!!headerRecord?.authorization ||
		!!headerRecord?.Authorization

	const isAppCache = provider instanceof CApplicationCache ||
		provider?.constructor?.name === 'CApplicationCache' ||
		cacheStrategy === ECacheStrategy.Application

	const isServerMemoryCache = (typeof window === 'undefined') && (
		provider instanceof CMemoryCache ||
		provider?.constructor?.name === 'CMemoryCache' ||
		cacheStrategy === ECacheStrategy.Memory
	)

	const hasExplicitTenantKeyId = Boolean(encOptions?.keyId || encOptions?.kid || encOptions?.activeKid)
	const isUncontextualizedServer = isServer && !event && !hasExplicitTenantKeyId
	const isSharedAuthBlocked = (isAppCache || isServerMemoryCache) && hasCookieOrAuth

	return {
		canReadFromCache: Boolean(provider && isCacheableMethod && !disableCache && !isUncontextualizedServer && !isSharedAuthBlocked),
		canWriteToCache: Boolean(provider && cacheLifetime && isCacheableMethod && !isUncontextualizedServer && !isSharedAuthBlocked)
	}
}

/**
 * Encrypts response payloads into full cache-at-rest envelopes before persisting into browser storage.
 */
export async function prepareDataForCacheWrite(
	responseData: unknown,
	encOptions: IProviderEncryptionOptions | undefined,
	url: string,
	query: unknown,
	requestMethod: string,
	isServer: boolean,
	getCipherProvider: (opts: IProviderEncryptionOptions) => IEncryptionProvider
): Promise<unknown> {
	if (!encOptions?.enabled) return responseData
	const isFullEnvelope = responseData && typeof responseData === 'object' && (responseData as Record<string, unknown>).__encrypted === true
	if (isFullEnvelope) return responseData
	const cipherProvider = getCipherProvider(encOptions)
	const effectiveUrl = resolveFullRequestUrl(url, query)
	const cacheContext: IEncryptionContext = {
		...buildRequestEncryptionContext(encOptions, effectiveUrl, requestMethod, isServer),
		fields: undefined,
		valueEncryption: false
	}
	return cipherProvider.encrypt(responseData, cacheContext)
}

