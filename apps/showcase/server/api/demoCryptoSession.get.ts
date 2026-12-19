import { defineEventHandler, setCookie, setResponseHeader } from 'h3'
import {
	DEMO_SESSION_COOKIE_NAME,
	DEMO_SESSION_TTL_MS,
	getSandboxDemoKeyBundle,
	issueDemoSessionToken
} from '../utils/demoCrypto'

/**
 * Public sandbox fixture key-delivery and session-cookie endpoint for `/api/encryptedDataList`.
 *
 * Security boundary:
 * - Issues a unique, per-session HMAC-SHA256 signed `HttpOnly` session cookie (`katlux_demo_session`)
 *   backed by a runtime-ephemeral 256-bit secret so `/api/encryptedDataList` does not expose `rowCount`
 *   to unauthenticated or forged requests.
 * - Returns the public sandbox fixture keys matching the cached runtime-encrypted sandbox dataset in
 *   `encryptedDatatableFixture.ts`, keeping those literals out of client JS bundles and SSR HTML.
 * - This is an unauthenticated public showcase demo endpoint — NOT an authenticated ephemeral
 *   key exchange. Production apps must authenticate users and provision keys via KMS or key agreement.
 */
export default defineEventHandler(async (event) => {
	const sessionToken = await issueDemoSessionToken()
	if (typeof setCookie === 'function') {
		try {
			setCookie(event, DEMO_SESSION_COOKIE_NAME, sessionToken, {
				path: '/',
				sameSite: 'lax',
				httpOnly: true,
				maxAge: Math.floor(DEMO_SESSION_TTL_MS / 1000)
			})
		} catch { /* ignore cookie write failure in non-HTTP test contexts */ }
	}
	if (typeof setResponseHeader === 'function') {
		try {
			setResponseHeader(event, 'Cache-Control', 'no-store')
		} catch { /* ignore header write failure in non-HTTP test contexts */ }
	}
	return getSandboxDemoKeyBundle()
})

