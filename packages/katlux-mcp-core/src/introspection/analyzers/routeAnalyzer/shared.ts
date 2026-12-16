/**
 * Shared argument splitting helper for route and HTTP call analyzers.
 */

export function skipGenericTypeArgs(masked: string, angleStart: number): number {
	if (masked[angleStart] !== '<') return -1
	let angleDepth = 1
	let braceDepth = 0
	let i = angleStart + 1
	while (i < masked.length && angleDepth > 0) {
		const ch = masked[i]
		if (ch === '=' && masked[i + 1] === '>') {
			i += 2
			continue
		}
		if (braceDepth === 0 && (ch === '\n' || ch === ';')) return -1
		if (braceDepth === 0 && ((ch === '&' && masked[i + 1] === '&') || (ch === '|' && masked[i + 1] === '|'))) {
			return -1
		}
		if (ch === '{') braceDepth++
		else if (ch === '}' && braceDepth > 0) braceDepth--
		else if (ch === '<') angleDepth++
		else if (ch === '>') angleDepth--
		i++
	}
	return angleDepth === 0 ? i : -1
}

export function splitTopLevelArgs(maskedArgs: string, rawArgs: string): Array<{ masked: string; raw: string }> {
	const parts: Array<{ masked: string; raw: string }> = []
	let parenDepth = 0
	let bracketDepth = 0
	let braceDepth = 0
	let start = 0

	for (let i = 0; i < maskedArgs.length; i++) {
		const ch = maskedArgs[i]
		if (ch === '(') parenDepth++
		else if (ch === ')' && parenDepth > 0) parenDepth--
		else if (ch === '[') bracketDepth++
		else if (ch === ']' && bracketDepth > 0) bracketDepth--
		else if (ch === '{') braceDepth++
		else if (ch === '}' && braceDepth > 0) braceDepth--
		else if (ch === ',' && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
			parts.push({
				masked: maskedArgs.slice(start, i),
				raw: rawArgs.slice(start, i)
			})
			start = i + 1
		}
	}
	parts.push({
		masked: maskedArgs.slice(start),
		raw: rawArgs.slice(start)
	})
	return parts
}
