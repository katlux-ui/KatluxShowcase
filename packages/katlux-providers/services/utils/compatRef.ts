/**
 * Standalone CompatRef and CompatArray
 * Zero-dependency wrappers providing backward-compatibility for .value access
 * and reactive callback triggers without Vue.
 */

const VAL_KEY = Symbol('val')
const ON_CHANGE_KEY = Symbol('onChange')

export class CompatRef<T> {
	private [VAL_KEY]: T
	private [ON_CHANGE_KEY]?: (val: T) => void

	constructor(initial: T, onChange?: (val: T) => void) {
		this[VAL_KEY] = initial
		this[ON_CHANGE_KEY] = onChange
		Object.defineProperty(this, '__v_skip', { value: true, enumerable: false })
		Object.defineProperty(this, '__v_isRef', { value: true, enumerable: false })
	}

	get value(): T {
		return this[VAL_KEY]
	}

	set value(newVal: T) {
		const changed = this[VAL_KEY] !== newVal
		this[VAL_KEY] = newVal
		if (changed && this[ON_CHANGE_KEY]) {
			this[ON_CHANGE_KEY](newVal)
		}
	}

	setOnChange(cb: (val: T) => void) {
		this[ON_CHANGE_KEY] = cb
	}

	valueOf(): T {
		return this[VAL_KEY]
	}

	toString(): string {
		return String(this[VAL_KEY])
	}

	[Symbol.toPrimitive](hint: string) {
		if (hint === 'number') return Number(this[VAL_KEY])
		if (hint === 'string') return String(this[VAL_KEY])
		return this[VAL_KEY]
	}
}

export class CompatArray<T> extends Array<T> {
	private [VAL_KEY]: T[]
	private [ON_CHANGE_KEY]?: (items: T[]) => void

	static get [Symbol.species]() {
		return Array
	}

	constructor(items?: T[], onChange?: (items: T[]) => void) {
		super()
		this[ON_CHANGE_KEY] = onChange
		const initial = items ? [...items] : []
		this[VAL_KEY] = initial
		if (initial.length) {
			super.push(...initial)
		}
		Object.defineProperty(this, '__v_skip', { value: true, enumerable: false })
	}

	get value(): T[] {
		return this[VAL_KEY]
	}

	set value(newItems: T[]) {
		const items = newItems ? [...newItems] : []
		this[VAL_KEY] = items
		this.length = 0
		if (items.length) {
			super.push(...items)
		}
		if (this[ON_CHANGE_KEY]) {
			this[ON_CHANGE_KEY](items)
		}
	}

	[Symbol.iterator]() {
		return this[VAL_KEY][Symbol.iterator]()
	}

	setOnChange(cb: (items: T[]) => void) {
		this[ON_CHANGE_KEY] = cb
	}
}

export function makeCompatArray<T>(arr: T[]): T[] & { value: T[] } {
	if (!arr || typeof arr !== 'object') return arr as any
	if (Object.prototype.hasOwnProperty.call(arr, 'value')) {
		return arr as any
	}
	try {
		Object.defineProperty(arr, 'value', {
			get() {
				return this
			},
			configurable: true,
			enumerable: false,
		})
		Object.defineProperty(arr, '__v_skip', { value: true, enumerable: false })
	} catch {
		// In case array is frozen
	}
	return arr as any
}
