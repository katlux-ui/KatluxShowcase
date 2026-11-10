/**
 * Fast zero-dependency scanner for SQL DDL (.sql files), embedded SQL, and NoSQL queries.
 *
 * Strict security & privacy rules:
 * - Identifiers only (tables, views, columns, indexes, collections, key prefixes).
 * - Comments, string literals, and numeric values are stripped.
 * - Seed data is summarized only as "N INSERT statements into <table>".
 * - Literal values and fake secrets are NEVER extracted or returned.
 */

import { identifiersOnly } from '../redact.js'
import type {
	IDatabaseTableFact,
	IDatabaseColumn,
	IDatabaseAlteration,
	IEmbeddedQueryFact,
	TConfidence
} from '../types.js'

/**
 * Strips quotes or bracket delimiters from SQL / NoSQL identifiers.
 * Handles "users", `users`, [users], public.users -> users.
 */
export function cleanIdentifier(raw: string): string {
	if (!raw) return ''
	let trimmed = raw.trim()
	// If schema-qualified like public.users or "public"."users"
	if (trimmed.includes('.')) {
		const parts = trimmed.split('.')
		trimmed = parts[parts.length - 1]
	}
	return trimmed.replace(/^["`\[]/, '').replace(/["`\]]$/, '').trim()
}

/**
 * Sanitizes SQL source by removing comments and string literals
 * while preserving original line numbers and character positions.
 */
function sanitizeSqlPreservingLines(sql: string): string {
	// Replace block comments /* ... */ with spaces and newlines
	let res = sql.replace(/\/\*[\s\S]*?\*\//g, match => {
		return match.replace(/[^\n]/g, ' ')
	})

	// Replace single-line comments -- ... with spaces
	res = res.replace(/--[^\r\n]*/g, match => {
		return ' '.repeat(match.length)
	})

	// Replace dollar-quoted strings $tag$...$tag$ with spaces
	res = res.replace(/\$([a-zA-Z_0-9]*)\$[\s\S]*?\$\1\$/g, match => {
		return match.replace(/[^\n]/g, ' ')
	})

	// Replace single-quoted literals '...' with spaces
	res = res.replace(/'(?:''|[^'])*'/g, match => {
		return match.replace(/[^\n]/g, ' ')
	})

	return res
}

/**
 * Splits comma-separated items inside a parenthetical block,
 * ignoring commas that are inside nested parentheses (e.g. DECIMAL(10, 2)).
 */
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

/**
 * Analyzes a .sql DDL file.
 * Extracts CREATE TABLE, CREATE VIEW, CREATE INDEX, ALTER TABLE, and INSERT counts.
 */
export function analyzeSqlFile(
	relPath: string,
	content: string
): {
	tables: IDatabaseTableFact[]
	alterations: IDatabaseAlteration[]
	seedInserts: Record<string, number>
} {
	const tables: IDatabaseTableFact[] = []
	const alterations: IDatabaseAlteration[] = []
	const seedInserts: Record<string, number> = {}

	if (!content || !content.trim()) {
		return { tables, alterations, seedInserts }
	}

	const sanitized = sanitizeSqlPreservingLines(content)

	// 1. CREATE TABLE [IF NOT EXISTS] <tableName> (...)
	const createTableRegex = /\bCREATE\s+(?:TEMPORARY\s+|TEMP\s+|UNLOGGED\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_."`\[\]]+)\s*\(/gi
	let ctm: RegExpExecArray | null

	while ((ctm = createTableRegex.exec(sanitized)) !== null) {
		const rawTableName = ctm[1]
		const tableName = cleanIdentifier(rawTableName)
		const startIndex = ctm.index
		const bodyStartIndex = startIndex + ctm[0].length - 1 // index of opening '('

		// Find matching closing ')'
		let depth = 0
		let bodyEndIndex = -1
		for (let i = bodyStartIndex; i < sanitized.length; i++) {
			if (sanitized[i] === '(') depth++
			else if (sanitized[i] === ')') {
				depth--
				if (depth === 0) {
					bodyEndIndex = i
					break
				}
			}
		}

		if (bodyEndIndex === -1) continue

		const lineStart = content.slice(0, startIndex).split('\n').length
		const lineEnd = content.slice(0, bodyEndIndex).split('\n').length

		const tableBody = sanitized.slice(bodyStartIndex + 1, bodyEndIndex)
		const rawDefinitions = splitTopLevelCommas(tableBody)

		const columns: IDatabaseColumn[] = []
		const primaryKeys = new Set<string>()
		const foreignKeys = new Map<string, string>() // colName -> references
		const uniqueCols = new Set<string>()

		// Pass 1: Parse table-level constraints
		for (const def of rawDefinitions) {
			const trimmed = def.trim()
			// PRIMARY KEY (col1, col2)
			const pkMatch = trimmed.match(/\bPRIMARY\s+KEY\s*\(([^)]+)\)/i)
			if (pkMatch) {
				const pkCols = pkMatch[1].split(',').map(c => cleanIdentifier(c))
				for (const c of pkCols) primaryKeys.add(c)
				continue
			}

			// FOREIGN KEY (col1) REFERENCES target_table(col2)
			const fkMatch = trimmed.match(/(?:CONSTRAINT\s+[a-zA-Z0-9_"`\[\]]+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([a-zA-Z0-9_."`\[\]]+)\s*(?:\(([^)]+)\))?/i)
			if (fkMatch) {
				const fkCol = cleanIdentifier(fkMatch[1])
				const targetTable = cleanIdentifier(fkMatch[2])
				const targetCol = fkMatch[3] ? cleanIdentifier(fkMatch[3]) : 'id'
				foreignKeys.set(fkCol, `${targetTable}.${targetCol}`)
				continue
			}

			// UNIQUE (col1, col2)
			const uqMatch = trimmed.match(/(?:CONSTRAINT\s+[a-zA-Z0-9_"`\[\]]+\s+)?UNIQUE\s*\(([^)]+)\)/i)
			if (uqMatch) {
				const uqCols = uqMatch[1].split(',').map(c => cleanIdentifier(c))
				for (const c of uqCols) uniqueCols.add(c)
				continue
			}
		}

		// Pass 2: Parse column definitions
		for (const def of rawDefinitions) {
			const trimmed = def.trim()
			// Skip constraints
			if (
				/^\b(?:CONSTRAINT|PRIMARY\s+KEY|FOREIGN\s+KEY|UNIQUE|CHECK)\b/i.test(trimmed)
			) {
				continue
			}

			// Column format: <colName> <colType> [constraints...]
			const colMatch = trimmed.match(/^([a-zA-Z0-9_"`\[\]]+)\s+([a-zA-Z0-9_]+(?:\s*\([^)]*\))?)(.*)$/s)
			if (colMatch) {
				const colName = cleanIdentifier(colMatch[1])
				const colType = colMatch[2].trim()
				const rest = colMatch[3] || ''

				const isInlinePk = /\bPRIMARY\s+KEY\b/i.test(rest)
				const isInlineUnique = /\bUNIQUE\b/i.test(rest)
				const isInlineNotNull = /\bNOT\s+NULL\b/i.test(rest)

				let references: string | undefined
				const refMatch = rest.match(/\bREFERENCES\s+([a-zA-Z0-9_."`\[\]]+)(?:\s*\(([^)]+)\))?/i)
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
					isNullable: isNullable ? true : false
				})
			}
		}

		tables.push({
			name: tableName,
			kind: 'table',
			source: 'sql',
			lineStart,
			lineEnd,
			columns
		})
	}

	// 2. CREATE VIEW [IF NOT EXISTS] <viewName> ... AS ...
	const createViewRegex = /\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:TEMPORARY\s+|TEMP\s+)?VIEW\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_."`\[\]]+)(?:\s*\(([^)]+)\))?\s+AS\b/gi
	let cvm: RegExpExecArray | null

	while ((cvm = createViewRegex.exec(sanitized)) !== null) {
		const rawViewName = cvm[1]
		const viewName = cleanIdentifier(rawViewName)
		const startIndex = cvm.index
		const lineStart = content.slice(0, startIndex).split('\n').length

		const columns: IDatabaseColumn[] = []
		if (cvm[2]) {
			const colNames = cvm[2].split(',').map(c => cleanIdentifier(c))
			for (const c of colNames) {
				columns.push({ name: c, type: 'view-column' })
			}
		}

		tables.push({
			name: viewName,
			kind: 'view',
			source: 'sql',
			lineStart,
			lineEnd: lineStart,
			columns
		})
	}

	// 3. ALTER TABLE [ONLY] [IF EXISTS] <tableName> ...
	const alterTableRegex = /\bALTER\s+TABLE\s+(?:ONLY\s+)?(?:IF\s+EXISTS\s+)?([a-zA-Z0-9_."`\[\]]+)\s+([\s\S]*?)(?:;|$)/gi
	let atm: RegExpExecArray | null

	while ((atm = alterTableRegex.exec(sanitized)) !== null) {
		const rawTableName = atm[1]
		const tableName = cleanIdentifier(rawTableName)
		const rawAction = atm[2].trim()
		const line = content.slice(0, atm.index).split('\n').length

		if (!rawAction) continue

		// Clean statement through identifiersOnly so no literals or comments leak
		const cleanStmt = identifiersOnly(`ALTER TABLE ${tableName} ${rawAction}`)
			.replace(/^ALTER TABLE \S+\s*/i, '')
			.trim()

		let kind: string | undefined
		let columnName: string | undefined
		let columnType: string | undefined

		const addColMatch = rawAction.match(/\bADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_"`\[\]]+)\s+([a-zA-Z0-9_]+(?:\s*\([^)]*\))?)/i)
		if (addColMatch) {
			kind = 'add-column'
			columnName = cleanIdentifier(addColMatch[1])
			columnType = addColMatch[2].trim()
		} else if (/\bDROP\s+(?:COLUMN\s+)?/i.test(rawAction)) {
			kind = 'drop-column'
			const dropMatch = rawAction.match(/\bDROP\s+(?:COLUMN\s+)?(?:IF\s+EXISTS\s+)?([a-zA-Z0-9_"`\[\]]+)/i)
			if (dropMatch) columnName = cleanIdentifier(dropMatch[1])
		} else if (/\bRENAME\s+(?:COLUMN\s+)?/i.test(rawAction)) {
			kind = 'rename-column'
		}

		alterations.push({
			filePath: relPath,
			line,
			tableName,
			statement: cleanStmt,
			kind,
			columnName,
			columnType
		})
	}

	// 4. Summarize INSERT statements into <table>: count only, NO values ever!
	const insertRegex = /\bINSERT\s+INTO\s+([a-zA-Z0-9_."`\[\]]+)/gi
	let insMatch: RegExpExecArray | null

	while ((insMatch = insertRegex.exec(sanitized)) !== null) {
		const tableName = cleanIdentifier(insMatch[1])
		seedInserts[tableName] = (seedInserts[tableName] || 0) + 1
	}

	return { tables, alterations, seedInserts }
}

/**
 * Scans TypeScript / JavaScript / Vue source code for embedded SQL and NoSQL database queries.
 *
 * Supported engines:
 * - Embedded SQL: sql`...`, db.query(...), pool.query(...), client.query(...), knex.raw(...)
 * - MongoDB / Native: db.collection('<name>').find(...) etc.
 * - Firestore / Supabase: collection('<name>'), supabase.from('<name>')
 * - DynamoDB: TableName: '<name>'
 * - Redis: redis.get/set/hget/hset('<prefix>:...')
 */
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
			if (ch === inQuote && prev !== '\\') {
				inQuote = null
			}
			i++
			continue
		}

		if (ch === '"' || ch === "'" || ch === '`') {
			inQuote = ch
			out += ch
			i++
			continue
		}

		// Line comment //
		if (ch === '/' && next === '/') {
			while (i < input.length && input[i] !== '\n') {
				out += ' '
				i++
			}
			continue
		}

		// Block comment /* ... */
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

	// 1. Tagged template SQL: sql`SELECT ... FROM ...` or SQL`...`
	const sqlTaggedRegex = /\b(?:sql|SQL)\s*`([\s\S]*?)`/g
	let tagMatch: RegExpExecArray | null

	while ((tagMatch = sqlTaggedRegex.exec(content)) !== null) {
		const body = tagMatch[1]
		const line = content.slice(0, tagMatch.index).split('\n').length
		const isDynamic = body.includes('${')

		// Extract operation
		const opMatch = body.match(/\b(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i)
		const operation = opMatch ? opMatch[1].toUpperCase() : 'SQL'

		// Extract target table
		let target: string | undefined
		const fromMatch = body.match(/\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-zA-Z0-9_."`\[\]$]+)/i)
		if (fromMatch) {
			target = cleanIdentifier(fromMatch[1])
		}

		if (target) {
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

	// 2. Query method calls: db.query('SELECT ... FROM table') or pool.query / client.query / knex.raw
	const queryCallRegex = /\b(?:db|pool|client|knex)\.(?:query|raw|\$queryRaw)\s*\(\s*(['"`])([\s\S]*?)\1/g
	let qcm: RegExpExecArray | null

	while ((qcm = queryCallRegex.exec(content)) !== null) {
		const body = qcm[2]
		const line = content.slice(0, qcm.index).split('\n').length

		const opMatch = body.match(/\b(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i)
		const operation = opMatch ? opMatch[1].toUpperCase() : 'SQL'

		let target: string | undefined
		const fromMatch = body.match(/\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-zA-Z0-9_."`\[\]$]+)/i)
		if (fromMatch) {
			target = cleanIdentifier(fromMatch[1])
		}

		if (target) {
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

	// 3. String literals starting with SQL commands: "SELECT * FROM orders ..."
	const sqlLiteralRegex = /(['"`])\s*(SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+([\s\S]*?)\1/g
	let litMatch: RegExpExecArray | null

	while ((litMatch = sqlLiteralRegex.exec(content)) !== null) {
		const fullStmt = `${litMatch[2]} ${litMatch[3]}`
		const line = content.slice(0, litMatch.index).split('\n').length

		const fromMatch = fullStmt.match(/\b(?:FROM|JOIN|INTO|UPDATE)\s+([a-zA-Z0-9_."`\[\]$]+)/i)
		if (fromMatch) {
			const target = cleanIdentifier(fromMatch[1])
			// Avoid duplicate query on same line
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

	// 4. MongoDB / Native driver: db.collection('orders').find(...)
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

	// 5. Firestore: collection(db, 'orders') or firestore.collection('orders')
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

	// 6. Supabase / PostgREST: supabase.from('orders') or client.from('orders')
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

	// 7. DynamoDB: TableName: 'orders'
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

	// 8. Redis / Key-Value: redis.get('orders:123') -> prefix 'orders:*'
	const redisRegex = /\b(?:redis|redisClient|kv)\.(get|set|hget|hset|del|hdel|incr|decr|mget|mset|keys)\s*\(\s*(['"`])([^'"`\r\n]+)\2/g
	let rm: RegExpExecArray | null

	while ((rm = redisRegex.exec(content)) !== null) {
		const op = rm[1]
		const rawKey = rm[3]
		const line = content.slice(0, rm.index).split('\n').length

		// Extract prefix before colon
		let prefix = rawKey
		if (rawKey.includes(':')) {
			prefix = `${rawKey.split(':')[0]}:*`
		}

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

/**
 * Checks if a server route or handler imports Katlux filter/pagination utilities.
 */
export function analyzeRouteDataFilters(
	relPath: string,
	content: string
): {
	usesDataFilter: boolean
	filterImports: string[]
} {
	const filterImports: string[] = []
	if (!content) return { usesDataFilter: false, filterImports }

	const filterKeywords = [
		'IDataFilter',
		'applyDataFilters',
		'applyFilter',
		'parseDataFilterQuery',
		'applySorting',
		'applyPagination',
		'EDataFilterOperator'
	]

	for (const kw of filterKeywords) {
		if (content.includes(kw)) {
			filterImports.push(kw)
		}
	}

	const hasProviderImport =
		content.includes('@katlux/providers') || content.includes('#toolkit/providers')

	return {
		usesDataFilter: filterImports.length > 0 && hasProviderImport,
		filterImports
	}
}
