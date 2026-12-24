import type { IFuzzyMatchOptions } from '@katlux/mcp-helper/types'

/**
 * Standard Levenshtein edit distance for typo tolerance and fuzzy matching.
 */
export function levenshtein(a: string, b: string): number {
	const an = a.length
	const bn = b.length
	if (an === 0) return bn
	if (bn === 0) return an

	const matrix: number[][] = []
	for (let i = 0; i <= bn; i++) {
		matrix[i] = [i]
	}
	for (let j = 0; j <= an; j++) {
		matrix[0][j] = j
	}
	for (let i = 1; i <= bn; i++) {
		for (let j = 1; j <= an; j++) {
			if (b.charAt(i - 1) === a.charAt(j - 1)) {
				matrix[i][j] = matrix[i - 1][j - 1]
			} else {
				matrix[i][j] = Math.min(
					matrix[i - 1][j - 1] + 1,
					matrix[i][j - 1] + 1,
					matrix[i - 1][j] + 1
				)
			}
		}
	}
	return matrix[bn][an]
}

/**
 * Find the closest candidate within a fixed edit distance threshold.
 */
export function findClosestCandidate(target: string, candidates: string[], maxDist: number = 2): string | null {
	let closest: string | null = null
	let minDist = Infinity
	const targetLower = target.toLowerCase()

	for (const candidate of candidates) {
		if (candidate.toLowerCase() === targetLower) {
			return candidate
		}
		const dist = levenshtein(target, candidate)
		if (dist < minDist && dist <= maxDist) {
			minDist = dist
			closest = candidate
		}
	}
	return closest
}

function normalizeFuzzyToken(value: string): string {
	return value.toLowerCase().replace(/[-_\s]/g, '')
}

/**
 * Find the best fuzzy match using case-insensitive or normalized comparison
 * bounded by both absolute edit distance and proportional edit ratio.
 */
export function findBestFuzzyMatch(
	target: string,
	candidates: string[],
	options: IFuzzyMatchOptions = {}
): string | null {
	const trimmed = target.trim()
	if (!trimmed) return null

	const normalize = options.normalize ?? true
	const maxRatio = options.maxRatio ?? 0.3
	const needle = normalize ? normalizeFuzzyToken(trimmed) : trimmed.toLowerCase()
	if (needle.length <= 2) {
		return candidates.find(c => (normalize ? normalizeFuzzyToken(c) : c.toLowerCase()) === needle) ?? null
	}

	const defaultMaxDist = needle.length <= 5 ? 1 : needle.length <= 10 ? 2 : needle.length <= 16 ? 3 : 4
	const maxDist = options.maxDist ?? defaultMaxDist

	let bestCandidate: string | null = null
	let bestDist = Infinity

	for (const candidate of candidates) {
		const hay = normalize ? normalizeFuzzyToken(candidate) : candidate.toLowerCase()
		if (hay === needle) {
			return candidate
		}
		const dist = levenshtein(needle, hay)
		const denom = Math.max(needle.length, hay.length)
		if (dist <= maxDist && dist / denom <= maxRatio && dist < bestDist) {
			bestDist = dist
			bestCandidate = candidate
		}
	}

	return bestCandidate
}
