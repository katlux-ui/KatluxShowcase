import { ECacheStrategy } from '../types'
import { ACacheProvider } from './ACacheProvider'
import { CApplicationCache } from './CApplicationCache'
import { CMemoryCache } from './CMemoryCache'
import { CLocalStorageCache } from './CLocalStorageCache'
import { CIndexedDBCache } from './CIndexedDBCache'
import { CCookieCache } from './CCookieCache'
import { CSessionCache } from './CSessionCache'

export class CacheProviderFactory {
	static getProvider(strategy: ECacheStrategy): ACacheProvider | null {
		switch (strategy) {
			case ECacheStrategy.Application: return CApplicationCache.getInstance()
			case ECacheStrategy.Session: return CSessionCache.getInstance()
			case ECacheStrategy.Memory: return CMemoryCache.getInstance()
			case ECacheStrategy.LocalStorage: return CLocalStorageCache.getInstance()
			case ECacheStrategy.IndexedDB: return CIndexedDBCache.getInstance()
			case ECacheStrategy.Cookie: return CCookieCache.getInstance()
			default: return null
		}
	}
}
