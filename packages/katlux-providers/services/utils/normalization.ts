/**
 * Normalization options for string comparisons, filtering, and cryptographic indexing.
 */
export interface INormalizeOptions {
	/**
	 * Target locale for case conversion (e.g., 'tr', 'tr-TR', 'az', 'en', etc.).
	 * When specified, utilizes `String.prototype.toLocaleLowerCase(locale)`.
	 */
	locale?: string

	/**
	 * When true, folds non-ASCII and accented characters to their closest standard ASCII equivalents.
	 * Explicitly maps Turkish characters (İ/ı -> i, Ş/ş -> s, Ç/ç -> c, Ğ/ğ -> g, Ö/ö -> o, Ü/ü -> u)
	 * and strips combining diacritical marks via Unicode NFD normalization.
	 */
	asciiFold?: boolean
}

/**
 * Folds special characters and diacritics into deterministic lowercase ASCII equivalents.
 *
 * Rules:
 * - Turkish dotted capital 'İ' (U+0130) and dotless small 'ı' (U+0131) -> 'i'
 * - 'Ş' / 'ş' -> 's'
 * - 'Ç' / 'ç' -> 'c'
 * - 'Ğ' / 'ğ' -> 'g'
 * - 'Ö' / 'ö' -> 'o'
 * - 'Ü' / 'ü' -> 'u'
 * - Standard Unicode NFD decomposition to strip all combining diacritical marks (accents, umlauts, cedillas).
 * - Final lowercasing and NFKC normalization.
 */
export function foldAscii(value: string): string {
	if (!value) return ''
	return value
		.replace(/\u0130/g, 'i') // Capital I with dot above -> i
		.replace(/\u0131/g, 'i') // Small dotless i -> i
		.replace(/[\u015E\u015F]/g, 's') // Ş, ş -> s
		.replace(/[\u00C7\u00E7]/g, 'c') // Ç, ç -> c
		.replace(/[\u011E\u011F]/g, 'g') // Ğ, ğ -> g
		.replace(/[\u00D6\u00F6]/g, 'o') // Ö, ö -> o
		.replace(/[\u00DC\u00FC]/g, 'u') // Ü, ü -> u
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '') // Strip combining marks
		.toLowerCase()
		.normalize('NFKC')
}

/**
 * Canonical normalization primitive shared across:
 * - In-memory filter evaluations (`filterLogic.ts`)
 * - Trigram search indexing (`CSearchIndex.ts`)
 * - Blind-index token generation (`CKeyManager.ts`)
 * - Encrypted filter rewrites (`rewriteEncryptedFilters.ts`)
 *
 * Default behavior:
 * - Coerces value to string
 * - Normalizes via Unicode NFKC (Compatibility Decomposition followed by Canonical Composition)
 * - Trims leading and trailing whitespace
 * - Converts to lowercase via standard Unicode case folding
 *
 * Configurable options:
 * - `locale`: When provided (such as 'tr' or 'tr-TR'), uses `toLocaleLowerCase(locale)`
 *   ensuring Turkish dotted/dotless I conversions (İ -> i, I -> ı).
 * - `asciiFold`: When true, maps diacritics and Turkish characters to pure ASCII equivalents
 *   ensuring cross-locale equivalence (e.g. 'Çelik' == 'Celik', 'ISPARTA' == 'isparta' == 'ısparta').
 */
export function normalizeFilterValue(value: any, options?: INormalizeOptions): string {
	if (value === null || value === undefined) {
		return ''
	}

	let str = String(value).normalize('NFKC').trim()

	if (options?.asciiFold) {
		return foldAscii(str)
	}

	if (options?.locale) {
		str = str.toLocaleLowerCase(options.locale)
	} else {
		str = str.toLowerCase()
	}

	return str
}
