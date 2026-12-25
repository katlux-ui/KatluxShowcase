/**
 * Server route handler contract extractor (body, query, path params, Zod schemas,
 * return/response types, and HTTP status codes).
 */

import { findBalancedClose, maskCommentsAndLiterals } from '../typeAnalyzer/masking.js'
import type { IRouteContract } from '@katlux/mcp-core/types'

const IDENT_LIST_RE = /^[a-zA-Z0-9_$,\s:=]+$/

function extractAngleGeneric(masked: string, raw: string, angleStart: number): { value: string; endIndex: number } | null {
	if (masked[angleStart] !== '<') return null
	let depth = 1
	let i = angleStart + 1
	while (i < masked.length && depth > 0) {
		const ch = masked[i]
		if (ch === '=' && masked[i + 1] === '>') {
			i += 2
			continue
		}
		if (ch === '<') depth++
		else if (ch === '>') depth--
		i++
	}
	if (depth !== 0) return null
	const inner = raw.slice(angleStart + 1, i - 1).replace(/\s+/g, ' ').trim()
	return { value: inner, endIndex: i }
}

function parseDestructuredKeys(rawKeys: string): string[] {
	const result: string[] = []
	for (const part of rawKeys.split(',')) {
		const trimmed = part.trim()
		if (!trimmed || trimmed.startsWith('...')) continue
		const withoutDefault = trimmed.split('=')[0].trim()
		const key = withoutDefault.split(':')[0].trim()
		if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key)) {
			result.push(key)
		}
	}
	return result
}

function normalizeTypeText(rawType: string): string {
	const collapsed = rawType.replace(/\s+/g, ' ').trim()
	const promiseMatch = collapsed.match(/^Promise\s*<([\s\S]+)>$/)
	if (promiseMatch) {
		return promiseMatch[1].trim()
	}
	return collapsed
}

function extractReturnTypeFromSignature(masked: string, raw: string, arrowOrCloseParenIdx: number): string | undefined {
	let i = arrowOrCloseParenIdx + 1
	while (i < masked.length && /\s/.test(masked[i])) i++
	if (masked[i] !== ':') return undefined
	i++
	const start = i
	let angleDepth = 0
	let parenDepth = 0
	let bracketDepth = 0
	let braceDepth = 0
	while (i < masked.length) {
		const ch = masked[i]
		if (ch === '=' && masked[i + 1] === '>') {
			if (angleDepth === 0 && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
				const rawType = raw.slice(start, i).trim()
				return rawType ? normalizeTypeText(rawType) : undefined
			}
			i += 2
			continue
		}
		if (ch === '<') angleDepth++
		else if (ch === '>' && angleDepth > 0) angleDepth--
		else if (ch === '(') parenDepth++
		else if (ch === ')' && parenDepth > 0) parenDepth--
		else if (ch === '[') bracketDepth++
		else if (ch === ']' && bracketDepth > 0) bracketDepth--
		else if (ch === '{') {
			if (angleDepth === 0 && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
				const rawType = raw.slice(start, i).trim()
				if (rawType) return normalizeTypeText(rawType)
			}
			braceDepth++
		} else if (ch === '}' && braceDepth > 0) {
			braceDepth--
		}
		i++
	}
	return undefined
}

function extractTopLevelGenericFields(genericText: string): {
	bodyType?: string
	queryType?: string
	paramsType?: string
	responseType?: string
} {
	const res: { bodyType?: string; queryType?: string; paramsType?: string; responseType?: string } = {}
	const trimmed = genericText.trim()
	if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return res
	const inner = trimmed.slice(1, -1)
	const fieldRe = /\b(Body|Querystring|Query|Params|Reply|Response)\s*:\s*([^;,\n]+)/g
	let m: RegExpExecArray | null
	while ((m = fieldRe.exec(inner)) !== null) {
		const key = m[1]
		const val = normalizeTypeText(m[2])
		if (!val) continue
		if (key === 'Body') res.bodyType = val
		else if (key === 'Querystring' || key === 'Query') res.queryType = val
		else if (key === 'Params') res.paramsType = val
		else if (key === 'Reply' || key === 'Response') res.responseType = val
	}
	return res
}

function collectPathParamsFromPath(routePath: string, pathParams: Set<string>): void {
	const paramRe = /:([a-zA-Z0-9_]+)\*?/g
	let m: RegExpExecArray | null
	while ((m = paramRe.exec(routePath)) !== null) {
		pathParams.add(m[1])
	}
}

function extractZodFields(raw: string, openBraceIdx: number): string[] {
	const fields: string[] = []
	const closeBraceIdx = findBalancedClose(raw, openBraceIdx, '{', '}')
	if (closeBraceIdx === -1) return fields
	const inner = raw.slice(openBraceIdx + 1, closeBraceIdx)
	const keyRe = /(?:^|[,{\n])\s*([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/gm
	let m: RegExpExecArray | null
	while ((m = keyRe.exec(inner)) !== null) {
		fields.push(m[1])
	}
	return fields
}

export function extractRouteContract(
	rawContent: string,
	routePath: string,
	options?: { fastifyGenericRaw?: string }
): IRouteContract | undefined {
	if (!rawContent) return undefined

	const masked = maskCommentsAndLiterals(rawContent)
	const bodyTypes = new Set<string>()
	const bodyFields = new Set<string>()
	const queryTypes = new Set<string>()
	const queryParams = new Set<string>()
	const pathParams = new Set<string>()
	const zodSchemas = new Set<string>()
	const responseTypes = new Set<string>()
	const statusCodes = new Set<number>()

	collectPathParamsFromPath(routePath, pathParams)

	if (options?.fastifyGenericRaw) {
		const fastifyFields = extractTopLevelGenericFields(options.fastifyGenericRaw)
		if (fastifyFields.bodyType) bodyTypes.add(fastifyFields.bodyType)
		if (fastifyFields.queryType) queryTypes.add(fastifyFields.queryType)
		if (fastifyFields.responseType) responseTypes.add(fastifyFields.responseType)
	}

	let match: RegExpExecArray | null

	// 1. Nuxt/H3 readBody<T>(event), readValidatedBody(event, ...), Hono c.req.json<T>()
	const readBodyRe = /\b(?:readBody|readValidatedBody|c\.req\.json)\s*(?=<|\()/g
	while ((match = readBodyRe.exec(masked)) !== null) {
		const afterFn = match.index + match[0].length
		const callText = match[0]
		let cursor = afterFn
		if (masked[cursor] === '<') {
			const gen = extractAngleGeneric(masked, rawContent, cursor)
			if (gen) {
				if (gen.value) bodyTypes.add(normalizeTypeText(gen.value))
				cursor = gen.endIndex
				while (cursor < masked.length && /\s/.test(masked[cursor])) cursor++
			}
		}
		if (masked[cursor] === '(' && callText.startsWith('readValidatedBody')) {
			const closeParen = findBalancedClose(masked, cursor, '(', ')')
			if (closeParen !== -1) {
				const argsRaw = rawContent.slice(cursor + 1, closeParen)
				const schemaRef = argsRaw.match(/,\s*([a-zA-Z_$][a-zA-Z0-9_$]*)(?:\.(?:parse|safeParse|parseAsync|safeParseAsync))?\b/)
				if (schemaRef && schemaRef[1] !== 'body' && schemaRef[1] !== 'data') {
					zodSchemas.add(schemaRef[1])
				}
			}
		}
	}

	// Destructured or typed readBody / req.body / c.req.json assignment
	const bodyAssignRe = /\b(?:const|let|var)\s+(?:\{([^}]{1,200})\}|([a-zA-Z_$][a-zA-Z0-9_$]*)(?:\s*:\s*([^=\n;]{1,120}))?)\s*=\s*(?:await\s+)?(?:readBody|readValidatedBody|c\.req\.json|req\.body|request\.body)\b/g
	while ((match = bodyAssignRe.exec(rawContent)) !== null) {
		if (match[1] && IDENT_LIST_RE.test(match[1])) {
			for (const k of parseDestructuredKeys(match[1])) bodyFields.add(k)
		}
		if (match[3]) {
			const t = normalizeTypeText(match[3])
			if (t) bodyTypes.add(t)
		}
		if (match[2]) {
			const varName = match[2]
			const accessRe = new RegExp(`\\b${varName}\\.([a-zA-Z_$][a-zA-Z0-9_$]*)`, 'g')
			let am: RegExpExecArray | null
			while ((am = accessRe.exec(masked)) !== null) {
				if (am[1] !== 'parse' && am[1] !== 'safeParse') bodyFields.add(am[1])
			}
		}
	}

	const reqBodyPropRe = /\b(?:req|request)\.body\.([a-zA-Z_$][a-zA-Z0-9_$]*)/g
	while ((match = reqBodyPropRe.exec(masked)) !== null) {
		bodyFields.add(match[1])
	}

	// 2. Query parameters: getQuery<T>(event), getValidatedQuery, c.req.query('k'), req.query.k
	const getQueryRe = /\b(?:getQuery|getValidatedQuery)\s*(?=<|\()/g
	while ((match = getQueryRe.exec(masked)) !== null) {
		const callText = match[0]
		let cursor = match.index + callText.length
		if (masked[cursor] === '<') {
			const gen = extractAngleGeneric(masked, rawContent, cursor)
			if (gen) {
				if (gen.value) queryTypes.add(normalizeTypeText(gen.value))
				cursor = gen.endIndex
				while (cursor < masked.length && /\s/.test(masked[cursor])) cursor++
			}
		}
		if (masked[cursor] === '(' && callText.startsWith('getValidatedQuery')) {
			const closeParen = findBalancedClose(masked, cursor, '(', ')')
			if (closeParen !== -1) {
				const argsRaw = rawContent.slice(cursor + 1, closeParen)
				const schemaRef = argsRaw.match(/,\s*([a-zA-Z_$][a-zA-Z0-9_$]*)(?:\.(?:parse|safeParse|parseAsync|safeParseAsync))?\b/)
				if (schemaRef) zodSchemas.add(schemaRef[1])
			}
		}
	}

	const queryAssignRe = /\b(?:const|let|var)\s+(?:\{([^}]{1,200})\}|([a-zA-Z_$][a-zA-Z0-9_$]*)(?:\s*:\s*([^=\n;]{1,120}))?)\s*=\s*(?:await\s+)?(?:getQuery|getValidatedQuery|req\.query|request\.query)\b/g
	while ((match = queryAssignRe.exec(rawContent)) !== null) {
		if (match[1] && IDENT_LIST_RE.test(match[1])) {
			for (const k of parseDestructuredKeys(match[1])) queryParams.add(k)
		}
		if (match[3]) {
			const t = normalizeTypeText(match[3])
			if (t) queryTypes.add(t)
		}
		if (match[2]) {
			const varName = match[2]
			const accessRe = new RegExp(`\\b${varName}\\.([a-zA-Z_$][a-zA-Z0-9_$]*)`, 'g')
			let am: RegExpExecArray | null
			while ((am = accessRe.exec(masked)) !== null) {
				queryParams.add(am[1])
			}
		}
	}

	const singleQueryRe = /\bc\.req\.(?:query|queries)\(\s*['"]([a-zA-Z0-9_$-]+)['"]\s*\)|\b(?:req|request)\.query\.([a-zA-Z_$][a-zA-Z0-9_$]*)/g
	while ((match = singleQueryRe.exec(rawContent)) !== null) {
		const key = match[1] || match[2]
		if (key) queryParams.add(key)
	}

	// 3. Path params: getRouterParam(event, 'id'), c.req.param('id'), req.params.id
	const pathParamRe = /\b(?:getRouterParam|c\.req\.param)\s*\([^,)]*,?\s*['"]([a-zA-Z0-9_$-]+)['"]\s*\)|\b(?:req|request)\.params\.([a-zA-Z_$][a-zA-Z0-9_$]*)/g
	while ((match = pathParamRe.exec(rawContent)) !== null) {
		const p = match[1] || match[2]
		if (p) pathParams.add(p)
	}

	// 4. Zod schemas: Schema.parse / safeParse, zValidator('json'|'query', Schema), const FooSchema = z.object(...)
	const zodParseRe = /\b([A-Za-z_$][A-Za-z0-9_$]*)\.(?:parse|safeParse|parseAsync|safeParseAsync)\s*\(/g
	while ((match = zodParseRe.exec(masked)) !== null) {
		const schemaName = match[1]
		if (schemaName !== 'JSON' && schemaName !== 'Number' && schemaName !== 'Date') {
			zodSchemas.add(schemaName)
		}
	}

	const zValidatorRe = /\bzValidator\s*\(\s*['"](json|query|param|form)['"]\s*,\s*([A-Za-z_$][A-Za-z0-9_$]*)/g
	while ((match = zValidatorRe.exec(rawContent)) !== null) {
		const target = match[1]
		const schemaOrZ = match[2]
		if (schemaOrZ !== 'z') {
			zodSchemas.add(schemaOrZ)
			if (target === 'json') bodyTypes.add(schemaOrZ)
			else if (target === 'query') queryTypes.add(schemaOrZ)
		}
	}

	const zodObjectDeclRe = /\b(?:const|let)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*z\.object\s*\(\s*\{/g
	while ((match = zodObjectDeclRe.exec(masked)) !== null) {
		zodSchemas.add(match[1])
		if (bodyFields.size === 0 && /body|input|payload|create|update/i.test(match[1])) {
			const braceStart = match.index + match[0].length - 1
			for (const f of extractZodFields(rawContent, braceStart)) {
				bodyFields.add(f)
			}
		}
	}

	// 5. Response / return type annotations
	const defineHandlerRe = /\b(?:defineEventHandler|eventHandler)\s*(?:<([^>\n]+)>)?\s*\(\s*(?:async\s+)?\([^)]*\)/g
	while ((match = defineHandlerRe.exec(masked)) !== null) {
		if (match[1]) {
			const genParts = rawContent.slice(match.index, match.index + match[0].length)
			const angleStart = genParts.indexOf('<')
			if (angleStart !== -1) {
				const gen = extractAngleGeneric(masked, rawContent, match.index + angleStart)
				if (gen && gen.value.includes(',')) {
					const commaIdx = gen.value.indexOf(',')
					const resType = normalizeTypeText(gen.value.slice(commaIdx + 1))
					if (resType) responseTypes.add(resType)
				}
			}
		}
		const closeParen = match.index + match[0].length - 1
		const retType = extractReturnTypeFromSignature(masked, rawContent, closeParen)
		if (retType) responseTypes.add(retType)
	}

	const fnReturnRe = /(?:async\s+function\s+[a-zA-Z0-9_$]*\s*\([^)]*\)|(?:async\s+)?\([^)]*\))\s*:\s*(?=Promise\s*<|[A-Z][a-zA-Z0-9_$]*|\{)/g
	while ((match = fnReturnRe.exec(masked)) !== null) {
		const colonIdx = rawContent.indexOf(':', match.index + match[0].lastIndexOf(')'))
		if (colonIdx !== -1) {
			const retType = extractReturnTypeFromSignature(masked, rawContent, colonIdx - 1)
			if (retType) responseTypes.add(retType)
		}
	}

	const honoJsonGenericRe = /\bc\.json\s*</g
	while ((match = honoJsonGenericRe.exec(masked)) !== null) {
		const gen = extractAngleGeneric(masked, rawContent, match.index + match[0].length - 1)
		if (gen && gen.value) responseTypes.add(normalizeTypeText(gen.value))
	}

	const returnAsRe = /\breturn\s+[^;\n]+?\s+(?:as|satisfies)\s+([A-Z][a-zA-Z0-9_$<>[\]|&\s]{0,80})/g
	while ((match = returnAsRe.exec(rawContent)) !== null) {
		const t = normalizeTypeText(match[1])
		if (t && t !== 'const' && t !== 'any' && t !== 'unknown') {
			responseTypes.add(t)
		}
	}

	// 6. HTTP status codes (createError, setResponseStatus, res.status, reply.code, c.json(..., 400), HTTPException, Response)
	const statusPatterns = [
		/\b(?:createError|sendError)\s*\([\s\S]{0,160}?\bstatus(?:Code)?\s*:\s*(\d{3})\b/g,
		/\bsetResponseStatus\s*\([^,)]+,\s*(\d{3})\b/g,
		/\b(?:res|reply|c)\.(?:status|code|sendStatus)\s*\(\s*(\d{3})\b/g,
		/\bnew\s+HTTPException\s*\(\s*(\d{3})\b/g,
		/\bc\.(?:json|text|html|body)\s*(?:<[^>\n]+>)?\s*\([^)]*,\s*(\d{3})\b/g,
		/\bResponse(?:\.json)?\s*\([^)]*\{\s*status\s*:\s*(\d{3})\b/g
	]
	for (const re of statusPatterns) {
		while ((match = re.exec(rawContent)) !== null) {
			const code = parseInt(match[1], 10)
			if (code >= 100 && code <= 599) {
				statusCodes.add(code)
			}
		}
	}

	const contract: IRouteContract = {}
	if (bodyTypes.size > 0) contract.bodyType = Array.from(bodyTypes)[0]
	if (bodyFields.size > 0) contract.bodyFields = Array.from(bodyFields).sort()
	if (queryTypes.size > 0) contract.queryType = Array.from(queryTypes)[0]
	if (queryParams.size > 0) contract.queryParams = Array.from(queryParams).sort()
	if (pathParams.size > 0) contract.pathParams = Array.from(pathParams).sort()
	if (zodSchemas.size > 0) contract.zodSchemas = Array.from(zodSchemas).sort()
	if (responseTypes.size > 0) contract.responseType = Array.from(responseTypes)[0]
	if (statusCodes.size > 0) contract.statusCodes = Array.from(statusCodes).sort((a, b) => a - b)

	return Object.keys(contract).length > 0 ? contract : undefined
}
