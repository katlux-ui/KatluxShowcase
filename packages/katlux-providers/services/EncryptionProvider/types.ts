/**
 * Backward-compatible barrel re-export.
 * Domain-specific atomic types are modularized in `./types/`:
 * - `./types/envelope`: IEncryptedPayload, TRawKey, TKeyProvider, IDecryptErrorInfo, DECRYPT_ERROR_SENTINEL
 * - `./types/context`: IEncryptionContext, IFieldEncryptionContext, IEncryptionProvider, IProviderEncryptionOptions
 * - `./types/keyring`: IKeyPair, IWrappedKey, IKDFOptions, IAccessGrant, ISignedGrant, IKeyPinningStore, etc.
 * - `./types/search`: IBlindIndexKeyring, IAbstractPersistenceClause, IReencryptBatchOptions, etc.
 */
export * from './types/index'
