import type { Ref } from 'vue'

export enum ECacheStrategy {
	Application = 'Application',
	Session = 'Session', // Not implemented yet
	Memory = 'Memory',
	LocalStorage = 'LocalStorage',
	IndexedDB = 'IndexedDB'
}

export interface IRequestOptions {
	method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
	body?: any
	headers?: Record<string, string>
	cacheStrategy?: ECacheStrategy
	lifetime?: number // milliseconds
	key?: string // Unique key for caching, required if cacheStrategy is used
	cacheKey?: string // context/namespace key for shared cache storage
	query?: Record<string, any>
}

export interface ICacheEntry<T> {
	data: T
	timestamp: number
	lifetime: number
}
