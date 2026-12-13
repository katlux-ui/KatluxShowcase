/**
 * Unified, deterministic numeric value parsing shared between shadow range bucketing
 * (`rangeBucketing.ts`) and plaintext/candidate filter verification (`filterLogic.ts`).
 *
 * Guarantees that formatted numeric strings (currency symbols/codes, US/European/Indian/Swiss/ISO
 * thousand & decimal separators, and scientific notation) parse to the exact same finite `number`
 * during both bucketing and post-decryption verification so matching rows are never dropped.
 */

const COUNTRY_CURRENCY_PREFIX =
	'(?:US|CA|AU|NZ|HK|NT|SG|MX|AR|CL|CO|TT|JM|BZ|GY|SR|BB|BM|BS|KY|FJ|LR|NA|SB|ZW|Mex|Can|R|S|C|A|N|B|G|J|L|M|T|Z)'
const SYMBOL_TOKEN = `(?:${COUNTRY_CURRENCY_PREFIX}\\p{Sc}|\\p{Sc})`

// Case-insensitive ISO 4217 currency codes that do not collide with common English words or units
const CI_ISO_CODES =
	'(?:USD|EUR|GBP|JPY|CNY|RMB|CHF|CAD|AUD|NZD|INR|BRL|RUB|KRW|MXN|SGD|HKD|NOK|SEK|DKK|PLN|CZK|HUF|ZAR|AED|SAR|ILS|THB|MYR|IDR|PHP|VND|TWD|UAH|RON|BGN|HRK|ISK|NGN|EGP|PKR|BDT|KWD|QAR|BHD|OMR|JOD)'

// Case-sensitive currency codes/abbreviations (avoiding collisions like "try", "pen", "ft", "fr", "rm")
const CS_CURRENCY_CODES = '(?:TRY|PEN|ARS|CLP|COP|TL|Ft|Fr\\.?|Rs\\.?|Rp|RM|Kč|zł|kr)'

const LEADING_SYMBOL_RE = new RegExp(`^${SYMBOL_TOKEN}`, 'u')
const LEADING_CI_CODE_RE = new RegExp(
	`^${CI_ISO_CODES}(?:\\s+(?:${SYMBOL_TOKEN})?|(?=[+\\-\\d.\\p{Sc}(]))`,
	'iu'
)
const LEADING_CS_CODE_RE = new RegExp(
	`^${CS_CURRENCY_CODES}(?:\\s+(?:${SYMBOL_TOKEN})?|(?=[+\\-\\d.\\p{Sc}(]))`,
	'u'
)

const TRAILING_SYMBOL_RE = new RegExp(`\\s*${SYMBOL_TOKEN}$`, 'u')
const TRAILING_CI_CODE_RE = new RegExp(`(?:\\s+|(?<=\\d))${CI_ISO_CODES}$`, 'iu')
const TRAILING_CS_CODE_RE = new RegExp(`(?:\\s+|(?<=\\d))${CS_CURRENCY_CODES}$`, 'u')

const SCIENTIFIC_RE = /^(\d+(?:[.,]\d*)?|\.\d+)[eE]([+-]?\d+)$/
const GROUPED_SPACE_OR_APOSTROPHE_RE =
	/^\d{1,3}([ \u00A0\u202F\u2009'\u2019])\d{3}(?:\1\d{3})*(?:[.,]\d+)?$/
const US_OR_INDIAN_INT_GROUP_RE = /^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})$/
const EU_INT_GROUP_RE = /^\d{1,3}(?:\.\d{3})+$/
const MULTI_COMMA_GROUP_RE = /^(?:[1-9]\d{0,2}(?:,\d{3}){2,}|[1-9]\d?(?:,\d{2})+,\d{3})$/
const SINGLE_COMMA_THOUSANDS_RE = /^[1-9]\d{0,2},\d{3}$/
const SINGLE_COMMA_DECIMAL_RE = /^\d+,\d+$/
const SINGLE_DOT_DECIMAL_RE = /^(?:\d+\.\d*|\.\d+)$/
const MULTI_DOT_THOUSANDS_RE = /^[1-9]\d{0,2}(?:\.\d{3}){2,}$/

function stripLeadingCurrency(input: string): { rest: string; matched: boolean } {
	const match =
		input.match(LEADING_SYMBOL_RE) ??
		input.match(LEADING_CI_CODE_RE) ??
		input.match(LEADING_CS_CODE_RE)
	if (!match) return { rest: input, matched: false }
	return { rest: input.slice(match[0].length).trim(), matched: true }
}

function stripTrailingCurrency(input: string): { rest: string; matched: boolean } {
	const match =
		input.match(TRAILING_SYMBOL_RE) ??
		input.match(TRAILING_CI_CODE_RE) ??
		input.match(TRAILING_CS_CODE_RE)
	if (!match) return { rest: input, matched: false }
	return { rest: input.slice(0, input.length - match[0].length).trim(), matched: true }
}

function normalizeUnsignedBody(body: string): string | null {
	if (!body) return null

	// 1. Scientific notation (e.g. "1e5", "1.5e-3", "1,5e3", "2.5E+4")
	if (body.includes('e') || body.includes('E')) {
		const sciMatch = body.match(SCIENTIFIC_RE)
		if (!sciMatch) return null
		const mantissa = sciMatch[1].replace(',', '.')
		return `${mantissa}e${sciMatch[2]}`
	}

	// 2. Space / NBSP / apostrophe thousands grouping (e.g. "1 234 567,89", "1'234.56")
	if (/[ \u00A0\u202F\u2009'\u2019]/.test(body)) {
		if (!GROUPED_SPACE_OR_APOSTROPHE_RE.test(body)) return null
		return body.replace(/[ \u00A0\u202F\u2009'\u2019]/g, '').replace(',', '.')
	}

	// 3. Reject any remaining non-numeric characters (dates, IDs, words, extra symbols/signs)
	if (/[^0-9.,]/.test(body)) return null

	const hasDot = body.includes('.')
	const hasComma = body.includes(',')

	// 3a. Pure digits
	if (!hasDot && !hasComma) {
		return body
	}

	// 3b. Both '.' and ',' present: the last separator is the decimal separator
	if (hasDot && hasComma) {
		const lastDot = body.lastIndexOf('.')
		const lastComma = body.lastIndexOf(',')

		if (lastDot > lastComma) {
			// US / Indian style: ',' thousands, '.' decimal (e.g. "1,234.56", "1,00,000.50")
			if (body.indexOf('.') !== lastDot) return null
			const intPart = body.slice(0, lastDot)
			const fracPart = body.slice(lastDot + 1)
			if (!US_OR_INDIAN_INT_GROUP_RE.test(intPart) || !/^\d+$/.test(fracPart)) return null
			return `${intPart.replace(/,/g, '')}.${fracPart}`
		}

		// European style: '.' thousands, ',' decimal (e.g. "1.234,56", "1.234.567,89")
		if (body.indexOf(',') !== lastComma) return null
		const intPart = body.slice(0, lastComma)
		const fracPart = body.slice(lastComma + 1)
		if (!EU_INT_GROUP_RE.test(intPart) || !/^\d+$/.test(fracPart)) return null
		return `${intPart.replace(/\./g, '')}.${fracPart}`
	}

	// 3c. Only ',' present
	if (hasComma) {
		const firstComma = body.indexOf(',')
		const lastComma = body.lastIndexOf(',')
		if (firstComma !== lastComma) {
			// Multiple commas: must be valid thousands grouping (e.g. "1,000,000", "1,00,000")
			if (!MULTI_COMMA_GROUP_RE.test(body)) return null
			return body.replace(/,/g, '')
		}

		// Single comma: 1-3 leading non-zero digits followed by 3 digits is US thousands (e.g. "100,000")
		if (SINGLE_COMMA_THOUSANDS_RE.test(body)) {
			return body.replace(',', '')
		}

		// Otherwise treat as European decimal comma (e.g. "12,50", "0,125", "1234,56")
		if (SINGLE_COMMA_DECIMAL_RE.test(body)) {
			return body.replace(',', '.')
		}

		return null
	}

	// 3d. Only '.' present
	const firstDot = body.indexOf('.')
	const lastDot = body.lastIndexOf('.')
	if (firstDot === lastDot) {
		// Single dot: standard decimal point (e.g. "42.5", "1.234", ".5")
		if (!SINGLE_DOT_DECIMAL_RE.test(body)) return null
		return body
	}

	// Multiple dots: European thousands grouping (e.g. "1.000.000"), rejecting semver/IPs ("1.2.3", "192.168.1.1")
	if (!MULTI_DOT_THOUSANDS_RE.test(body)) return null
	return body.replace(/\./g, '')
}

/**
 * Safely parses a finite number from a primitive number or formatted numeric string
 * (supporting currency symbols/codes, US/European/Indian/space/apostrophe separators,
 * accounting negatives with currency, and scientific notation).
 *
 * Returns `null` for non-numeric values, non-finite numbers (`NaN`, `±Infinity`),
 * dates, and arbitrary alphanumeric strings.
 */
export function parseNumericValue(val: unknown): number | null {
	if (val === null || val === undefined || val === '') return null

	if (typeof val === 'number') {
		if (!Number.isFinite(val)) return null
		return val === 0 ? 0 : val
	}

	if (typeof val !== 'string') return null

	let working = val.trim().replace(/\u2212/g, '-')
	if (!working) return null

	let isAccountingNegative = false
	if (working.startsWith('(') && working.endsWith(')')) {
		isAccountingNegative = true
		working = working.slice(1, -1).trim()
		if (!working) return null
	}

	let sign = ''
	if (working.startsWith('-') || working.startsWith('+')) {
		if (isAccountingNegative) return null
		sign = working[0]
		working = working.slice(1).trim()
		if (!working) return null
	}

	let hasCurrency = false
	const lead = stripLeadingCurrency(working)
	if (lead.matched) {
		hasCurrency = true
		working = lead.rest
		if (!working) return null
	}

	if (!isAccountingNegative && !sign && hasCurrency && working.startsWith('(') && working.endsWith(')')) {
		isAccountingNegative = true
		working = working.slice(1, -1).trim()
		if (!working) return null
	}

	if (working.startsWith('-') || working.startsWith('+')) {
		if (sign || isAccountingNegative) return null
		sign = working[0]
		working = working.slice(1).trim()
		if (!working) return null
	}

	const trail = stripTrailingCurrency(working)
	if (trail.matched) {
		hasCurrency = true
		working = trail.rest
		if (!working) return null
	}

	if (isAccountingNegative) {
		if (!hasCurrency) return null
		sign = '-'
	}

	const normalized = normalizeUnsignedBody(working)
	if (!normalized) return null

	const num = Number(`${sign}${normalized}`)
	if (!Number.isFinite(num)) return null
	return num === 0 ? 0 : num
}

