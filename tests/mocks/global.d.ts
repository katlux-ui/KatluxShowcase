declare const useNuxtApp: (() => any) | undefined
declare function definePageMeta(meta: any): void

// Auto-imported Katlux Provider classes and utilities for tests & Vue SFC files
type T_CFlatClientDataProvider = typeof import('@katlux/providers').CFlatClientDataProvider
type T_CKeyManager = typeof import('@katlux/providers').CKeyManager
type T_CWebCryptoEncryptionProvider = typeof import('@katlux/providers').CWebCryptoEncryptionProvider
type T_CMemoryKeyPinningStore = typeof import('@katlux/providers').CMemoryKeyPinningStore
type T_CLocalStorageKeyPinningStore = typeof import('@katlux/providers').CLocalStorageKeyPinningStore
type T_CIndexedDBKeyPinningStore = typeof import('@katlux/providers').CIndexedDBKeyPinningStore
type T_EDataFilterOperator = typeof import('@katlux/providers').EDataFilterOperator
type T_reencryptDataset = typeof import('@katlux/providers').reencryptDataset
type T_rewriteEncryptedFilters = typeof import('@katlux/providers').rewriteEncryptedFilters

declare const CFlatClientDataProvider: T_CFlatClientDataProvider
declare const CKeyManager: T_CKeyManager
declare const CWebCryptoEncryptionProvider: T_CWebCryptoEncryptionProvider
declare const CMemoryKeyPinningStore: T_CMemoryKeyPinningStore
declare const CLocalStorageKeyPinningStore: T_CLocalStorageKeyPinningStore
declare const CIndexedDBKeyPinningStore: T_CIndexedDBKeyPinningStore
declare const EDataFilterOperator: T_EDataFilterOperator
declare const reencryptDataset: T_reencryptDataset
declare const rewriteEncryptedFilters: T_rewriteEncryptedFilters

interface ImportMeta {
	hot?: {
		accept: (cb?: () => void) => void
	}
}
