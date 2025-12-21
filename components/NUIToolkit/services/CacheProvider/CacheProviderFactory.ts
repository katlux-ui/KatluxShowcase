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
			case ECacheStrategy.Application: return new CApplicationCache()
			case ECacheStrategy.Session: return new CSessionCache()
			case ECacheStrategy.Memory: return new CMemoryCache()
			case ECacheStrategy.LocalStorage: return new CLocalStorageCache()
			case ECacheStrategy.IndexedDB: return new CIndexedDBCache()
			case ECacheStrategy.Cookie: return new CCookieCache()
			default: return null
		}
	}
}
