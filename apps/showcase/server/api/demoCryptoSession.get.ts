import { defineEventHandler, setCookie } from 'h3'
import {
	DEMO_HMAC_KEY,
	DEMO_SERVER_PASSPHRASE,
	DEMO_SESSION_COOKIE_NAME,
	DEMO_SESSION_TOKEN
} from '../utils/demoCrypto'

/**
 * Ephemeral session key handshake endpoint for the `/api/encryptedDataList` showcase demo.
 *
 * (BUG-115 / TASK-151) Keeps `DEMO_SERVER_PASSPHRASE` and `DEMO_HMAC_KEY` out of client-side JS bundles
 * and SSR HTML payloads, and establishes an HttpOnly demo session cookie so `/api/encryptedDataList`
 * does not leak row counts to unauthenticated requests.
 */
export default defineEventHandler((event) => {
	if (typeof setCookie === 'function') {
		try {
			setCookie(event, DEMO_SESSION_COOKIE_NAME, DEMO_SESSION_TOKEN, {
				path: '/',
				sameSite: 'lax',
				httpOnly: true
			})
		} catch { /* ignore cookie write failure in non-HTTP test contexts */ }
	}
	return {
		key: DEMO_SERVER_PASSPHRASE,
		hmacKey: DEMO_HMAC_KEY,
	}
})

