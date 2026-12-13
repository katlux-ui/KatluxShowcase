import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { homedir } from 'node:os'

export const ANSI = {
	RESET: '\x1b[0m',
	BOLD: '\x1b[1m',
	DIM: '\x1b[2m',
	CYAN: '\x1b[36m',
	GREEN: '\x1b[32m',
	YELLOW: '\x1b[33m',
	RED: '\x1b[31m',
	MAGENTA: '\x1b[35m',
	BLUE: '\x1b[34m'
}

export const BRAIN_DIRS = [
	resolve(homedir(), '.gemini/antigravity/brain'),
	resolve(homedir(), '.gemini/antigravity-ide/brain')
]
export const BRAIN_DIR = BRAIN_DIRS.find(d => existsSync(d)) || BRAIN_DIRS[0]

/** Shared column width for the `TOPIC / PROMPT` column in list views and adapters. */
export const TOPIC_COLUMN_WIDTH = 34

/** Returns active Antigravity brain directories (honoring `ANTIGRAVITY_BRAIN_DIR` override when set). */
export function getBrainDirs() {
	if (process.env.ANTIGRAVITY_BRAIN_DIR) {
		return [resolve(process.env.ANTIGRAVITY_BRAIN_DIR)]
	}
	return BRAIN_DIRS
}

// eslint-disable-next-line no-control-regex -- Match ANSI SGR escape sequences for display width calculation
const ANSI_ESCAPE_RE = /\x1b\[[0-9;]*m/g

function getCodePointWidth(code) {
	if (
		code < 0x20 ||
		(code >= 0x7f && code < 0xa0) ||
		(code >= 0x0300 && code <= 0x036f) ||
		(code >= 0x200b && code <= 0x200d) ||
		(code >= 0xfe00 && code <= 0xfe0f)
	) {
		return 0
	}
	if (
		code >= 0x1100 && (
			code <= 0x115f ||
			code === 0x2329 ||
			code === 0x232a ||
			(code >= 0x2e80 && code <= 0xa4cf && code !== 0x303f) ||
			(code >= 0xac00 && code <= 0xd7a3) ||
			(code >= 0xf900 && code <= 0xfaff) ||
			(code >= 0xfe10 && code <= 0xfe19) ||
			(code >= 0xfe30 && code <= 0xfe6f) ||
			(code >= 0xff00 && code <= 0xff60) ||
			(code >= 0xffe0 && code <= 0xffe6) ||
			(code >= 0x1f300 && code <= 0x1faff) ||
			(code >= 0x20000 && code <= 0x3fffd)
		)
	) {
		return 2
	}
	return 1
}

/** Computes terminal column display width of a string (ignoring ANSI escape codes). */
export function getDisplayWidth(str = '') {
	if (!str) return 0
	const plain = String(str).replace(ANSI_ESCAPE_RE, '')
	let width = 0
	for (const ch of plain) {
		width += getCodePointWidth(ch.codePointAt(0))
	}
	return width
}

/** Truncates a topic string to `maxWidth` terminal columns using `…` when needed. */
export function truncateTopic(text = '', maxWidth = TOPIC_COLUMN_WIDTH) {
	if (!text) return ''
	const str = String(text)
	if (getDisplayWidth(str) <= maxWidth) return str
	if (maxWidth <= 1) return '…'.slice(0, Math.max(0, maxWidth))

	const limit = maxWidth - 1
	let out = ''
	let used = 0
	for (const ch of str) {
		const w = getCodePointWidth(ch.codePointAt(0))
		if (used + w > limit) break
		out += ch
		used += w
	}
	return out + '…'
}

/** Truncates (if needed) and right-pads a topic string to `width` terminal columns. */
export function padTopicEnd(text = '', width = TOPIC_COLUMN_WIDTH) {
	const truncated = truncateTopic(text, width)
	const padCount = Math.max(0, width - getDisplayWidth(truncated))
	return truncated + ' '.repeat(padCount)
}

/**
 * Normalizes raw user prompt text for topic titles:
 * - Strips `<USER_REQUEST>` wrappers and trailing system metadata blocks if present
 * - Replaces `@[<path>]` file mentions with `@<basename>`
 * - Unescapes leaked literal `\n`/`\r`/`\t` sequences and collapses whitespace
 */
export function normalizePromptTitle(rawText = '') {
	if (!rawText || typeof rawText !== 'string') return ''
	let text = rawText

	const wrappedMatch = text.match(/^\s*<USER_REQUEST>([\s\S]*?)(?:<\/USER_REQUEST>|$)/i)
	if (wrappedMatch) {
		text = wrappedMatch[1]
	} else {
		text = text.replace(/<(?:ADDITIONAL_METADATA|USER_SETTINGS_CHANGE)>[\s\S]*$/i, '')
	}

	text = text
		.replace(/\\[nrt]/g, ' ')
		.replace(/\\"/g, '"')
		.replace(/@\[([^\]]+)\]/g, (full, rawPath) => {
			const cleaned = String(rawPath).trim().replace(/\\/g, '/').replace(/\/+$/, '')
			if (!cleaned) return full
			const parts = cleaned.split('/')
			const base = parts[parts.length - 1]
			return base ? `@${base}` : full
		})
		.replace(/\s+/g, ' ')
		.trim()

	return text
}

/** Estimates BPE token count for code and conversation JSON (~3.75 chars per token). */
export function estimateTokens(input = 0) {
	if (!input) return 0
	const chars = typeof input === 'number' ? input : (input.length || 0)
	return Math.ceil(chars / 3.75)
}

/** Formats integer token counts compactly (e.g. `12.4k`, `1.25M`). */
export function formatTokens(count) {
	if (count >= 1_000_000) return (count / 1_000_000).toFixed(2) + 'M'
	if (count >= 1_000) return (count / 1_000).toFixed(1) + 'k'
	return (count || 0).toLocaleString()
}

/** Formats byte lengths into human-readable units. */
export function formatBytes(bytes) {
	if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
	if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB'
	return (bytes || 0) + ' B'
}

/** Formats a Date instance into compact local date and time display. */
export function formatDateTime(d) {
	if (!d) return '-'
	const dateStr = d.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
	const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
	return `${dateStr} ${timeStr}`
}

export function cleanString(val) {
	if (!val) return ''
	return String(val).replace(/^["']|["']$/g, '').trim()
}

export function makeBar(percent, maxLen = 16) {
	const filled = Math.min(maxLen, Math.round((percent / 100) * maxLen))
	return '█'.repeat(filled) + '░'.repeat(maxLen - filled)
}

/** Calculates standard ISO Calendar Week key (e.g. `"2026-W43"`). */
export function getWeekKey(date) {
	const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
	const dayNum = d.getUTCDay() || 7
	d.setUTCDate(d.getUTCDate() + 4 - dayNum)
	const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
	const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7)
	return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

/** Formats a calendar week key into a human-readable `Mon – Sun` range. */
export function getWeekDateRange(weekKey) {
	const match = weekKey.match(/^(\d{4})-W(\d{2})$/)
	if (!match) return weekKey
	const year = parseInt(match[1], 10)
	const week = parseInt(match[2], 10)

	const jan4 = new Date(Date.UTC(year, 0, 4))
	const jan4Day = jan4.getUTCDay() || 7
	const mondayWeek1 = new Date(jan4.getTime() - (jan4Day - 1) * 86400000)
	const monday = new Date(mondayWeek1.getTime() + (week - 1) * 7 * 86400000)
	const sunday = new Date(monday.getTime() + 6 * 86400000)

	const monStr = monday.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
	const sunStr = sunday.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
	return `${monStr} – ${sunStr}`
}

