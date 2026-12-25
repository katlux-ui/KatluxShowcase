/**
 * Fast zero-dependency scanner for SQL DDL (.sql files), embedded SQL, and NoSQL queries.
 * Identifiers only — comments, string literals, and numeric values are stripped.
 */

import { identifiersOnly } from '../redact.js'
import type {
	IDatabaseTableFact,
	IDatabaseColumn,
	IDatabaseAlteration,
	IDatabaseIndexFact,
	IDatabaseEnumFact,
	IDatabaseTriggerFact,
	IDatabaseRlsPolicyFact,
	IMigrationFact,
	IMigrationLineageStep,
	IMigrationTimelineEntry,
	IEffectiveTableSchema,
	IEmbeddedQueryFact,
	IFileRecord
} from '@katlux/mcp-core/types'

export interface IMigrationPathInfo {
	isMigration: boolean
	id: string
	name: string
	numericPrefix?: string
	segments: bigint[]
	directionHint: 'up' | 'down' | 'both'
}

export interface ISqlAnalysisResult {
	tables: IDatabaseTableFact[]
	alterations: IDatabaseAlteration[]
	seedInserts: Record<string, number>
	indexes: IDatabaseIndexFact[]
	enums: IDatabaseEnumFact[]
	triggers: IDatabaseTriggerFact[]
	policies: IDatabaseRlsPolicyFact[]
	migration?: IMigrationFact
}

export function cleanIdentifier(raw: string): string {
	if (!raw) return ''
	let trimmed = raw.trim()
	if (!/^["`[].*["`\]]$/.test(trimmed) || trimmed.includes('"."') || trimmed.includes('`.`') || trimmed.includes('].[')) {
		if (trimmed.includes('.')) {
			const parts = trimmed.split('.')
			trimmed = parts[parts.length - 1]
		}
	}
	return trimmed.replace(/^["`[]/, '').replace(/["`\]]$/, '').trim()
}

function stripSqlCommentsPreservingLines(sql: string): string {
	let res = sql.replace(/\/\*[\s\S]*?\*\//g, match => match.replace(/[^\n]/g, ' '))
	res = res.replace(/--[^\r\n]*/g, match => ' '.repeat(match.length))
	return res
}

function sanitizeSqlPreservingLines(sql: string): string {
	let res = stripSqlCommentsPreservingLines(sql)
	res = res.replace(/\$([a-zA-Z_0-9]*)\$[\s\S]*?\$\1\$/g, match => match.replace(/[^\n]/g, ' '))
	res = res.replace(/'(?:''|[^'])*'/g, match => match.replace(/[^\n]/g, ' '))
	return res
}

function extractBalancedParen(text: string, openParenIdx: number): { body: string; endIndex: number } | null {
	let depth = 0
	for (let i = openParenIdx; i < text.length; i++) {
		if (text[i] === '(') {
			depth++
		} else if (text[i] === ')') {
			depth--
			if (depth === 0) {
				return {
					body: text.slice(openParenIdx + 1, i),
					endIndex: i
				}
			}
		}
	}
	return null
}

function splitTopLevelCommas(body: string): string[] {
	const items: string[] = []
	let depth = 0
	let current = ''

	for (let i = 0; i < body.length; i++) {
		const ch = body[i]
		if (ch === '(') {
			depth++
			current += ch
		} else if (ch === ')') {
			depth--
			current += ch
		} else if (ch === ',' && depth === 0) {
			if (current.trim()) items.push(current.trim())
			current = ''
		} else {
			current += ch
		}
	}
	if (current.trim()) items.push(current.trim())
	return items
}

const MIGRATION_DIR_RE = /(?:^|\/)(?:migrations?|migrate|drizzle|supabase\/migrations)\//i
const SEED_DIR_RE = /(?:^|\/)seeds?\//i
const UP_MARKER_RE = /^\s*--\s*(?:migrate:up|\+migrate\s+Up|\+goose\s+Up|===\s*up\s*===)\b/i
const DOWN_MARKER_RE = /^\s*--\s*(?:migrate:down|\+migrate\s+Down|\+goose\s+Down|===\s*down\s*===)\b/i

function parsePrefixSegments(rawPrefix: string): bigint[] {
	const cleaned = rawPrefix.replace(/^V/i, '')
	if (/^\d{4}-\d{2}-\d{2}(?:[-_]\d{6})?$/.test(cleaned)) {
		return [BigInt(cleaned.replace(/[-_]/g, ''))]
	}
	const parts = cleaned.split('.').filter(Boolean)
	const segments: bigint[] = []
	for (const part of parts) {
		if (/^\d+$/.test(part)) {
			segments.push(BigInt(part))
		}
	}
	return segments
}

/**
 * Parses a migration file path to extract its chronological ordering key and up/down direction.
 */
export function parseMigrationPrefix(relPath: string): IMigrationPathInfo {
	const normalized = relPath.replace(/\\/g, '/')
	const parts = normalized.split('/')
	const fileName = parts[parts.length - 1] || normalized
	const parentDir = parts.length > 1 ? parts[parts.length - 2] : ''

	let directionHint: 'up' | 'down' | 'both' = 'both'
	let logicalStem = fileName
	if (/^(up|down)\.(?:sql|ts|js|mjs)$/i.test(fileName)) {
		directionHint = fileName.toLowerCase().startsWith('down') ? 'down' : 'up'
		logicalStem = parentDir || fileName
	} else if (/\.(up|down)\.(?:sql|ts|js|mjs)$/i.test(fileName)) {
		const m = fileName.match(/\.(up|down)\.(?:sql|ts|js|mjs)$/i)
		directionHint = m?.[1].toLowerCase() === 'down' ? 'down' : 'up'
		logicalStem = fileName.replace(/\.(up|down)\.(?:sql|ts|js|mjs)$/i, '')
	} else if (/^migration\.(?:sql|ts|js|mjs)$/i.test(fileName) && parentDir) {
		directionHint = 'up'
		logicalStem = parentDir
	} else {
		logicalStem = fileName.replace(/\.(?:sql|ts|js|mjs)$/i, '')
	}

	const dirPrefixMatch = parentDir.match(/^(V?\d+(?:\.\d+)*|\d{4}-\d{2}-\d{2}(?:[-_]\d{6})?)[_-]/i)
	const stemPrefixMatch = logicalStem.match(/^(V?\d+(?:\.\d+)*|\d{4}-\d{2}-\d{2}(?:[-_]\d{6})?)[_-]/i)
	const pureDigitsMatch = logicalStem.match(/^(\d{4,})$/)

	const rawPrefix = stemPrefixMatch?.[1] || dirPrefixMatch?.[1] || pureDigitsMatch?.[1]
	const segments = rawPrefix ? parsePrefixSegments(rawPrefix) : []
	const inMigrationDir = MIGRATION_DIR_RE.test(normalized) && !SEED_DIR_RE.test(normalized)
	const isMigration = Boolean(
		inMigrationDir ||
		segments.length > 0 ||
		directionHint !== 'both'
	)

	let logicalId = normalized
	if (/^(?:up|down|migration)\.(?:sql|ts|js|mjs)$/i.test(fileName) && parts.length > 1) {
		logicalId = parts.slice(0, -1).join('/')
	} else {
		logicalId = normalized.replace(/(?:\.(?:up|down))?\.(?:sql|ts|js|mjs)$/i, '')
	}

	return {
		isMigration,
		id: logicalId,
		name: logicalStem,
		numericPrefix: rawPrefix,
		segments,
		directionHint
	}
}

/**
 * Compares two migration path infos deterministically by numeric/timestamp segments then path.
 */
export function compareMigrationInfos(
	a: Pick<IMigrationPathInfo, 'segments' | 'id'>,
	b: Pick<IMigrationPathInfo, 'segments' | 'id'>
): number {
	const aHas = a.segments.length > 0
	const bHas = b.segments.length > 0
	if (aHas && !bHas) return -1
	if (!aHas && bHas) return 1

	const minLen = Math.min(a.segments.length, b.segments.length)
	for (let i = 0; i < minLen; i++) {
		if (a.segments[i] < b.segments[i]) return -1
		if (a.segments[i] > b.segments[i]) return 1
	}
	if (a.segments.length !== b.segments.length) {
		return a.segments.length - b.segments.length
	}
	return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

function splitSqlUpDownSections(
	relPath: string,
	content: string
): {
	hasMarkers: boolean
	fileDirection: 'up' | 'down' | 'both'
	upContent: string
	downContent: string
	upLineRange?: { lineStart: number; lineEnd: number }
	downLineRange?: { lineStart: number; lineEnd: number }
} {
	const pathInfo = parseMigrationPrefix(relPath)
	const lines = content.split('\n')
	let hasUpMarker = false
	let hasDownMarker = false
	for (const line of lines) {
		if (UP_MARKER_RE.test(line)) hasUpMarker = true
		if (DOWN_MARKER_RE.test(line)) hasDownMarker = true
	}

	if (!hasUpMarker && !hasDownMarker) {
		if (pathInfo.directionHint === 'down') {
			return {
				hasMarkers: false,
				fileDirection: 'down',
				upContent: '',
				downContent: content,
				downLineRange: { lineStart: 1, lineEnd: lines.length }
			}
		}
		return {
			hasMarkers: false,
			fileDirection: pathInfo.directionHint,
			upContent: content,
			downContent: '',
			upLineRange: { lineStart: 1, lineEnd: lines.length }
		}
	}

	const upLines: string[] = []
	const downLines: string[] = []
	let section: 'up' | 'down' | 'none' = 'none'
	let upStart = 0
	let upEnd = 0
	let downStart = 0
	let downEnd = 0

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]
		const lineNo = i + 1
		if (UP_MARKER_RE.test(line)) {
			section = 'up'
			upLines.push('')
			downLines.push('')
			continue
		}
		if (DOWN_MARKER_RE.test(line)) {
			section = 'down'
			upLines.push('')
			downLines.push('')
			continue
		}
		if (section === 'down') {
			upLines.push('')
			downLines.push(line)
			if (!downStart) downStart = lineNo
			downEnd = lineNo
		} else {
			upLines.push(line)
			downLines.push('')
			if (line.trim()) {
				if (!upStart) upStart = lineNo
				upEnd = lineNo
			}
		}
	}

	return {
		hasMarkers: true,
		fileDirection: hasUpMarker && hasDownMarker ? 'both' : hasDownMarker ? 'down' : 'up',
		upContent: upLines.join('\n'),
		downContent: downLines.join('\n'),
		upLineRange: upStart ? { lineStart: upStart, lineEnd: upEnd } : undefined,
		downLineRange: downStart ? { lineStart: downStart, lineEnd: downEnd } : undefined
	}
}

function summarizeSqlOperations(sanitizedSql: string): string[] {
	const ops: string[] = []
	const stmtRegex = /\b(CREATE\s+(?:OR\s+REPLACE\s+)?(?:UNIQUE\s+)?(?:TABLE|VIEW|INDEX|TYPE|TRIGGER|POLICY)|ALTER\s+(?:TABLE|TYPE)|DROP\s+(?:TABLE|VIEW|INDEX|TYPE|TRIGGER|POLICY))\s+([^\n;(]+)/gi
	let m: RegExpExecArray | null
	while ((m = stmtRegex.exec(sanitizedSql)) !== null) {
		const verb = m[1].replace(/\s+/g, ' ').trim().toUpperCase()
		const targetPart = identifiersOnly(m[2].replace(/\s+/g, ' ').trim()).slice(0, 80)
		ops.push(`${verb} ${targetPart}`.trim())
	}
	return ops
}

function extractSqlEnumValues(rawBody: string): string[] {
	const values: string[] = []
	const valRegex = /'((?:''|[^'])*)'/g
	let vm: RegExpExecArray | null
	while ((vm = valRegex.exec(rawBody)) !== null) {
		values.push(vm[1].replace(/''/g, "'"))
	}
	return values
}

function parseAlterAction(
	relPath: string,
	tableName: string,
	rawAction: string,
	line: number,
	direction: 'up' | 'down'
): IDatabaseAlteration {
	const cleanStmt = identifiersOnly(`ALTER TABLE ${tableName} ${rawAction}`)
		.replace(/^ALTER TABLE \S+\s*/i, '')
		.trim()

	let kind: string | undefined
	let columnName: string | undefined
	let columnType: string | undefined
	let newColumnName: string | undefined
	let isNullable: boolean | undefined
	let isUnique: boolean | undefined
	let references: string | undefined

	const addColMatch = rawAction.match(/\bADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_"`[\]]+)\s+([a-zA-Z0-9_]+(?:\s*\([^)]*\))?)(.*)$/is)
	if (addColMatch && !/^\s*ADD\s+(?:CONSTRAINT|PRIMARY|FOREIGN|UNIQUE|CHECK)\b/i.test(rawAction)) {
		kind = 'add-column'
		columnName = cleanIdentifier(addColMatch[1])
		columnType = addColMatch[2].trim()
		const rest = addColMatch[3] || ''
		isNullable = /\bNOT\s+NULL\b/i.test(rest) ? false : true
		isUnique = /\bUNIQUE\b/i.test(rest) || undefined
		const refMatch = rest.match(/\bREFERENCES\s+([a-zA-Z0-9_."`[\]]+)(?:\s*\(([^)]+)\))?/i)
		if (refMatch) {
			const targetTable = cleanIdentifier(refMatch[1])
			const targetCol = refMatch[2] ? cleanIdentifier(refMatch[2]) : 'id'
			references = `${targetTable}.${targetCol}`
		}
	} else if (/\bDROP\s+(?:COLUMN\s+)?/i.test(rawAction)) {
		kind = 'drop-column'
		const dropMatch = rawAction.match(/\bDROP\s+(?:COLUMN\s+)?(?:IF\s+EXISTS\s+)?([a-zA-Z0-9_"`[\]]+)/i)
		if (dropMatch) columnName = cleanIdentifier(dropMatch[1])
	} else if (/\bRENAME\s+(?:COLUMN\s+)?([a-zA-Z0-9_"`[\]]+)\s+TO\s+([a-zA-Z0-9_"`[\]]+)/i.test(rawAction)) {
		const renMatch = rawAction.match(/\bRENAME\s+(?:COLUMN\s+)?([a-zA-Z0-9_"`[\]]+)\s+TO\s+([a-zA-Z0-9_"`[\]]+)/i)!
		kind = 'rename-column'
		columnName = cleanIdentifier(renMatch[1])
		newColumnName = cleanIdentifier(renMatch[2])
	} else if (/\bRENAME\s+TO\s+([a-zA-Z0-9_"`[\]]+)/i.test(rawAction)) {
		const renTableMatch = rawAction.match(/\bRENAME\s+TO\s+([a-zA-Z0-9_"`[\]]+)/i)!
		kind = 'rename-table'
		newColumnName = cleanIdentifier(renTableMatch[1])
	} else if (/\b(?:ALTER|MODIFY)\s+(?:COLUMN\s+)?([a-zA-Z0-9_"`[\]]+)\s+(?:SET\s+DATA\s+)?TYPE\s+([a-zA-Z0-9_]+(?:\s*\([^)]*\))?)/i.test(rawAction)) {
		const alterTypeMatch = rawAction.match(/\b(?:ALTER|MODIFY)\s+(?:COLUMN\s+)?([a-zA-Z0-9_"`[\]]+)\s+(?:SET\s+DATA\s+)?TYPE\s+([a-zA-Z0-9_]+(?:\s*\([^)]*\))?)/i)!
		kind = 'alter-column'
		columnName = cleanIdentifier(alterTypeMatch[1])
		columnType = alterTypeMatch[2].trim()
	} else if (/\bMODIFY\s+(?:COLUMN\s+)?([a-zA-Z0-9_"`[\]]+)\s+([a-zA-Z0-9_]+(?:\s*\([^)]*\))?)(.*)$/is.test(rawAction)) {
		const modMatch = rawAction.match(/\bMODIFY\s+(?:COLUMN\s+)?([a-zA-Z0-9_"`[\]]+)\s+([a-zA-Z0-9_]+(?:\s*\([^)]*\))?)(.*)$/is)!
		kind = 'alter-column'
		columnName = cleanIdentifier(modMatch[1])
		columnType = modMatch[2].trim()
		isNullable = /\bNOT\s+NULL\b/i.test(modMatch[3] || '') ? false : true
	} else if (/\bALTER\s+(?:COLUMN\s+)?([a-zA-Z0-9_"`[\]]+)\s+SET\s+NOT\s+NULL\b/i.test(rawAction)) {
		const m = rawAction.match(/\bALTER\s+(?:COLUMN\s+)?([a-zA-Z0-9_"`[\]]+)\s+SET\s+NOT\s+NULL\b/i)!
		kind = 'alter-column'
		columnName = cleanIdentifier(m[1])
		isNullable = false
	} else if (/\bALTER\s+(?:COLUMN\s+)?([a-zA-Z0-9_"`[\]]+)\s+DROP\s+NOT\s+NULL\b/i.test(rawAction)) {
		const m = rawAction.match(/\bALTER\s+(?:COLUMN\s+)?([a-zA-Z0-9_"`[\]]+)\s+DROP\s+NOT\s+NULL\b/i)!
		kind = 'alter-column'
		columnName = cleanIdentifier(m[1])
		isNullable = true
	} else if (/\bENABLE\s+ROW\s+LEVEL\s+SECURITY\b/i.test(rawAction)) {
		kind = 'enable-rls'
	} else if (/\bDISABLE\s+ROW\s+LEVEL\s+SECURITY\b/i.test(rawAction)) {
		kind = 'disable-rls'
	} else if (/\bRENAME\s+COLUMN\b/i.test(rawAction)) {
		kind = 'rename-column'
	}

	return {
		filePath: relPath,
		line,
		tableName,
		statement: cleanStmt,
		kind,
		columnName,
		columnType,
		newColumnName,
		direction,
		isNullable,
		isUnique,
		references
	}
}

/**
 * Extracts SQL DDL schemas, alterations, indexes, enums, triggers, RLS policies,
 * seed insert counts, and migration up/down lineage from a .sql file.
 */
export function analyzeSqlFile(
	relPath: string,
	content: string,
	options?: { deadlineMs?: number }
): ISqlAnalysisResult {
	const deadlineMs = options?.deadlineMs
	const isTimedOut = (): boolean => deadlineMs !== undefined && Date.now() >= deadlineMs
	const tables: IDatabaseTableFact[] = []
	const alterations: IDatabaseAlteration[] = []
	const seedInserts: Record<string, number> = {}
	const indexes: IDatabaseIndexFact[] = []
	const enums: IDatabaseEnumFact[] = []
	const triggers: IDatabaseTriggerFact[] = []
	const policies: IDatabaseRlsPolicyFact[] = []

	if (!content || !content.trim() || isTimedOut()) {
		return { tables, alterations, seedInserts, indexes, enums, triggers, policies }
	}

	const pathInfo = parseMigrationPrefix(relPath)
	const split = splitSqlUpDownSections(relPath, content)

	if (split.upContent.trim()) {
		const sanitized = sanitizeSqlPreservingLines(split.upContent)
		const commentStripped = stripSqlCommentsPreservingLines(split.upContent)

		const createTableRegex = /\bCREATE\s+(?:TEMPORARY\s+|TEMP\s+|UNLOGGED\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_."`[\]]+)\s*\(/gi
		let ctm: RegExpExecArray | null

		while ((ctm = createTableRegex.exec(sanitized)) !== null) {
			if (isTimedOut()) break
			const tableName = cleanIdentifier(ctm[1])
			const startIndex = ctm.index
			const bodyStartIndex = startIndex + ctm[0].length - 1
			const paren = extractBalancedParen(sanitized, bodyStartIndex)
			if (!paren) continue
			const bodyEndIndex = paren.endIndex

			const lineStart = content.slice(0, startIndex).split('\n').length
			const lineEnd = content.slice(0, bodyEndIndex).split('\n').length
			const tableBody = paren.body
			const rawDefinitions = splitTopLevelCommas(tableBody)

			const columns: IDatabaseColumn[] = []
			const primaryKeys = new Set<string>()
			const foreignKeys = new Map<string, string>()
			const uniqueCols = new Set<string>()
			const tableIndexNames: string[] = []

			for (const def of rawDefinitions) {
				const trimmed = def.trim()
				const pkMatch = trimmed.match(/\bPRIMARY\s+KEY\s*\(([^)]+)\)/i)
				if (pkMatch) {
					for (const c of pkMatch[1].split(',').map(cleanIdentifier)) primaryKeys.add(c)
					continue
				}

				const fkMatch = trimmed.match(/(?:CONSTRAINT\s+[a-zA-Z0-9_"`[\]]+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([a-zA-Z0-9_."`[\]]+)\s*(?:\(([^)]+)\))?/i)
				if (fkMatch) {
					const fkCol = cleanIdentifier(fkMatch[1])
					const targetTable = cleanIdentifier(fkMatch[2])
					const targetCol = fkMatch[3] ? cleanIdentifier(fkMatch[3]) : 'id'
					foreignKeys.set(fkCol, `${targetTable}.${targetCol}`)
					continue
				}

				const uqMatch = trimmed.match(/(?:CONSTRAINT\s+[a-zA-Z0-9_"`[\]]+\s+)?UNIQUE\s*(?:KEY|INDEX)?\s*(?:[a-zA-Z0-9_"`[\]]+\s*)?\(([^)]+)\)/i)
				if (uqMatch && /^(?:CONSTRAINT|UNIQUE)\b/i.test(trimmed)) {
					for (const c of uqMatch[1].split(',').map(cleanIdentifier)) uniqueCols.add(c)
					const inlineUqIdxMatch = trimmed.match(/^UNIQUE\s+(?:KEY|INDEX)\s+([a-zA-Z0-9_"`[\]]+)\s*\(([^)]+)\)/i)
					if (inlineUqIdxMatch) {
						const idxName = cleanIdentifier(inlineUqIdxMatch[1])
						tableIndexNames.push(idxName)
						indexes.push({
							name: idxName,
							tableName,
							columns: inlineUqIdxMatch[2].split(',').map(cleanIdentifier).filter(Boolean),
							unique: true,
							filePath: relPath,
							line: lineStart
						})
					}
					continue
				}

				const inlineIdxMatch = trimmed.match(/^(?:FULLTEXT\s+|SPATIAL\s+)?(?:INDEX|KEY)\s+([a-zA-Z0-9_"`[\]]+)\s*\(([^)]+)\)/i)
				if (inlineIdxMatch) {
					const idxName = cleanIdentifier(inlineIdxMatch[1])
					tableIndexNames.push(idxName)
					indexes.push({
						name: idxName,
						tableName,
						columns: inlineIdxMatch[2].split(',').map(cleanIdentifier).filter(Boolean),
						unique: false,
						filePath: relPath,
						line: lineStart
					})
				}
			}

			for (const def of rawDefinitions) {
				const trimmed = def.trim()
				if (/^\b(?:CONSTRAINT|PRIMARY\s+KEY|FOREIGN\s+KEY|UNIQUE|CHECK|INDEX|KEY|FULLTEXT|SPATIAL|EXCLUDE)\b/i.test(trimmed)) continue

				const colMatch = trimmed.match(/^([a-zA-Z0-9_"`[\]]+)\s+([a-zA-Z0-9_]+(?:\s*\([^)]*\))?)(.*)$/s)
				if (colMatch) {
					const colName = cleanIdentifier(colMatch[1])
					const colType = colMatch[2].trim()
					const rest = colMatch[3] || ''

					const isInlinePk = /\bPRIMARY\s+KEY\b/i.test(rest)
					const isInlineUnique = /\bUNIQUE\b/i.test(rest)
					const isInlineNotNull = /\bNOT\s+NULL\b/i.test(rest)

					let references: string | undefined
					const refMatch = rest.match(/\bREFERENCES\s+([a-zA-Z0-9_."`[\]]+)(?:\s*\(([^)]+)\))?/i)
					if (refMatch) {
						const targetTable = cleanIdentifier(refMatch[1])
						const targetCol = refMatch[2] ? cleanIdentifier(refMatch[2]) : 'id'
						references = `${targetTable}.${targetCol}`
					} else if (foreignKeys.has(colName)) {
						references = foreignKeys.get(colName)
					}

					const isPk = isInlinePk || primaryKeys.has(colName)
					const isUq = isInlineUnique || uniqueCols.has(colName)
					const isNullable = isPk ? false : isInlineNotNull ? false : true

					columns.push({
						name: colName,
						type: colType,
						isPrimaryKey: isPk || undefined,
						isUnique: isUq || undefined,
						isForeignKey: Boolean(references) || undefined,
						references,
						isNullable
					})
				}
			}

			tables.push({
				name: tableName,
				kind: 'table',
				source: 'sql',
				lineStart,
				lineEnd,
				columns,
				...(tableIndexNames.length > 0 ? { indexes: tableIndexNames } : {})
			})
		}

		const createViewRegex = /\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:TEMPORARY\s+|TEMP\s+)?VIEW\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_."`[\]]+)(?:\s*\(([^)]+)\))?\s+AS\b/gi
		let cvm: RegExpExecArray | null

		while ((cvm = createViewRegex.exec(sanitized)) !== null) {
			const viewName = cleanIdentifier(cvm[1])
			const lineStart = content.slice(0, cvm.index).split('\n').length
			const columns: IDatabaseColumn[] = cvm[2]
				? cvm[2].split(',').map(c => ({ name: cleanIdentifier(c), type: 'view-column' }))
				: []

			tables.push({
				name: viewName,
				kind: 'view',
				source: 'sql',
				lineStart,
				lineEnd: lineStart,
				columns
			})
		}

		const alterTableRegex = /\bALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?([a-zA-Z0-9_."`[\]]+)\s+([\s\S]*?)(?:;|$)/gi
		let atm: RegExpExecArray | null

		while ((atm = alterTableRegex.exec(sanitized)) !== null) {
			const tableName = cleanIdentifier(atm[1])
			const rawActionBlock = atm[2].trim()
			const line = content.slice(0, atm.index).split('\n').length
			if (!rawActionBlock) continue

			const subActions = splitTopLevelCommas(rawActionBlock)
			for (const subAction of subActions) {
				if (!subAction.trim()) continue
				alterations.push(parseAlterAction(relPath, tableName, subAction.trim(), line, 'up'))
			}
		}

		const dropTableRegex = /\bDROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?([a-zA-Z0-9_."`[\],\s]+?)(?:\s+(?:CASCADE|RESTRICT))?(?:;|$)/gi
		let dtm: RegExpExecArray | null
		while ((dtm = dropTableRegex.exec(sanitized)) !== null) {
			const line = content.slice(0, dtm.index).split('\n').length
			for (const rawName of dtm[1].split(',')) {
				const tableName = cleanIdentifier(rawName)
				if (!tableName) continue
				alterations.push({
					filePath: relPath,
					line,
					tableName,
					statement: `DROP TABLE ${tableName}`,
					kind: 'drop-table',
					direction: 'up'
				})
			}
		}

		const createIndexRegex = /\bCREATE\s+(UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?("(?:[^"]+)"|[a-zA-Z0-9_`[\]]+)\s+ON\s+(?:ONLY\s+)?([a-zA-Z0-9_."`[\]]+)\s*(?:USING\s+([a-zA-Z0-9_]+)\s*)?\(/gi
		let idxMatch: RegExpExecArray | null
		while ((idxMatch = createIndexRegex.exec(sanitized)) !== null) {
			const isUnique = Boolean(idxMatch[1])
			const idxName = cleanIdentifier(idxMatch[2])
			const tableName = cleanIdentifier(idxMatch[3])
			const method = idxMatch[4]?.toLowerCase()
			const openParenIdx = idxMatch.index + idxMatch[0].length - 1
			const paren = extractBalancedParen(sanitized, openParenIdx)
			if (!paren) continue
			const line = content.slice(0, idxMatch.index).split('\n').length
			const tail = sanitized.slice(paren.endIndex + 1, sanitized.indexOf(';', paren.endIndex + 1) === -1 ? sanitized.length : sanitized.indexOf(';', paren.endIndex + 1))
			const isPartial = /\bWHERE\b/i.test(tail)

			const cols = splitTopLevelCommas(paren.body).map(colExpr => {
				const expr = colExpr.trim().replace(/\s+(?:ASC|DESC|NULLS\s+FIRST|NULLS\s+LAST)\b.*$/i, '')
				const fnMatch = expr.match(/\(([^)]+)\)/)
				return cleanIdentifier(fnMatch ? fnMatch[1] : expr.split(/\s+/)[0])
			}).filter(Boolean)

			indexes.push({
				name: idxName,
				tableName,
				columns: cols,
				unique: isUnique || undefined,
				method,
				isPartial: isPartial || undefined,
				filePath: relPath,
				line
			})

			const matchingTable = tables.find(t => t.name === tableName)
			if (matchingTable) {
				if (!matchingTable.indexes) matchingTable.indexes = []
				if (!matchingTable.indexes.includes(idxName)) matchingTable.indexes.push(idxName)
			}
		}

		const dropIndexRegex = /\bDROP\s+INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+EXISTS\s+)?([a-zA-Z0-9_."`[\]]+)/gi
		let dim: RegExpExecArray | null
		while ((dim = dropIndexRegex.exec(sanitized)) !== null) {
			const idxName = cleanIdentifier(dim[1])
			const line = content.slice(0, dim.index).split('\n').length
			alterations.push({
				filePath: relPath,
				line,
				statement: `DROP INDEX ${idxName}`,
				kind: 'drop-index',
				columnName: idxName,
				direction: 'up'
			})
		}

		const createEnumRegex = /\bCREATE\s+TYPE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_."`[\]]+)\s+AS\s+ENUM\s*\(/gi
		let enm: RegExpExecArray | null
		while ((enm = createEnumRegex.exec(commentStripped)) !== null) {
			const enumName = cleanIdentifier(enm[1])
			const openParenIdx = enm.index + enm[0].length - 1
			const paren = extractBalancedParen(commentStripped, openParenIdx)
			if (!paren) continue
			const lineStart = content.slice(0, enm.index).split('\n').length
			const lineEnd = content.slice(0, paren.endIndex).split('\n').length
			const values = extractSqlEnumValues(paren.body)
			enums.push({
				name: enumName,
				values,
				filePath: relPath,
				lineStart,
				lineEnd
			})
		}

		const alterEnumRegex = /\bALTER\s+TYPE\s+([a-zA-Z0-9_."`[\]]+)\s+ADD\s+VALUE\s+(?:IF\s+NOT\s+EXISTS\s+)?'((?:''|[^'])*)'/gi
		let aem: RegExpExecArray | null
		while ((aem = alterEnumRegex.exec(commentStripped)) !== null) {
			const enumName = cleanIdentifier(aem[1])
			const val = aem[2].replace(/''/g, "'")
			const line = content.slice(0, aem.index).split('\n').length
			alterations.push({
				filePath: relPath,
				line,
				tableName: enumName,
				statement: `ALTER TYPE ${enumName} ADD VALUE`,
				kind: 'alter-enum',
				columnName: val,
				direction: 'up'
			})
		}

		const triggerRegex = /\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?TRIGGER\s+(?:IF\s+NOT\s+EXISTS\s+)?("(?:[^"]+)"|[a-zA-Z0-9_`[\]]+)\s+(BEFORE|AFTER|INSTEAD\s+OF)\s+((?:INSERT|UPDATE(?:\s+OF\s+[a-zA-Z0-9_,"`\s]+)?|DELETE|TRUNCATE)(?:\s+OR\s+(?:INSERT|UPDATE(?:\s+OF\s+[a-zA-Z0-9_,"`\s]+)?|DELETE|TRUNCATE))*)\s+ON\s+([a-zA-Z0-9_."`[\]]+)/gi
		let trm: RegExpExecArray | null
		while ((trm = triggerRegex.exec(sanitized)) !== null) {
			const triggerName = cleanIdentifier(trm[1])
			const timing = trm[2].replace(/\s+/g, ' ').toUpperCase()
			const events = trm[3]
				.split(/\s+OR\s+/i)
				.map(ev => ev.trim().split(/\s+/)[0].toUpperCase())
				.filter(Boolean)
			const tableName = cleanIdentifier(trm[4])
			const line = content.slice(0, trm.index).split('\n').length

			const tailEnd = sanitized.indexOf(';', trm.index + trm[0].length)
			const tail = sanitized.slice(trm.index + trm[0].length, tailEnd === -1 ? sanitized.length : tailEnd)
			const fnMatch = tail.match(/\bEXECUTE\s+(?:FUNCTION|PROCEDURE)\s+([a-zA-Z0-9_."`[\]]+)/i)
			const functionName = fnMatch ? cleanIdentifier(fnMatch[1]) : undefined

			triggers.push({
				name: triggerName,
				tableName,
				timing,
				events,
				functionName,
				filePath: relPath,
				line
			})
		}

		const dropTriggerRegex = /\bDROP\s+TRIGGER\s+(?:IF\s+EXISTS\s+)?("(?:[^"]+)"|[a-zA-Z0-9_`[\]]+)\s+ON\s+([a-zA-Z0-9_."`[\]]+)/gi
		let dtrm: RegExpExecArray | null
		while ((dtrm = dropTriggerRegex.exec(sanitized)) !== null) {
			const trigName = cleanIdentifier(dtrm[1])
			const tableName = cleanIdentifier(dtrm[2])
			const line = content.slice(0, dtrm.index).split('\n').length
			alterations.push({
				filePath: relPath,
				line,
				tableName,
				statement: `DROP TRIGGER ${trigName} ON ${tableName}`,
				kind: 'drop-trigger',
				columnName: trigName,
				direction: 'up'
			})
		}

		const policyRegex = /\bCREATE\s+POLICY\s+("(?:[^"]+)"|[a-zA-Z0-9_`[\]]+)\s+ON\s+([a-zA-Z0-9_."`[\]]+)([\s\S]*?)(?:;|$)/gi
		let polMatch: RegExpExecArray | null
		while ((polMatch = policyRegex.exec(sanitized)) !== null) {
			const policyName = cleanIdentifier(polMatch[1])
			const tableName = cleanIdentifier(polMatch[2])
			const tail = polMatch[3] || ''
			const line = content.slice(0, polMatch.index).split('\n').length

			const permMatch = tail.match(/\bAS\s+(PERMISSIVE|RESTRICTIVE)\b/i)
			const permissive = permMatch ? permMatch[1].toUpperCase() === 'PERMISSIVE' : undefined
			const cmdMatch = tail.match(/\bFOR\s+(ALL|SELECT|INSERT|UPDATE|DELETE)\b/i)
			const command = cmdMatch ? cmdMatch[1].toUpperCase() : undefined
			const rolesMatch = tail.match(/\bTO\s+([a-zA-Z0-9_,"`\s]+?)(?=\s+\bUSING\b|\s+\bWITH\b|\s*$)/i)
			const roles = rolesMatch
				? rolesMatch[1].split(',').map(cleanIdentifier).filter(Boolean)
				: undefined

			policies.push({
				name: policyName,
				tableName,
				command,
				roles: roles && roles.length > 0 ? roles : undefined,
				permissive,
				filePath: relPath,
				line
			})
		}

		const dropPolicyRegex = /\bDROP\s+POLICY\s+(?:IF\s+EXISTS\s+)?("(?:[^"]+)"|[a-zA-Z0-9_`[\]]+)\s+ON\s+([a-zA-Z0-9_."`[\]]+)/gi
		let dpm: RegExpExecArray | null
		while ((dpm = dropPolicyRegex.exec(sanitized)) !== null) {
			const polName = cleanIdentifier(dpm[1])
			const tableName = cleanIdentifier(dpm[2])
			const line = content.slice(0, dpm.index).split('\n').length
			alterations.push({
				filePath: relPath,
				line,
				tableName,
				statement: `DROP POLICY ${polName} ON ${tableName}`,
				kind: 'drop-policy',
				columnName: polName,
				direction: 'up'
			})
		}

		const insertRegex = /\bINSERT\s+INTO\s+([a-zA-Z0-9_."`[\]]+)/gi
		let insMatch: RegExpExecArray | null
		while ((insMatch = insertRegex.exec(sanitized)) !== null) {
			const tableName = cleanIdentifier(insMatch[1])
			seedInserts[tableName] = (seedInserts[tableName] || 0) + 1
		}
	}

	let migration: IMigrationFact | undefined
	if (pathInfo.isMigration || split.hasMarkers) {
		const upOps: string[] = []
		if (split.upContent.trim()) {
			const sanitizedUp = sanitizeSqlPreservingLines(split.upContent)
			upOps.push(...summarizeSqlOperations(sanitizedUp))
		}
		const downOps: string[] = []
		if (split.downContent.trim()) {
			const sanitizedDown = sanitizeSqlPreservingLines(split.downContent)
			downOps.push(...summarizeSqlOperations(sanitizedDown))
		}

		const upStep: IMigrationLineageStep | undefined = split.upContent.trim()
			? {
					direction: 'up',
					filePath: relPath,
					lineStart: split.upLineRange?.lineStart,
					lineEnd: split.upLineRange?.lineEnd,
					runner: 'sql',
					operations: upOps
				}
			: undefined

		const downStep: IMigrationLineageStep | undefined = split.downContent.trim()
			? {
					direction: 'down',
					filePath: relPath,
					lineStart: split.downLineRange?.lineStart,
					lineEnd: split.downLineRange?.lineEnd,
					runner: 'sql',
					operations: downOps
				}
			: undefined

		const tablesCreated = Array.from(new Set(tables.filter(t => t.kind === 'table').map(t => t.name)))
		const tablesAltered = Array.from(new Set(
			alterations
				.filter(a => a.direction !== 'down' && a.kind !== 'drop-table' && a.tableName)
				.map(a => a.tableName!)
		))
		const tablesDropped = Array.from(new Set(
			alterations
				.filter(a => a.direction !== 'down' && a.kind === 'drop-table' && a.tableName)
				.map(a => a.tableName!)
		))

		migration = {
			id: pathInfo.id,
			numericPrefix: pathInfo.numericPrefix,
			name: pathInfo.name,
			filePath: relPath,
			runner: 'sql',
			direction: upStep && downStep ? 'both' : downStep ? 'down' : 'up',
			...(upStep ? { up: upStep } : {}),
			...(downStep ? { down: downStep } : {}),
			tablesCreated,
			tablesAltered,
			tablesDropped
		}
	}

	return { tables, alterations, seedInserts, indexes, enums, triggers, policies, migration }
}

function applyAlterationToEffectiveTable(
	effectiveMap: Map<string, IEffectiveTableSchema>,
	alt: IDatabaseAlteration,
	enums: IDatabaseEnumFact[],
	migrationId?: string
): void {
	if (alt.direction === 'down') return

	if (alt.kind === 'alter-enum' && alt.tableName && alt.columnName) {
		const enumFact = enums.find(e => e.name.toLowerCase() === alt.tableName!.toLowerCase())
		if (enumFact && !enumFact.values.includes(alt.columnName)) {
			enumFact.values.push(alt.columnName)
		}
		return
	}

	if (alt.kind === 'drop-index' && alt.columnName) {
		for (const table of effectiveMap.values()) {
			if (table.indexes) {
				table.indexes = table.indexes.filter(i => i !== alt.columnName)
			}
			if (table.indexFacts) {
				table.indexFacts = table.indexFacts.filter(i => i.name !== alt.columnName)
			}
		}
		return
	}

	if (!alt.tableName) return
	const tableKey = Array.from(effectiveMap.keys()).find(k => k.toLowerCase() === alt.tableName!.toLowerCase())

	if (alt.kind === 'drop-trigger' && alt.columnName && tableKey) {
		const t = effectiveMap.get(tableKey)!
		if (t.triggers) t.triggers = t.triggers.filter(tr => tr.name !== alt.columnName)
		return
	}

	if (alt.kind === 'drop-policy' && alt.columnName && tableKey) {
		const t = effectiveMap.get(tableKey)!
		if (t.policies) t.policies = t.policies.filter(p => p.name !== alt.columnName)
		return
	}

	let table = tableKey ? effectiveMap.get(tableKey) : undefined
	if (!table && alt.kind !== 'drop-table') {
		table = {
			name: alt.tableName,
			kind: 'table',
			source: 'sql',
			filePath: alt.filePath,
			lineStart: alt.line,
			lineEnd: alt.line,
			columns: [],
			appliedMigrations: []
		}
		effectiveMap.set(alt.tableName, table)
	}
	if (!table) return

	if (migrationId && !table.appliedMigrations.includes(migrationId)) {
		table.appliedMigrations.push(migrationId)
	}

	switch (alt.kind) {
		case 'add-column': {
			if (!alt.columnName) break
			const existing = table.columns.find(c => c.name.toLowerCase() === alt.columnName!.toLowerCase())
			const nextCol: IDatabaseColumn = {
				name: alt.columnName,
				type: alt.columnType || 'unknown',
				isNullable: alt.isNullable ?? true,
				isUnique: alt.isUnique,
				isForeignKey: Boolean(alt.references) || undefined,
				references: alt.references
			}
			if (existing) {
				Object.assign(existing, nextCol)
			} else {
				table.columns.push(nextCol)
			}
			break
		}
		case 'drop-column': {
			if (!alt.columnName) break
			table.columns = table.columns.filter(c => c.name.toLowerCase() !== alt.columnName!.toLowerCase())
			break
		}
		case 'rename-column': {
			if (!alt.columnName || !alt.newColumnName) break
			const existing = table.columns.find(c => c.name.toLowerCase() === alt.columnName!.toLowerCase())
			if (existing) existing.name = alt.newColumnName
			break
		}
		case 'alter-column': {
			if (!alt.columnName) break
			const existing = table.columns.find(c => c.name.toLowerCase() === alt.columnName!.toLowerCase())
			if (existing) {
				if (alt.columnType) existing.type = alt.columnType
				if (alt.isNullable !== undefined) existing.isNullable = alt.isNullable
			}
			break
		}
		case 'enable-rls':
			table.rlsEnabled = true
			break
		case 'disable-rls':
			table.rlsEnabled = false
			break
		case 'rename-table': {
			if (!alt.newColumnName) break
			effectiveMap.delete(table.name)
			table.name = alt.newColumnName
			effectiveMap.set(alt.newColumnName, table)
			break
		}
		case 'drop-table':
			table.droppedIn = alt.filePath
			break
	}
}

/**
 * Deterministically orders SQL and JS/TS migrations by numeric/timestamp prefix
 * and replays forward DDL operations to compute effective post-migration schemas.
 */
export function computeEffectiveSchemas(files: Map<string, IFileRecord>): {
	migrations: IMigrationTimelineEntry[]
	effectiveTables: IEffectiveTableSchema[]
	indexes: IDatabaseIndexFact[]
	enums: IDatabaseEnumFact[]
	triggers: IDatabaseTriggerFact[]
	policies: IDatabaseRlsPolicyFact[]
} {
	const baselineFiles: Array<{ filePath: string; db: NonNullable<IFileRecord['facts']['database']> }> = []
	const migrationGroupMap = new Map<string, {
		info: IMigrationPathInfo
		files: Array<{ filePath: string; db: NonNullable<IFileRecord['facts']['database']>; migration: IMigrationFact }>
	}>()

	const sortedPaths = Array.from(files.keys()).sort()
	for (const filePath of sortedPaths) {
		const rec = files.get(filePath)!
		if (rec.facts.kind === 'test' || rec.facts.kind === 'todo') continue
		const db = rec.facts.database
		if (!db) continue

		if (db.migration) {
			const mig = db.migration
			const info = parseMigrationPrefix(filePath)
			const groupKey = `${mig.runner}:${mig.id}`
			let group = migrationGroupMap.get(groupKey)
			if (!group) {
				group = { info: { ...info, id: mig.id, name: mig.name, numericPrefix: mig.numericPrefix }, files: [] }
				migrationGroupMap.set(groupKey, group)
			}
			group.files.push({ filePath, db, migration: mig })
		} else if (rec.facts.kind === 'sql') {
			baselineFiles.push({ filePath, db })
		}
	}

	const sortedGroups = Array.from(migrationGroupMap.values()).sort((a, b) => compareMigrationInfos(a.info, b.info))

	const effectiveMap = new Map<string, IEffectiveTableSchema>()
	const allIndexes: IDatabaseIndexFact[] = []
	const allEnums: IDatabaseEnumFact[] = []
	const allTriggers: IDatabaseTriggerFact[] = []
	const allPolicies: IDatabaseRlsPolicyFact[] = []

	const applyFileDdl = (filePath: string, db: NonNullable<IFileRecord['facts']['database']>, migrationId?: string) => {
		if (db.enums) {
			for (const e of db.enums) {
				const existingEnum = allEnums.find(x => x.name.toLowerCase() === e.name.toLowerCase())
				if (existingEnum) {
					existingEnum.values = Array.from(new Set([...existingEnum.values, ...e.values]))
				} else {
					allEnums.push({ ...e, values: [...e.values] })
				}
			}
		}

		if (db.schemas) {
			for (const s of db.schemas) {
				if (s.source !== 'sql' && !db.migration) continue
				const existingKey = Array.from(effectiveMap.keys()).find(k => k.toLowerCase() === s.name.toLowerCase())
				if (!existingKey) {
					effectiveMap.set(s.name, {
						...s,
						columns: s.columns.map(c => ({ ...c })),
						indexes: s.indexes ? [...s.indexes] : undefined,
						filePath,
						appliedMigrations: migrationId ? [migrationId] : []
					})
				} else {
					const existing = effectiveMap.get(existingKey)!
					if (existing.droppedIn) {
						// Recreated after drop
						effectiveMap.set(existingKey, {
							...s,
							columns: s.columns.map(c => ({ ...c })),
							indexes: s.indexes ? [...s.indexes] : undefined,
							filePath,
							appliedMigrations: migrationId ? [...existing.appliedMigrations, migrationId] : existing.appliedMigrations
						})
					} else if (migrationId && !existing.appliedMigrations.includes(migrationId)) {
						existing.appliedMigrations.push(migrationId)
					}
				}
			}
		}

		if (db.alterations) {
			for (const alt of db.alterations) {
				applyAlterationToEffectiveTable(effectiveMap, alt, allEnums, migrationId)
			}
		}

		if (db.indexes) {
			for (const idx of db.indexes) {
				allIndexes.push(idx)
				const key = Array.from(effectiveMap.keys()).find(k => k.toLowerCase() === idx.tableName.toLowerCase())
				if (key) {
					const t = effectiveMap.get(key)!
					if (!t.indexes) t.indexes = []
					if (!t.indexes.includes(idx.name)) t.indexes.push(idx.name)
					if (!t.indexFacts) t.indexFacts = []
					t.indexFacts.push(idx)
				}
			}
		}

		if (db.triggers) {
			for (const tr of db.triggers) {
				allTriggers.push(tr)
				const key = Array.from(effectiveMap.keys()).find(k => k.toLowerCase() === tr.tableName.toLowerCase())
				if (key) {
					const t = effectiveMap.get(key)!
					if (!t.triggers) t.triggers = []
					t.triggers.push(tr)
				}
			}
		}

		if (db.policies) {
			for (const pol of db.policies) {
				allPolicies.push(pol)
				const key = Array.from(effectiveMap.keys()).find(k => k.toLowerCase() === pol.tableName.toLowerCase())
				if (key) {
					const t = effectiveMap.get(key)!
					if (!t.policies) t.policies = []
					t.policies.push(pol)
				}
			}
		}
	}

	for (const base of baselineFiles) {
		applyFileDdl(base.filePath, base.db)
	}

	const migrations: IMigrationTimelineEntry[] = []
	for (let i = 0; i < sortedGroups.length; i++) {
		const group = sortedGroups[i]
		let upStep: IMigrationLineageStep | undefined
		let downStep: IMigrationLineageStep | undefined
		const tablesCreatedSet = new Set<string>()
		const tablesAlteredSet = new Set<string>()
		const tablesDroppedSet = new Set<string>()
		let primaryFilePath = group.files[0].filePath
		const runner = group.files[0].migration.runner

		// Apply up files before down files inside the same migration group
		const orderedGroupFiles = [...group.files].sort((a, b) => {
			if (a.migration.direction === 'up' && b.migration.direction === 'down') return -1
			if (a.migration.direction === 'down' && b.migration.direction === 'up') return 1
			return a.filePath < b.filePath ? -1 : a.filePath > b.filePath ? 1 : 0
		})

		for (const item of orderedGroupFiles) {
			const mig = item.migration
			if (mig.up) {
				upStep = mig.up
				primaryFilePath = mig.up.filePath
			}
			if (mig.down) {
				downStep = mig.down
			}
			for (const t of mig.tablesCreated || []) tablesCreatedSet.add(t)
			for (const t of mig.tablesAltered || []) tablesAlteredSet.add(t)
			for (const t of mig.tablesDropped || []) tablesDroppedSet.add(t)

			if (mig.direction !== 'down') {
				applyFileDdl(item.filePath, item.db, mig.id)
			}
		}

		migrations.push({
			order: i + 1,
			id: group.info.id,
			numericPrefix: group.info.numericPrefix,
			name: group.info.name,
			runner,
			filePath: primaryFilePath,
			...(upStep ? { up: upStep } : {}),
			...(downStep ? { down: downStep } : {}),
			tablesCreated: Array.from(tablesCreatedSet),
			tablesAltered: Array.from(tablesAlteredSet),
			tablesDropped: Array.from(tablesDroppedSet)
		})
	}

	return {
		migrations,
		effectiveTables: Array.from(effectiveMap.values()),
		indexes: allIndexes,
		enums: allEnums,
		triggers: allTriggers,
		policies: allPolicies
	}
}

function stripJsCommentsPreservingLines(input: string): string {
	let out = ''
	let i = 0
	let inQuote: string | null = null

	while (i < input.length) {
		const ch = input[i]
		const next = i + 1 < input.length ? input[i + 1] : ''
		const prev = i > 0 ? input[i - 1] : ''

		if (inQuote) {
			out += ch
			if (ch === inQuote && prev !== '\\') inQuote = null
			i++
			continue
		}

		if (ch === '"' || ch === "'" || ch === '`') {
			inQuote = ch
			out += ch
			i++
			continue
		}

		if (ch === '/' && next === '/') {
			while (i < input.length && input[i] !== '\n') {
				out += ' '
				i++
			}
			continue
		}

		if (ch === '/' && next === '*') {
			out += '  '
			i += 2
			while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) {
				out += input[i] === '\n' ? '\n' : ' '
				i++
			}
			if (i < input.length) {
				out += '  '
				i += 2
			}
			continue
		}

		out += ch
		i++
	}

	return out
}

export function analyzeEmbeddedQueries(
	relPath: string,
	rawContent: string
): { queries: IEmbeddedQueryFact[] } {
	const queries: IEmbeddedQueryFact[] = []
	if (!rawContent) return { queries }
	const content = stripJsCommentsPreservingLines(rawContent)

	const sqlTaggedRegex = /\b(?:sql|SQL)\s*`([\s\S]*?)`/g
	let tagMatch: RegExpExecArray | null
	while ((tagMatch = sqlTaggedRegex.exec(content)) !== null) {
		const body = tagMatch[1]
		const line = content.slice(0, tagMatch.index).split('\n').length
		const isDynamic = body.includes('${')
		const opMatch = body.match(/\b(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i)
		const operation = opMatch ? opMatch[1].toUpperCase() : 'SQL'
		const fromMatch = body.match(/\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-zA-Z0-9_."`[\]$]+)/i)
		if (fromMatch) {
			const target = cleanIdentifier(fromMatch[1])
			queries.push({
				kind: 'sql',
				operation,
				target,
				filePath: relPath,
				line,
				confidence: isDynamic || target.startsWith('$') ? 'dynamic' : 'resolved',
				rawSnippet: identifiersOnly(body.slice(0, 100))
			})
		}
	}

	const queryCallRegex = /\b(?:db|pool|client|knex)\.(?:query|raw|\$queryRaw)\s*\(\s*(['"`])([\s\S]*?)\1/g
	let qcm: RegExpExecArray | null
	while ((qcm = queryCallRegex.exec(content)) !== null) {
		const body = qcm[2]
		const line = content.slice(0, qcm.index).split('\n').length
		const opMatch = body.match(/\b(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i)
		const operation = opMatch ? opMatch[1].toUpperCase() : 'SQL'
		const fromMatch = body.match(/\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-zA-Z0-9_."`[\]$]+)/i)
		if (fromMatch) {
			const target = cleanIdentifier(fromMatch[1])
			queries.push({
				kind: 'sql',
				operation,
				target,
				filePath: relPath,
				line,
				confidence: target.includes('$') || target.includes('+') ? 'dynamic' : 'resolved',
				rawSnippet: identifiersOnly(body.slice(0, 100))
			})
		}
	}

	const sqlLiteralRegex = /(['"`])\s*(SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+([\s\S]*?)\1/g
	let litMatch: RegExpExecArray | null
	while ((litMatch = sqlLiteralRegex.exec(content)) !== null) {
		const fullStmt = `${litMatch[2]} ${litMatch[3]}`
		const line = content.slice(0, litMatch.index).split('\n').length
		const fromMatch = fullStmt.match(/\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-zA-Z0-9_."`[\]$]+)/i)
		if (fromMatch) {
			const target = cleanIdentifier(fromMatch[1])
			if (!queries.some(q => q.filePath === relPath && q.line === line && q.target === target)) {
				queries.push({
					kind: 'sql',
					operation: litMatch[2].split(/\s+/)[0].toUpperCase(),
					target,
					filePath: relPath,
					line,
					confidence: target.includes('$') || target.includes('+') ? 'dynamic' : 'resolved',
					rawSnippet: identifiersOnly(fullStmt.slice(0, 100))
				})
			}
		}
	}

	const mongoRegex = /\b(?:db|client\.db\([^)]*\)|mongoose\.connection)\.collection\s*\(\s*(['"`])([^'"`\r\n]+)\1\s*\)(?:\s*\.\s*([a-zA-Z0-9_$]+))?/g
	let mm: RegExpExecArray | null
	while ((mm = mongoRegex.exec(content)) !== null) {
		const collectionName = mm[2]
		const operation = mm[3] || 'collection'
		const line = content.slice(0, mm.index).split('\n').length
		const isDynamic = collectionName.includes('${') || collectionName.includes('+')
		queries.push({
			kind: 'mongodb',
			operation,
			target: collectionName,
			filePath: relPath,
			line,
			confidence: isDynamic ? 'dynamic' : 'resolved'
		})
	}

	const firestoreRegex = /\b(?:firestore|firebase)\.collection\s*\(\s*(['"`])([^'"`\r\n]+)\1\s*\)|collection\s*\(\s*(?:db|firestore)\s*,\s*(['"`])([^'"`\r\n]+)\3\s*\)/g
	let fm: RegExpExecArray | null
	while ((fm = firestoreRegex.exec(content)) !== null) {
		const collectionName = fm[2] || fm[4]
		const line = content.slice(0, fm.index).split('\n').length
		const isDynamic = collectionName.includes('${') || collectionName.includes('+')
		queries.push({
			kind: 'firestore',
			operation: 'collection',
			target: collectionName,
			filePath: relPath,
			line,
			confidence: isDynamic ? 'dynamic' : 'resolved'
		})
	}

	const supabaseRegex = /(?:supabase|client)\.from\s*\(\s*(['"`])([^'"`\r\n]+)\1\s*\)/g
	let sm: RegExpExecArray | null
	while ((sm = supabaseRegex.exec(content)) !== null) {
		const tableName = sm[2]
		const line = content.slice(0, sm.index).split('\n').length
		const isDynamic = tableName.includes('${') || tableName.includes('+')
		queries.push({
			kind: 'supabase',
			operation: 'from',
			target: tableName,
			filePath: relPath,
			line,
			confidence: isDynamic ? 'dynamic' : 'resolved'
		})
	}

	const dynamoRegex = /TableName:\s*(['"`])([^'"`\r\n]+)\1/g
	let dm: RegExpExecArray | null
	while ((dm = dynamoRegex.exec(content)) !== null) {
		const tableName = dm[2]
		const line = content.slice(0, dm.index).split('\n').length
		const isDynamic = tableName.includes('${') || tableName.includes('+')
		queries.push({
			kind: 'dynamodb',
			operation: 'query',
			target: tableName,
			filePath: relPath,
			line,
			confidence: isDynamic ? 'dynamic' : 'resolved'
		})
	}

	const redisRegex = /\b(?:redis|redisClient|kv)\.(get|set|hget|hset|del|hdel|incr|decr|mget|mset|keys)\s*\(\s*(['"`])([^'"`\r\n]+)\2/g
	let rm: RegExpExecArray | null
	while ((rm = redisRegex.exec(content)) !== null) {
		const op = rm[1]
		const rawKey = rm[3]
		const line = content.slice(0, rm.index).split('\n').length
		const prefix = rawKey.includes(':') ? `${rawKey.split(':')[0]}:*` : rawKey
		const isDynamic = rawKey.includes('${') || rawKey.includes('+')
		queries.push({
			kind: 'redis',
			operation: op,
			target: prefix,
			filePath: relPath,
			line,
			confidence: isDynamic ? 'dynamic' : 'resolved'
		})
	}

	return { queries }
}

