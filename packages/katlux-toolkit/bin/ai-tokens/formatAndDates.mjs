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

