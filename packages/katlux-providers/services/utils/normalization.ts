import { canonicalizeJson } from '../EncryptionProvider/cryptoUtils'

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
	 * When true, folds non-ASCII, extended Latin, and accented characters to their closest standard ASCII equivalents.
	 * Mappings cover Turkish (İ/ı -> i, Ş/ş -> s, Ç/ç -> c, Ğ/ğ -> g, Ö/ö -> o, Ü/ü -> u), Polish (Ł/ł -> l),
	 * German (ß/ẞ -> ss), Nordic (Ø/ø -> o, Æ/æ -> ae, Ð/ð -> d, Þ/þ -> th), Croatian/Vietnamese (Đ/đ -> d),
	 * Maltese (Ħ/ħ -> h), French (Œ/œ -> oe), and Azerbaijani (Ə/ə -> e).
	 * Preserves distinct non-Latin base letters (such as Cyrillic Short I 'Й'/'й') from decomposition.
	 */
	asciiFold?: boolean

	/**
	 * Optional custom normalizer callback for domain- or script-specific character transforms
	 * (e.g. Arabic/Persian Alef/Yeh unification, Hebrew Niqqud stripping, CJK fullwidth folding).
	 */
	normalizer?: (value: string) => string

	/**
	 * Optional stable identifier for a custom `normalizer` callback (e.g. 'arabic-alef-v1').
	 * Captured by `computeBlindIndexSchemeId` so changes to custom normalizers are detectable.
	 */
	normalizerId?: string
}

const EXTENDED_LATIN_FOLD_MAP: Record<string, string> = {
	'\u0130': 'i', // İ (Capital I with dot above)
	'\u0131': 'i', // ı (Small dotless i)
	'\u0141': 'l', // Ł (Polish L with stroke)
	'\u0142': 'l', // ł (Polish l with stroke)
	'\u00DF': 'ss', // ß (German sharp s)
	'\u1E9E': 'ss', // ẞ (German capital sharp s)
	'\u00D8': 'o', // Ø (Nordic O with stroke)
	'\u00F8': 'o', // ø (Nordic o with stroke)
	'\u00C6': 'ae', // Æ (Nordic/Latin AE ligature)
	'\u00E6': 'ae', // æ (Nordic/Latin ae ligature)
	'\u0152': 'oe', // Œ (French OE ligature)
	'\u0153': 'oe', // œ (French oe ligature)
	'\u0110': 'd', // Đ (Croatian / Vietnamese D with stroke)
	'\u0111': 'd', // đ (Croatian / Vietnamese d with stroke)
	'\u00D0': 'd', // Ð (Icelandic / Faroese Eth)
	'\u00F0': 'd', // ð (Icelandic / Faroese eth)
	'\u00DE': 'th', // Þ (Icelandic Thorn)
	'\u00FE': 'th', // þ (Icelandic thorn)
	'\u0126': 'h', // Ħ (Maltese H with stroke)
	'\u0127': 'h', // ħ (Maltese h with stroke)
	'\u018F': 'e', // Ə (Azerbaijani Schwa)
	'\u0259': 'e', // ə (Azerbaijani schwa)
}

const EXTENDED_LATIN_CHARS = /[\u0130\u0131\u0141\u0142\u00DF\u1E9E\u00D8\u00F8\u00C6\u00E6\u0152\u0153\u0110\u0111\u00D0\u00F0\u00DE\u00FE\u0126\u0127\u018F\u0259]/g

/**
 * Folds special characters, extended Latin alphabets, and diacritics into deterministic lowercase ASCII equivalents.
 *
 * Rules:
 * - Turkish / Azerbaijani: İ/ı -> i, Ş/ş -> s, Ç/ç -> c, Ğ/ğ -> g, Ö/ö -> o, Ü/ü -> u, Ə/ə -> e
 * - Polish: Ł/ł -> l
 * - German: ß/ẞ -> ss
 * - Nordic (DA, NO, IS, FO): Ø/ø -> o, Æ/æ -> ae, Ð/ð -> d, Þ/þ -> th
 * - Croatian / Vietnamese / Maltese: Đ/đ -> d, Ħ/ħ -> h
 * - French / Latin Ligatures: Œ/œ -> oe
 * - Cyrillic: Preserves distinct base letter Short I (Й / й) from being corrupted into И / и during NFD stripping.
 * - Standard Unicode NFD decomposition to strip all combining diacritical marks.
 * - Final lowercasing and NFKC normalization.
 */
export function foldAscii(value: string): string {
	if (!value) return ''
	return value
		// Protect Cyrillic Short I (Й / й) from decomposing to И / и + \u0306 in NFD
		.replace(/\u0419/g, '\uE000')
		.replace(/\u0439/g, '\uE001')
		.replace(EXTENDED_LATIN_CHARS, (ch) => EXTENDED_LATIN_FOLD_MAP[ch] || ch)
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '') // Strip combining marks
		.replace(/\uE000/g, '\u0439')
		.replace(/\uE001/g, '\u0439')
		.toLowerCase()
		.replace(/\u0307/g, '') // Strip stray combining dot above
		.replace(/\u03C2/g, '\u03C3') // Fold Greek final sigma to medial sigma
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
 * - Strips combining dot above (U+0307) so capital dotted 'İ' matches lowercase 'i' by default
 * - Folds Greek final sigma (ς / U+03C2) to medial sigma (σ / U+03C3) so queries match across word boundaries
 *
 * Configurable options:
 * - `locale`: When provided (such as 'tr' or 'tr-TR'), uses `toLocaleLowerCase(locale)`
 *   ensuring Turkish dotted/dotless I conversions (İ -> i, I -> ı).
 * - `asciiFold`: When true, maps diacritics and extended Latin characters to pure ASCII equivalents
 *   ensuring cross-locale equivalence (e.g. 'Çelik' == 'Celik', 'Łódź' == 'lodz', 'Straße' == 'strasse').
 * - `normalizer`: Optional custom transformer invoked after baseline normalization.
 */
function isAsciiString(str: string): boolean {
	for (let i = 0; i < str.length; i++) {
		if (str.charCodeAt(i) > 127) return false
	}
	return true
}

export function normalizeFilterValue(value: unknown, options?: INormalizeOptions): string {
	if (value === null || value === undefined) {
		return ''
	}

	if (typeof value === 'function' || typeof value === 'symbol') {
		throw new TypeError(`[normalizeFilterValue] Unsupported non-serializable filter value of type "${typeof value}".`)
	}

	// Fast-path for ASCII strings when no locale or custom normalizer is specified
	if (typeof value === 'string' && !options?.locale && !options?.normalizer && isAsciiString(value)) {
		return value.trim().toLowerCase()
	}

	let rawStr: string
	if (typeof value === 'object') {
		if (value instanceof Date) {
			rawStr = isNaN(value.getTime()) ? '' : value.toISOString()
		} else if (value instanceof RegExp) {
			rawStr = value.toString()
		} else if (value instanceof Set) {
			rawStr = canonicalizeJson(Array.from(value))
		} else if (value instanceof Map) {
			rawStr = canonicalizeJson(Object.fromEntries(value))
		} else {
			rawStr = canonicalizeJson(value)
		}
	} else {
		rawStr = String(value)
	}

	let str = rawStr.normalize('NFKC').trim()

	if (options?.asciiFold) {
		str = foldAscii(str)
	} else if (options?.locale) {
		str = str.toLocaleLowerCase(options.locale)
	} else {
		str = str.toLowerCase()
	}

	// Always strip stray combining dot above (U+0307) produced by default .toLowerCase() on Turkish 'İ'
	// and fold Greek final sigma (ς / U+03C2) to medial sigma (σ / U+03C3) for consistent substring & trigram search
	str = str.replace(/\u0307/g, '').replace(/\u03C2/g, '\u03C3')

	if (typeof options?.normalizer === 'function') {
		str = options.normalizer(str)
	}

	return str
}
