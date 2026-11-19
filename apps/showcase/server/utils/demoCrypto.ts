/**
 * Server-Only Demo Cryptographic Constants (Nitro Server Utils)
 *
 * (BUG-115) Isolated strictly to `apps/showcase/server/utils/` so these constants
 * are only ever bundled into the Nitro server runtime and NEVER into client JS bundles
 * or SSR HTML payloads.
 */
export const DEMO_SERVER_PASSPHRASE = 'katlux-demo-aes-256-secret-passphrase'
export const DEMO_HMAC_KEY = 'katlux-demo-hmac-blind-index-key-32ch'

