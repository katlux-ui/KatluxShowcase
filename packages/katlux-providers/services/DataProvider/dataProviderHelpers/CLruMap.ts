/**
 * Bounded LRU cache extending Map<K, V>.
 * Promotes entries on get() and set(), and evicts the least-recently-used entry
 * when size exceeds maxSize.
 */
export class CLruMap<K, V> extends Map<K, V> {
	readonly maxSize: number
	private readonly _onEvict?: (key: K, value: V) => void

	constructor(maxSize: number = 5000, onEvict?: (key: K, value: V) => void) {
		super()
		this.maxSize = Math.max(1, Math.floor(maxSize))
		this._onEvict = onEvict
	}

	override get(key: K): V | undefined {
		if (!super.has(key)) return undefined
		const value = super.get(key)!
		super.delete(key)
		super.set(key, value)
		return value
	}

	override set(key: K, value: V): this {
		if (super.has(key)) {
			super.delete(key)
		}
		super.set(key, value)
		while (super.size > this.maxSize) {
			const first = super.entries().next().value as [K, V] | undefined
			if (!first) break
			const [oldestKey, oldestValue] = first
			super.delete(oldestKey)
			this._onEvict?.(oldestKey, oldestValue)
		}
		return this
	}
}

