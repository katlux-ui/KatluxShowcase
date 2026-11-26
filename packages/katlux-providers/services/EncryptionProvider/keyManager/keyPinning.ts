import type {
	IKeyPin,
	IKeyPinningStore,
	IKeyResetAttestation,
	ISignedKeyResetAttestation,
	IKeyPinChangeEvent,
	TTrustedAuthorities,
	IVerifyAndPinOptions,
	IVerifyAndPinResult
} from '../types'
import { getSubtleCrypto, lookupKeyringEntry } from '../cryptoUtils'
import { getKeyFingerprint, sign, verify } from './keySignatures'

/**
 * Helper to resolve a CryptoKey from a TTrustedAuthorities structure matching a given authorityFingerprint.
 */
export async function resolveAuthorityCryptoKey(
	trustedAuthorities: TTrustedAuthorities,
	authorityFingerprint: string
): Promise<CryptoKey | null> {
	if (!trustedAuthorities || !authorityFingerprint) return null

	// Map lookup
	if (trustedAuthorities instanceof Map) {
		if (trustedAuthorities.has(authorityFingerprint)) {
			const val = trustedAuthorities.get(authorityFingerprint)
			if (val && typeof val === 'object') return val
		}
		for (const [keyFp, key] of trustedAuthorities.entries()) {
			if (keyFp === authorityFingerprint && key) return key
			if (key && typeof key === 'object') {
				try {
					const fp = await getKeyFingerprint(key)
					if (fp === authorityFingerprint) return key
				} catch {
					// ignore
				}
			}
		}
		return null
	}

	// Array lookup
	if (Array.isArray(trustedAuthorities)) {
		for (const item of trustedAuthorities) {
			if (!item) continue
			if (typeof item === 'object' && 'key' in item && (item as any).key) {
				if ((item as any).fingerprint === authorityFingerprint) {
					return (item as any).key
				}
				try {
					const fp = await getKeyFingerprint((item as any).key)
					if (fp === authorityFingerprint) return (item as any).key
				} catch {
					// ignore
				}
			} else if (typeof item === 'object') {
				try {
					const fp = await getKeyFingerprint(item as CryptoKey)
					if (fp === authorityFingerprint) return item as CryptoKey
				} catch {
					// ignore
				}
			}
		}
		return null
	}

	// Plain Record/Object lookup
	if (typeof trustedAuthorities === 'object') {
		const record = trustedAuthorities as Record<string, CryptoKey>
		const directMatch = lookupKeyringEntry(record, authorityFingerprint)
		if (directMatch) {
			return directMatch
		}
		for (const [keyFp, key] of Object.entries(record)) {
			if (keyFp === authorityFingerprint && key) return key
			if (key && typeof key === 'object') {
				try {
					const fp = await getKeyFingerprint(key)
					if (fp === authorityFingerprint) return key
				} catch {
					// ignore
				}
			}
		}
	}

	return null
}

/**
 * Signs a key-reset attestation using an authority ECDSA P-256 private key.
 *
 * Used by trusted recovery authorities or administrators to certify that
 * an entity's pinned public key was legitimately superseded.
 */
export async function signKeyResetAttestation(
	attestation: {
		version?: 1
		entityId: string
		oldFingerprint: string
		newFingerprint: string
		sequence: number
		issuedAt?: number
		expiresAt: number
		authorityFingerprint?: string
		reason?: string
	},
	authorityPrivateKey: CryptoKey,
	authorityPublicKey?: CryptoKey
): Promise<ISignedKeyResetAttestation> {
	if (!attestation || typeof attestation !== 'object') {
		throw new Error('[CKeyManager] signKeyResetAttestation requires a valid attestation object.')
	}
	if (!attestation.entityId || typeof attestation.entityId !== 'string') {
		throw new Error('[CKeyManager] signKeyResetAttestation requires a non-empty entityId.')
	}
	if (!attestation.oldFingerprint || typeof attestation.oldFingerprint !== 'string') {
		throw new Error('[CKeyManager] signKeyResetAttestation requires a non-empty oldFingerprint.')
	}
	if (!attestation.newFingerprint || typeof attestation.newFingerprint !== 'string') {
		throw new Error('[CKeyManager] signKeyResetAttestation requires a non-empty newFingerprint.')
	}
	if (
		typeof attestation.sequence !== 'number' ||
		!Number.isInteger(attestation.sequence) ||
		attestation.sequence <= 0
	) {
		throw new Error('[CKeyManager] signKeyResetAttestation requires a positive integer sequence.')
	}
	if (typeof attestation.expiresAt !== 'number' || Number.isNaN(attestation.expiresAt)) {
		throw new Error('[CKeyManager] signKeyResetAttestation requires a valid expiresAt timestamp.')
	}
	if (attestation.version !== undefined && attestation.version !== 1) {
		throw new Error('[CKeyManager] signKeyResetAttestation requires version: 1.')
	}

	let authorityFingerprint: string
	if (authorityPublicKey) {
		authorityFingerprint = await getKeyFingerprint(authorityPublicKey)
		if (
			attestation.authorityFingerprint &&
			attestation.authorityFingerprint !== authorityFingerprint
		) {
			throw new Error(
				`[CKeyManager] Provided authorityFingerprint "${attestation.authorityFingerprint}" does not match authorityPublicKey fingerprint "${authorityFingerprint}".`
			)
		}
	} else if (attestation.authorityFingerprint) {
		authorityFingerprint = attestation.authorityFingerprint
	} else {
		// Derive public key from extractable private key
		const subtle = getSubtleCrypto()
		try {
			const jwk = await subtle.exportKey('jwk', authorityPrivateKey)
			const pubJwk: JsonWebKey = {
				kty: jwk.kty,
				crv: jwk.crv,
				x: jwk.x,
				y: jwk.y,
				ext: true,
				key_ops: ['verify']
			}
			const pubKey = await subtle.importKey(
				'jwk',
				pubJwk,
				{ name: 'ECDSA', namedCurve: jwk.crv || 'P-256' },
				true,
				['verify']
			)
			authorityFingerprint = await getKeyFingerprint(pubKey)
		} catch {
			throw new Error(
				'[CKeyManager] signKeyResetAttestation requires authorityPublicKey when authorityPrivateKey is non-extractable.'
			)
		}
	}

	const fullAttestation: IKeyResetAttestation = {
		version: 1,
		entityId: attestation.entityId,
		oldFingerprint: attestation.oldFingerprint,
		newFingerprint: attestation.newFingerprint,
		sequence: attestation.sequence,
		issuedAt: attestation.issuedAt ?? Date.now(),
		expiresAt: attestation.expiresAt,
		authorityFingerprint,
		...(attestation.reason !== undefined ? { reason: attestation.reason } : {})
	}

	const signature = await sign(fullAttestation, authorityPrivateKey)

	return {
		attestation: fullAttestation,
		signature
	}
}

/**
 * Cryptographically verifies a signed key reset attestation against trusted authorities.
 * Validates schema version (strictly 1), authority signature, and time validity window.
 */
export async function verifyAttestation(
	signedAttestation: ISignedKeyResetAttestation,
	trustedAuthorities: TTrustedAuthorities,
	options?: {
		clockSkewMs?: number
		maxExpirationWindowMs?: number
		now?: number
	}
): Promise<IKeyResetAttestation> {
	if (!signedAttestation || !signedAttestation.attestation || !signedAttestation.signature) {
		throw new Error('[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Missing signed attestation or signature.')
	}

	const att = signedAttestation.attestation

	// Rule 0: Schema version check (strictly version 1)
	if (att.version !== 1) {
		throw new Error(
			`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Unsupported attestation version "${(att as any).version}". Expected version 1.`
		)
	}

	// Rule 1: Authority fingerprint must match trustedAuthorities and signature must verify
	const authorityKey = await resolveAuthorityCryptoKey(
		trustedAuthorities,
		att.authorityFingerprint
	)
	if (!authorityKey) {
		throw new Error(
			`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Untrusted authority fingerprint "${att.authorityFingerprint}". Not in trusted authorities list.`
		)
	}

	const sigValid = await verify(att, signedAttestation.signature, authorityKey)
	if (!sigValid) {
		throw new Error(
			`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Digital signature verification failed for authority "${att.authorityFingerprint}".`
		)
	}

	// Rule 2: Time window validation (issuedAt - clockSkew <= now <= expiresAt + clockSkew)
	const clockSkewMs = options?.clockSkewMs ?? 60_000
	const maxExpirationWindowMs = options?.maxExpirationWindowMs ?? 7 * 24 * 60 * 60 * 1000
	const now = options?.now ?? Date.now()

	if (typeof att.issuedAt !== 'number' || typeof att.expiresAt !== 'number') {
		throw new Error(
			'[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation missing valid issuedAt or expiresAt timestamps.'
		)
	}
	if (now < att.issuedAt - clockSkewMs) {
		throw new Error(
			`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation is not yet valid. Issued at ${att.issuedAt}, current time ${now} (clock skew tolerance ${clockSkewMs}ms).`
		)
	}
	if (now > att.expiresAt + clockSkewMs) {
		throw new Error(
			`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation has expired. Expired at ${att.expiresAt}, current time ${now} (clock skew tolerance ${clockSkewMs}ms).`
		)
	}
	if (
		maxExpirationWindowMs > 0 &&
		att.expiresAt - att.issuedAt > maxExpirationWindowMs + clockSkewMs
	) {
		throw new Error(
			`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation validity window (${att.expiresAt - att.issuedAt}ms) exceeds maximum allowable window (${maxExpirationWindowMs}ms).`
		)
	}

	return att
}

/**
 * Verifies an incoming public key against the Key Pinning Store (TOFU),
 * safely accepting legitimate key replacements accompanied by a valid signed reset attestation.
 *
 * Threat Model & Security Considerations:
 * - Protects against: Substituted public keys from a compromised or rogue key directory after first contact.
 * - Does not protect against: Initial contact substitution (TOFU attack), malicious JavaScript served by
 *   the same origin, or client-side storage tampering via XSS. Pinning is defense-in-depth.
 * - Authorities MUST be provisioned out-of-band (e.g. bundled app config), NEVER fetched dynamically from the key server.
 *
 * @param entityId - Peer or entity unique identifier
 * @param publicKey - Presented public key (CryptoKey, SPKI Uint8Array/ArrayBuffer, or PEM/Base64 string)
 * @param options - Pinning store, trusted authorities, and optional attestation resolver
 */
export async function verifyAndPinKey(
	entityId: string,
	publicKey: CryptoKey | Uint8Array | ArrayBuffer | string,
	options: IVerifyAndPinOptions
): Promise<IVerifyAndPinResult> {
	if (!entityId || typeof entityId !== 'string') {
		throw new Error('[CKeyManager] verifyAndPinKey requires a non-empty entityId string.')
	}
	if (!publicKey) {
		throw new Error('[CKeyManager] verifyAndPinKey requires a valid publicKey.')
	}
	if (!options?.store) {
		throw new Error('[CKeyManager] verifyAndPinKey requires options.store.')
	}
	if (!options?.trustedAuthorities) {
		throw new Error('[CKeyManager] verifyAndPinKey requires options.trustedAuthorities.')
	}

	const presentedFingerprint = await getKeyFingerprint(publicKey)
	const now = options.now ?? Date.now()
	const clockSkewMs = options.clockSkewMs ?? 5 * 60 * 1000 // default 5 minutes
	const maxExpirationWindowMs = options.maxExpirationWindowMs ?? 7 * 24 * 60 * 60 * 1000 // default 7 days

	const currentPin = await options.store.get(entityId)

	// ── Case 1: First contact (TOFU - Trust On First Use) ────────────────
	if (currentPin === null) {
		const nextPin: IKeyPin = {
			entityId,
			fingerprint: presentedFingerprint,
			pinnedAt: now,
			attestationSequence: 0
		}
		const won = await options.store.compareAndSet(entityId, null, nextPin)
		if (won) {
			if (options.onPinChange) {
				await options.onPinChange({
					entityId,
					previousFingerprint: null,
					newFingerprint: presentedFingerprint,
					sequence: 0,
					type: 'tofu',
					timestamp: now
				})
			}
			return {
				trusted: true,
				firstUse: true,
				fingerprint: presentedFingerprint
			}
		}

		// Concurrency race: another process established the pin concurrently
		const racedPin = await options.store.get(entityId)
		if (racedPin && racedPin.fingerprint === presentedFingerprint) {
			return {
				trusted: true,
				firstUse: false,
				fingerprint: presentedFingerprint
			}
		}
		throw new Error(
			`[CKeyManager] ERR_KEY_PINNING_MISMATCH: Concurrent key pin conflict for entity "${entityId}". Pinned "${racedPin?.fingerprint}", presented "${presentedFingerprint}".`
		)
	}

	// ── Case 2: Pinned key matches presented key ─────────────────────────
	if (currentPin.fingerprint === presentedFingerprint) {
		return {
			trusted: true,
			firstUse: false,
			fingerprint: presentedFingerprint
		}
	}

	// ── Case 3: Pinned key mismatch (Hard mismatch / Replacement) ────────
	if (!options.fetchAttestation) {
		throw new Error(
			`[CKeyManager] ERR_KEY_PINNING_MISMATCH: Key pin mismatch for entity "${entityId}". Current pin "${currentPin.fingerprint}", presented "${presentedFingerprint}". No attestation resolver provided.`
		)
	}

	const signedAttestation = await options.fetchAttestation(
		entityId,
		currentPin.fingerprint,
		presentedFingerprint
	)

	if (!signedAttestation || !signedAttestation.attestation || !signedAttestation.signature) {
		throw new Error(
			`[CKeyManager] ERR_KEY_PINNING_MISMATCH: Key pin mismatch for entity "${entityId}". Current pin "${currentPin.fingerprint}", presented "${presentedFingerprint}". Missing signed attestation.`
		)
	}

	// Verify attestation version (Rule 0), authority signature (Rule 1), and time window (Rule 5)
	const att = await verifyAttestation(
		signedAttestation,
		options.trustedAuthorities,
		{ clockSkewMs, maxExpirationWindowMs, now }
	)

	// Rule 2: Entity ID must match
	if (att.entityId !== entityId) {
		throw new Error(
			`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation entityId "${att.entityId}" does not match target entity "${entityId}".`
		)
	}

	// Rule 3: Old fingerprint must match currently pinned fingerprint
	if (att.oldFingerprint !== currentPin.fingerprint) {
		throw new Error(
			`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation oldFingerprint "${att.oldFingerprint}" does not match current pin "${currentPin.fingerprint}".`
		)
	}

	// Rule 4: New fingerprint must match presented key fingerprint
	if (att.newFingerprint !== presentedFingerprint) {
		throw new Error(
			`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation newFingerprint "${att.newFingerprint}" does not match presented key fingerprint "${presentedFingerprint}".`
		)
	}

	// Rule 6: Sequence strictly increasing (replay / rollback protection)
	if (typeof att.sequence !== 'number' || !Number.isInteger(att.sequence)) {
		throw new Error(
			'[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation sequence must be an integer.'
		)
	}
	if (att.sequence <= currentPin.attestationSequence) {
		throw new Error(
			`[CKeyManager] ERR_KEY_ATTESTATION_INVALID: Attestation sequence ${att.sequence} must be strictly greater than current pin sequence ${currentPin.attestationSequence} (replay/rollback protection).`
		)
	}

	// All 6 rules passed. Update pin atomically using compareAndSet
	const nextPin: IKeyPin = {
		entityId,
		fingerprint: presentedFingerprint,
		pinnedAt: now,
		attestationSequence: att.sequence
	}

	const updated = await options.store.compareAndSet(
		entityId,
		currentPin.fingerprint,
		nextPin
	)
	if (!updated) {
		throw new Error(
			`[CKeyManager] ERR_KEY_PINNING_MISMATCH: Concurrent pin modification detected during reset for entity "${entityId}".`
		)
	}

	if (options.onPinChange) {
		await options.onPinChange({
			entityId,
			previousFingerprint: currentPin.fingerprint,
			newFingerprint: presentedFingerprint,
			sequence: att.sequence,
			type: 'attested_reset',
			timestamp: now
		})
	}

	return {
		trusted: true,
		firstUse: false,
		resetVerified: true,
		fingerprint: presentedFingerprint
	}
}

