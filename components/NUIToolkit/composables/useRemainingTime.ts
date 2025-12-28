export const useRemainingTime = () => {
	/**
	 * Formats milliseconds into a human-readable remaining time string.
	 * Returns formats like "1s", "1m", "1h", "1d".
	 * 
	 * @param ms Milliseconds
	 * @returns Formatted string
	 */
	const formatRemainingTime = (ms: number): string => {
		if (ms <= 0) return 'expired'

		const seconds = Math.floor(ms / 1000)
		const minutes = Math.floor(seconds / 60)
		const hours = Math.floor(minutes / 60)
		const days = Math.floor(hours / 24)

		if (days > 0) return `${days}d`
		if (hours > 0) return `${hours}h`
		if (minutes > 0) return `${minutes}m`
		if (seconds > 0) return `${seconds}s`

		return '0s'
	}

	return {
		formatRemainingTime
	}
}
