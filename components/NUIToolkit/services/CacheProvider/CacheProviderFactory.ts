import { ECacheStrategy } from '../RequestProvider/types'
import { ACacheProvider } from './ACacheProvider'
import { CApplicationCache } from './CApplicationCache'
import { CMemoryCache } from './CMemoryCache'
import { CLocalStorageCache } from './CLocalStorageCache'
import { CIndexedDBCache } from './CIndexedDBCache'

export class CacheProviderFactory {
	static getProvider(strategy: ECacheStrategy, cacheKey: string): ACacheProvider | null {
		switch (strategy) {
			case ECacheStrategy.Application: return new CApplicationCache(cacheKey)
			case ECacheStrategy.Memory: return new CMemoryCache(cacheKey)
			case ECacheStrategy.LocalStorage: return new CLocalStorageCache(cacheKey)
			case ECacheStrategy.IndexedDB: return new CIndexedDBCache(cacheKey, cacheKey)
			default: return null
		}
	}
}
