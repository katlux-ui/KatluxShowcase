/**
 * Shared cryptographic utilities for Web Crypto API access and random byte generation.
 * Internal module for Katlux Encryption Providers.
 */

/**
 * Resolves the SubtleCrypto instance from globalThis.
 * Throws a descriptive error if Web Crypto API is unavailable.
 */
export function getSubtleCrypto(): SubtleCrypto {
	if (globalThis?.crypto?.subtle) return globalThis.crypto.subtle
	const isInsecureContext = typeof window !== 'undefined' && (window as any).isSecureContext === false
	const reason = isInsecureContext
		? 'The application is running in an insecure context (HTTP). Web Crypto API requires HTTPS or localhost.'
		: 'Requires Node.js 18+, Chrome 84+, Firefox 96+, or Safari 15+ in a secure context (HTTPS).'
	throw new Error(`[CryptoUtils] Web Crypto API (crypto.subtle) is unavailable. ${reason}`)
}

/**
 * Fills a typed array with cryptographically secure random values using crypto.getRandomValues.
 */
export function getRandomValues(array: Uint8Array): Uint8Array {
	if (globalThis?.crypto?.getRandomValues) return globalThis.crypto.getRandomValues(array)
	throw new Error(
		'[CryptoUtils] crypto.getRandomValues is unavailable. ' +
		'Requires Node.js 18+ or a modern browser.'
	)
}

export const textEncoder = new TextEncoder()
export const textDecoder = new TextDecoder()

/**
 * Resolves an HKDF info / context parameter into a Uint8Array.
 * Safely preserves raw binary buffers (Uint8Array, ArrayBuffer) without string coercion.
 */
export function resolveInfoBytes(info?: string | Uint8Array | ArrayBuffer, fallback: string = ''): Uint8Array {
	if (!info) return textEncoder.encode(fallback)
	if (ArrayBuffer.isView(info)) {
		return new Uint8Array(info.buffer.slice(info.byteOffset, info.byteOffset + info.byteLength))
	}
	if (info instanceof ArrayBuffer) {
		return new Uint8Array(info.slice(0))
	}
	return textEncoder.encode(String(info))
}

/**
 * Safely assigns a property to a target object, preventing prototype pollution attacks
 * via __proto__, constructor, or prototype manipulation.
 */
export function safeSetProperty(target: Record<string, any>, key: string, value: any): void {
	if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
		Object.defineProperty(target, key, {
			value,
			writable: true,
			enumerable: true,
			configurable: true
		})
		return
	}
	target[key] = value
}

/**
 * Converts an ArrayBuffer or Uint8Array into a Base64-encoded string.
 */
export function toBase64(buffer: ArrayBuffer | Uint8Array): string {
	const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
	if (typeof Buffer !== 'undefined') {
		return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64')
	}
	const CHUNK_SIZE = 0x2000 // 8KB safe chunking for high performance and stack safety
	let binary = ''
	for (let i = 0; i < bytes.byteLength; i += CHUNK_SIZE) {
		const chunk = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.byteLength))
		binary += String.fromCharCode.apply(null, chunk as any)
	}
	return btoa(binary)
}

let objKeyCounter = 0
const objKeyMap = new WeakMap<object, string>()

/**
 * Returns a collision-free string identifier for a key provider or fallback key.
 * Uses a WeakMap for functions and objects to prevent cross-tenant cache collisions
 * and avoid memory leaks.
 */
export function getKeyIdentifier(keyProvider?: any, defaultKey?: any): string {
	const target = keyProvider ?? defaultKey
	if (typeof target === 'string') {
		return target
	}
	if (target instanceof Uint8Array || target instanceof ArrayBuffer) {
		return toBase64(target)
	}
	if (typeof target === 'function' || (typeof target === 'object' && target !== null)) {
		let id = objKeyMap.get(target)
		if (!id) {
			id = `__ref_${++objKeyCounter}__`
			objKeyMap.set(target, id)
		}
		return id
	}
	return '__default__'
}
