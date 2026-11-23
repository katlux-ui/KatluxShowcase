/**
 * Bounded LRU cache extending Map<K, V>.
 * Promotes entries on get() and set(), and evicts the least-recently-used entry
 * when size exceeds maxSize.
 */
export class CLruMap<K, V> extends Map<K, V> {
	readonly maxSize: number

	constructor(maxSize: number = 5000) {
		super()
		this.maxSize = Math.max(1, Math.floor(maxSize))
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
			const oldestKey = super.keys().next().value
			if (oldestKey === undefined) break
			super.delete(oldestKey)
		}
		return this
	}
}

