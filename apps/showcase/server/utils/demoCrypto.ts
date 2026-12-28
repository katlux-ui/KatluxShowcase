/**
 * Server-Only Public Sandbox Demo Cryptographic Utilities (Nitro Server Utils)
 *
 * Isolated strictly to `apps/showcase/server/utils/` so sandbox fixture keys are only bundled
 * into the Nitro server runtime and NEVER into client JS bundles or SSR HTML payloads.
 *
 * Security boundary:
 * - `DEMO_SERVER_PASSPHRASE` and `DEMO_HMAC_KEY` are read from environment variables
 *   (`KATLUX_DEMO_PASSPHRASE` and `KATLUX_DEMO_HMAC_KEY`). When unset, runtime-ephemeral
 *   random hex values are generated per process so no static secret is committed in source.
 * - Session tokens (`katlux_demo_session`) are generated per session with random 128-bit IDs,
 *   expiration timestamps, and HMAC-SHA256 signatures backed by a runtime-ephemeral 256-bit secret.
 */
function generateEphemeralHex(byteLength: number): string {
	const bytes = new Uint8Array(byteLength)
	globalThis.crypto.getRandomValues(bytes)
	return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

let _demoServerPassphrase: string | null = null
let _demoHmacKey: string | null = null

/**
 * Lazily resolves the runtime server passphrase (`DEMO_SERVER_PASSPHRASE`) from
 * `KATLUX_DEMO_PASSPHRASE` or generates a runtime-ephemeral 24-byte hex value on first
 * request-time access. Deferring `crypto.getRandomValues` out of global scope is required
 * by edge runtimes such as Cloudflare Workers.
 */
export function getDemoServerPassphrase(): string {
	if (!_demoServerPassphrase) {
		const envVal = typeof process !== 'undefined' ? process.env?.KATLUX_DEMO_PASSPHRASE : undefined
		_demoServerPassphrase = envVal || generateEphemeralHex(24)
	}
	return _demoServerPassphrase
}

/**
 * Lazily resolves the runtime blind-index HMAC key (`DEMO_HMAC_KEY`) from
 * `KATLUX_DEMO_HMAC_KEY` or generates a runtime-ephemeral 24-byte hex value on first
 * request-time access. Deferring `crypto.getRandomValues` out of global scope is required
 * by edge runtimes such as Cloudflare Workers.
 */
export function getDemoHmacKey(): string {
	if (!_demoHmacKey) {
		const envVal = typeof process !== 'undefined' ? process.env?.KATLUX_DEMO_HMAC_KEY : undefined
		_demoHmacKey = envVal || generateEphemeralHex(24)
	}
	return _demoHmacKey
}
export const DEMO_SESSION_COOKIE_NAME = 'katlux_demo_session'
export const DEMO_SESSION_TTL_MS = 60 * 60 * 1000

const SESSION_ID_HEX_RE = /^[0-9a-f]{32}$/
const EXPIRES_AT_RE = /^\d+$/
const SIGNATURE_HEX_RE = /^[0-9a-f]{64}$/
const textEncoder = new TextEncoder()

let _runtimeSigningKeyPromise: Promise<CryptoKey> | null = null

function toHex(bytes: Uint8Array): string {
	return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
	if (hex.length % 2 !== 0) return null
	const buffer = new ArrayBuffer(hex.length / 2)
	const out = new Uint8Array(buffer)
	for (let i = 0; i < out.length; i++) {
		const byte = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
		if (Number.isNaN(byte)) return null
		out[i] = byte
	}
	return out
}

function encodeUtf8(value: string): Uint8Array<ArrayBuffer> {
	const encoded = textEncoder.encode(value)
	const buffer = new ArrayBuffer(encoded.byteLength)
	const copy = new Uint8Array(buffer)
	copy.set(encoded)
	return copy
}

function getRuntimeSigningKey(): Promise<CryptoKey> {
	if (!_runtimeSigningKeyPromise) {
		const secretBuffer = new ArrayBuffer(32)
		const secretBytes = new Uint8Array(secretBuffer)
		globalThis.crypto.getRandomValues(secretBytes)
		_runtimeSigningKeyPromise = globalThis.crypto.subtle.importKey(
			'raw',
			secretBuffer,
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign', 'verify']
		)
	}
	return _runtimeSigningKeyPromise
}

/**
 * Clears the in-memory runtime-ephemeral HMAC signing key (used for key-rotation tests).
 */
export function resetRuntimeDemoSessionSecret(): void {
	_runtimeSigningKeyPromise = null
}

/**
 * Returns the public sandbox fixture key bundle for `/api/encryptedDataList`.
 * Explicitly marks `ephemeral: false` so callers never mistake static fixture keys
 * for authenticated ephemeral key exchange.
 */
export function getSandboxDemoKeyBundle() {
	return {
		key: getDemoServerPassphrase(),
		hmacKey: getDemoHmacKey(),
		mode: 'public-sandbox-fixture' as const,
		ephemeral: false as const,
	}
}

/**
 * Issues a per-session, runtime-ephemeral HMAC-SHA256 signed session token.
 * Format: `<32-hex-session-id>.<expires-at-ms>.<64-hex-hmac-sha256>`
 */
export async function issueDemoSessionToken(ttlMs: number = DEMO_SESSION_TTL_MS): Promise<string> {
	const idBytes = new Uint8Array(16)
	globalThis.crypto.getRandomValues(idBytes)
	const sessionId = toHex(idBytes)
	const normalizedTtl = Number.isFinite(ttlMs) ? Math.floor(ttlMs) : DEMO_SESSION_TTL_MS
	const expiresAt = Date.now() + normalizedTtl
	const payload = `${sessionId}.${expiresAt}`
	const signingKey = await getRuntimeSigningKey()
	const sigBuffer = await globalThis.crypto.subtle.sign('HMAC', signingKey, encodeUtf8(payload))
	const signature = toHex(new Uint8Array(sigBuffer))
	return `${payload}.${signature}`
}

/**
 * Verifies that a session token has a valid structure, has not expired,
 * and carries a valid HMAC-SHA256 signature under the runtime-ephemeral key.
 */
export async function verifyDemoSessionToken(token: unknown, nowMs: number = Date.now()): Promise<boolean> {
	if (typeof token !== 'string' || token.length === 0 || token.length > 256) {
		return false
	}
	const parts = token.split('.')
	if (parts.length !== 3) {
		return false
	}
	const [sessionId, expiresAtStr, sigHex] = parts
	if (!SESSION_ID_HEX_RE.test(sessionId) || !EXPIRES_AT_RE.test(expiresAtStr) || !SIGNATURE_HEX_RE.test(sigHex)) {
		return false
	}
	const expiresAt = Number(expiresAtStr)
	if (!Number.isSafeInteger(expiresAt) || expiresAt <= nowMs) {
		return false
	}
	const sigBytes = fromHex(sigHex)
	if (!sigBytes) {
		return false
	}
	try {
		const signingKey = await getRuntimeSigningKey()
		const payloadBytes = encodeUtf8(`${sessionId}.${expiresAtStr}`)
		return await globalThis.crypto.subtle.verify('HMAC', signingKey, sigBytes, payloadBytes)
	} catch {
		return false
	}
}

