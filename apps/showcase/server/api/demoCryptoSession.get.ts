import { defineEventHandler } from 'h3'
import { DEMO_SERVER_PASSPHRASE } from '../utils/demoCrypto'

/**
 * Ephemeral session key handshake endpoint for the `/api/encryptedDataList` showcase demo.
 *
 * (BUG-115) Keeps `DEMO_SERVER_PASSPHRASE` out of client-side JS bundles and SSR HTML payloads.
 * Client pages fetch this key strictly after mount (`onMounted`).
 */
export default defineEventHandler(() => {
	return {
		key: DEMO_SERVER_PASSPHRASE,
	}
})

