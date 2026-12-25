/**
 * Fast zero-dependency scanner for ORM & NoSQL database schemas:
 * Drizzle ORM, Prisma, Kysely, TypeORM, Sequelize, and Mongoose (MongoDB).
 */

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
	IEffectiveTableSchema,
	IDatabaseDriftWarning,
	IWorkspaceDatabaseSummary,
	TMigrationRunner,
	IFileRecord
} from '@katlux/mcp-core/types'
import {
	analyzeSqlFile,
	parseMigrationPrefix,
	computeEffectiveSchemas
} from './sql.js'

export interface IOrmDatabaseAnalysisResult {
	tables: IDatabaseTableFact[]
	alterations: IDatabaseAlteration[]
	indexes: IDatabaseIndexFact[]
	enums: IDatabaseEnumFact[]
	triggers: IDatabaseTriggerFact[]
	policies: IDatabaseRlsPolicyFact[]
	migration?: IMigrationFact
}

const PRISMA_SCALAR_TYPES = new Set([
	'String', 'Boolean', 'Int', 'BigInt', 'Float', 'Decimal', 'DateTime', 'Json', 'Bytes'
])

const RELATIONAL_ORM_SOURCES = new Set<IDatabaseTableFact['source']>([
	'drizzle', 'prisma', 'kysely', 'typeorm', 'sequelize'
])

const INTERNAL_MIGRATION_TABLES = new Set([
	'_prisma_migrations',
	'__drizzle_migrations',
	'drizzle_migrations',
	'knex_migrations',
	'knex_migrations_lock',
	'typeorm_metadata',
	'migrations',
	'schema_migrations'
])

function findMatchingDelimiter(text: string, openIdx: number, openCh: string, closeCh: string): number {
	let depth = 0
	let inQuote: string | null = null
	for (let i = openIdx; i < text.length; i++) {
		const ch = text[i]
		const prev = i > 0 ? text[i - 1] : ''
		if (inQuote) {
			if (ch === inQuote && prev !== '\\') inQuote = null
			continue
		}
		if (ch === '"' || ch === "'" || ch === '`') {
			inQuote = ch
			continue
		}
		if (ch === '/' && text[i + 1] === '/') {
			while (i < text.length && text[i] !== '\n') i++
			continue
		}
		if (ch === '/' && text[i + 1] === '*') {
			i += 2
			while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++
			i++
			continue
		}
		if (ch === openCh) depth++
		else if (ch === closeCh) {
			depth--
			if (depth === 0) return i
		}
	}
	return -1
}

function detectJsMigrationRunner(relPath: string, content: string): TMigrationRunner | null {
	const hasUpDown =
		/\b(?:export\s+(?:async\s+)?function\s+(?:up|down)\b|export\s+const\s+(?:up|down)\s*=|exports\.(?:up|down)\s*=|(?:public\s+)?(?:async\s+)?(?:up|down)\s*\(\s*(?:queryRunner|knex|db|tx|supabase|client)\b)/i.test(content) ||
		/\bimplements\s+MigrationInterface\b/.test(content)
	if (!hasUpDown) return null

	const pathInfo = parseMigrationPrefix(relPath)
	const hasRunnerSignal =
		pathInfo.isMigration ||
		/\bMigrationInterface\b|\bQueryRunner\b|\.schema\.(?:createTable|alterTable|dropTable|raw)\b|queryRunner\.(?:createTable|addColumn|dropColumn|query)|\.execute\s*\(\s*sql`/.test(content)
	if (!hasRunnerSignal) return null

	if (/\bMigrationInterface\b|\bQueryRunner\b|queryRunner\.|\bTableColumn\b|\bTableIndex\b/.test(content)) {
		return 'typeorm'
	}
	if (/['"]knex['"]|\.schema\.(?:createTable|createTableIfNotExists|alterTable|table|dropTable|dropTableIfExists|renameTable|raw)\b|\(\s*knex\b/.test(content)) {
		return 'knex'
	}
	if (/@supabase\/|\bsupabase\b/i.test(content) || /(?:^|\/)supabase\/migrations\//i.test(relPath.replace(/\\/g, '/'))) {
		return 'supabase'
	}
	if (/drizzle/i.test(content) || /(?:^|\/)drizzle\//i.test(relPath.replace(/\\/g, '/')) || /\.execute\s*\(\s*sql`/.test(content)) {
		return 'drizzle'
	}
	return 'knex'
}

interface IExtractedJsBlock {
	direction: 'up' | 'down'
	body: string
	lineStart: number
	lineEnd: number
	baseOffset: number
}

function extractUpDownBlocks(content: string): IExtractedJsBlock[] {
	const blocks: IExtractedJsBlock[] = []
	const seenOffsets = new Set<number>()
	const blockHeaderRegex = /(?:export\s+(?:async\s+)?function\s+|export\s+const\s+|exports\.|(?:public\s+)?(?:async\s+)?)(up|down)\s*(?:=\s*(?:async\s*)?)?\([^)]*\)\s*(?::\s*[^\n{]+)?(?:=>\s*)?\{/g
	let m: RegExpExecArray | null
	while ((m = blockHeaderRegex.exec(content)) !== null) {
		const direction = m[1] as 'up' | 'down'
		const openBraceIdx = m.index + m[0].length - 1
		if (seenOffsets.has(openBraceIdx)) continue
		seenOffsets.add(openBraceIdx)
		const closeBraceIdx = findMatchingDelimiter(content, openBraceIdx, '{', '}')
		if (closeBraceIdx === -1) continue
		const lineStart = content.slice(0, m.index).split('\n').length
		const lineEnd = content.slice(0, closeBraceIdx).split('\n').length
		blocks.push({
			direction,
			body: content.slice(openBraceIdx + 1, closeBraceIdx),
			lineStart,
			lineEnd,
			baseOffset: openBraceIdx + 1
		})
	}
	return blocks
}

const KNEX_COL_TYPE_MAP: Record<string, string> = {
	increments: 'serial',
	bigIncrements: 'bigserial',
	uuid: 'uuid',
	string: 'varchar',
	text: 'text',
	integer: 'integer',
	bigInteger: 'bigint',
	float: 'real',
	double: 'double precision',
	decimal: 'decimal',
	boolean: 'boolean',
	timestamp: 'timestamp',
	datetime: 'timestamp',
	date: 'date',
	time: 'time',
	json: 'json',
	jsonb: 'jsonb',
	binary: 'bytea',
	enu: 'enum',
	enum: 'enum'
}

function parseKnexColumnChain(
	line: string,
	tableName: string
): {
	column?: IDatabaseColumn
	dropCols?: string[]
	renameCol?: { from: string; to: string }
	index?: { name: string; columns: string[]; unique: boolean }
	primaryCols?: string[]
} {
	const trimmed = line.trim()
	if (!trimmed || trimmed.startsWith('//')) return {}

	const dropMatch = trimmed.match(/\.dropColumn\s*\(\s*(['"])([^'"]+)\1\s*\)/)
	if (dropMatch) return { dropCols: [dropMatch[2]] }

	const dropsMatch = trimmed.match(/\.dropColumns\s*\(([^)]+)\)/)
	if (dropsMatch) {
		const cols = Array.from(dropsMatch[1].matchAll(/['"]([^'"]+)['"]/g)).map(m => m[1])
		return { dropCols: cols }
	}

	const renMatch = trimmed.match(/\.renameColumn\s*\(\s*(['"])([^'"]+)\1\s*,\s*(['"])([^'"]+)\3\s*\)/)
	if (renMatch) return { renameCol: { from: renMatch[2], to: renMatch[4] } }

	const idxMatch = trimmed.match(/\.(index|unique)\s*\(\s*(?:\[([^\]]+)\]|(['"])([^'"]+)\3)(?:\s*,\s*(['"])([^'"]+)\5)?/)
	if (idxMatch && /^[a-zA-Z_$][a-zA-Z0-9_$]*\.(?:index|unique)\s*\(/.test(trimmed)) {
		const isUnique = idxMatch[1] === 'unique'
		const cols = idxMatch[2]
			? Array.from(idxMatch[2].matchAll(/['"]([^'"]+)['"]/g)).map(m => m[1])
			: idxMatch[4] ? [idxMatch[4]] : []
		const idxName = idxMatch[6] || `${isUnique ? 'uq' : 'idx'}_${tableName}_${cols.join('_')}`
		return { index: { name: idxName, columns: cols, unique: isUnique } }
	}

	const pkMatch = trimmed.match(/^[a-zA-Z_$][a-zA-Z0-9_$]*\.primary\s*\(\s*\[([^\]]+)\]/)
	if (pkMatch) {
		return { primaryCols: Array.from(pkMatch[1].matchAll(/['"]([^'"]+)['"]/g)).map(m => m[1]) }
	}

	if (/^[a-zA-Z_$][a-zA-Z0-9_$]*\.timestamps\s*\(/.test(trimmed)) {
		return {}
	}

	const colMatch = trimmed.match(/^[a-zA-Z_$][a-zA-Z0-9_$]*\.([a-zA-Z0-9_$]+)\s*\(\s*(['"])([^'"]+)\2([^)]*)\)(.*)$/)
	if (colMatch) {
		const method = colMatch[1]
		const colName = colMatch[3]
		const rest = colMatch[5] || ''
		const mappedType = KNEX_COL_TYPE_MAP[method]
		if (!mappedType) return {}

		const isPrimaryKey = method === 'increments' || method === 'bigIncrements' || /\.primary\s*\(/.test(rest)
		const isUnique = /\.unique\s*\(/.test(rest)
		const isNullable = isPrimaryKey ? false : /\.notNullable\s*\(/.test(rest) ? false : true
		const refMatch = rest.match(/\.references\s*\(\s*(['"])([^'"]+)\1\s*\)(?:\s*\.inTable\s*\(\s*(['"])([^'"]+)\3\s*\))?/)
		let references: string | undefined
		if (refMatch) {
			if (refMatch[4]) references = `${refMatch[4]}.${refMatch[2]}`
			else references = refMatch[2]
		}

		return {
			column: {
				name: colName,
				type: mappedType,
				isPrimaryKey: isPrimaryKey || undefined,
				isUnique: isUnique || undefined,
				isForeignKey: Boolean(references) || undefined,
				references,
				isNullable
			}
		}
	}

	return {}
}

function extractJsMigrationOperations(
	relPath: string,
	content: string,
	block: IExtractedJsBlock,
	runner: TMigrationRunner
): {
	tables: IDatabaseTableFact[]
	alterations: IDatabaseAlteration[]
	indexes: IDatabaseIndexFact[]
	enums: IDatabaseEnumFact[]
	triggers: IDatabaseTriggerFact[]
	policies: IDatabaseRlsPolicyFact[]
	operations: string[]
} {
	const tables: IDatabaseTableFact[] = []
	const alterations: IDatabaseAlteration[] = []
	const indexes: IDatabaseIndexFact[] = []
	const enums: IDatabaseEnumFact[] = []
	const triggers: IDatabaseTriggerFact[] = []
	const policies: IDatabaseRlsPolicyFact[] = []
	const operations: string[] = []

	const offsetToLine = (localIdx: number): number =>
		content.slice(0, block.baseOffset + localIdx).split('\n').length

	// 1. Embedded SQL inside queryRunner.query(...), knex.raw(...), db.execute(sql`...`), sql.unsafe(...)
	const sqlCallRegex = /(?:queryRunner\.query|knex(?:\.schema)?\.raw|db\.execute|tx\.execute|client\.query|pool\.query|sql\.unsafe)\s*\(\s*(?:sql\s*)?(`[\s\S]*?`|'[^'\n]*'|"[^"\n]*")|\bsql\s*`([\s\S]*?)`/g
	let sqm: RegExpExecArray | null
	while ((sqm = sqlCallRegex.exec(block.body)) !== null) {
		const rawLit = sqm[1] ? sqm[1].slice(1, -1) : sqm[2]
		if (!rawLit || !/\b(?:CREATE|ALTER|DROP)\b/i.test(rawLit)) continue
		const callLineOffset = offsetToLine(sqm.index) - 1
		const sqlRes = analyzeSqlFile(relPath, rawLit)
		for (const t of sqlRes.tables) {
			tables.push({
				...t,
				lineStart: (t.lineStart || 1) + callLineOffset,
				lineEnd: (t.lineEnd || 1) + callLineOffset
			})
			operations.push(`CREATE ${t.kind.toUpperCase()} ${t.name}`)
		}
		for (const a of sqlRes.alterations) {
			alterations.push({
				...a,
				line: a.line + callLineOffset,
				direction: block.direction
			})
			operations.push(a.kind === 'drop-table' ? `DROP TABLE ${a.tableName}` : `ALTER TABLE ${a.tableName} ${a.statement}`.trim())
		}
		for (const idx of sqlRes.indexes) {
			indexes.push({ ...idx, line: idx.line + callLineOffset })
			operations.push(`CREATE INDEX ${idx.name} ON ${idx.tableName}`)
		}
		for (const e of sqlRes.enums) {
			enums.push({
				...e,
				lineStart: e.lineStart + callLineOffset,
				lineEnd: e.lineEnd ? e.lineEnd + callLineOffset : undefined
			})
			operations.push(`CREATE TYPE ${e.name}`)
		}
		for (const tr of sqlRes.triggers) {
			triggers.push({ ...tr, line: tr.line + callLineOffset })
			operations.push(`CREATE TRIGGER ${tr.name} ON ${tr.tableName}`)
		}
		for (const p of sqlRes.policies) {
			policies.push({ ...p, line: p.line + callLineOffset })
			operations.push(`CREATE POLICY ${p.name} ON ${p.tableName}`)
		}
	}

	// 2. Knex schema builder calls
	const knexTableCallRegex = /\.(createTable|createTableIfNotExists|alterTable|table)\s*\(\s*(['"])([^'"]+)\2\s*,\s*(?:async\s*)?\([^)]*\)\s*=>\s*\{/g
	let ktm: RegExpExecArray | null
	while ((ktm = knexTableCallRegex.exec(block.body)) !== null) {
		const callKind = ktm[1]
		const tableName = ktm[3]
		const openBraceIdx = ktm.index + ktm[0].length - 1
		const closeBraceIdx = findMatchingDelimiter(block.body, openBraceIdx, '{', '}')
		if (closeBraceIdx === -1) continue

		const cbBody = block.body.slice(openBraceIdx + 1, closeBraceIdx)
		const lineStart = offsetToLine(ktm.index)
		const lineEnd = offsetToLine(closeBraceIdx)
		const isCreate = callKind === 'createTable' || callKind === 'createTableIfNotExists'

		const columns: IDatabaseColumn[] = []
		const primaryCols = new Set<string>()
		const tableIndexNames: string[] = []

		const statements = cbBody.split(/\r?\n|;/).map(s => s.trim()).filter(Boolean)
		for (let sIdx = 0; sIdx < statements.length; sIdx++) {
			const stmt = statements[sIdx]
			if (/^[a-zA-Z_$][a-zA-Z0-9_$]*\.timestamps\s*\(/.test(stmt)) {
				if (isCreate) {
					columns.push(
						{ name: 'created_at', type: 'timestamp', isNullable: false },
						{ name: 'updated_at', type: 'timestamp', isNullable: false }
					)
				}
				continue
			}

			const parsed = parseKnexColumnChain(stmt, tableName)
			if (parsed.primaryCols) {
				for (const c of parsed.primaryCols) primaryCols.add(c)
			}
			if (parsed.index) {
				tableIndexNames.push(parsed.index.name)
				indexes.push({
					name: parsed.index.name,
					tableName,
					columns: parsed.index.columns,
					unique: parsed.index.unique || undefined,
					filePath: relPath,
					line: lineStart
				})
				if (!isCreate) operations.push(`CREATE INDEX ${parsed.index.name} ON ${tableName}`)
			}
			if (parsed.column) {
				if (isCreate) {
					columns.push(parsed.column)
				} else {
					alterations.push({
						filePath: relPath,
						line: lineStart,
						tableName,
						statement: `ADD COLUMN ${parsed.column.name} ${parsed.column.type}`,
						kind: 'add-column',
						columnName: parsed.column.name,
						columnType: parsed.column.type,
						direction: block.direction,
						isNullable: parsed.column.isNullable,
						isUnique: parsed.column.isUnique,
						references: parsed.column.references
					})
					operations.push(`ALTER TABLE ${tableName} ADD COLUMN ${parsed.column.name}`)
				}
			}
			if (parsed.dropCols) {
				for (const dc of parsed.dropCols) {
					alterations.push({
						filePath: relPath,
						line: lineStart,
						tableName,
						statement: `DROP COLUMN ${dc}`,
						kind: 'drop-column',
						columnName: dc,
						direction: block.direction
					})
					operations.push(`ALTER TABLE ${tableName} DROP COLUMN ${dc}`)
				}
			}
			if (parsed.renameCol) {
				alterations.push({
					filePath: relPath,
					line: lineStart,
					tableName,
					statement: `RENAME COLUMN ${parsed.renameCol.from} TO ${parsed.renameCol.to}`,
					kind: 'rename-column',
					columnName: parsed.renameCol.from,
					newColumnName: parsed.renameCol.to,
					direction: block.direction
				})
				operations.push(`ALTER TABLE ${tableName} RENAME COLUMN ${parsed.renameCol.from} TO ${parsed.renameCol.to}`)
			}
		}

		if (isCreate) {
			for (const c of columns) {
				if (primaryCols.has(c.name)) {
					c.isPrimaryKey = true
					c.isNullable = false
				}
			}
			if (block.direction === 'up') {
				tables.push({
					name: tableName,
					kind: 'table',
					source: runner === 'typeorm' || runner === 'drizzle' || runner === 'knex' || runner === 'supabase' ? runner : 'sql',
					lineStart,
					lineEnd,
					columns,
					...(tableIndexNames.length > 0 ? { indexes: tableIndexNames } : {})
				})
			}
			operations.push(`CREATE TABLE ${tableName}`)
		}
	}

	const knexDropRenameRegex = /\.(dropTable|dropTableIfExists|renameTable)\s*\(\s*(['"])([^'"]+)\2(?:\s*,\s*(['"])([^'"]+)\4)?\s*\)/g
	let kdrm: RegExpExecArray | null
	while ((kdrm = knexDropRenameRegex.exec(block.body)) !== null) {
		const op = kdrm[1]
		const tableName = kdrm[3]
		const targetName = kdrm[5]
		const line = offsetToLine(kdrm.index)
		if (op === 'renameTable' && targetName) {
			alterations.push({
				filePath: relPath,
				line,
				tableName,
				statement: `RENAME TO ${targetName}`,
				kind: 'rename-table',
				newColumnName: targetName,
				direction: block.direction
			})
			operations.push(`ALTER TABLE ${tableName} RENAME TO ${targetName}`)
		} else {
			alterations.push({
				filePath: relPath,
				line,
				tableName,
				statement: `DROP TABLE ${tableName}`,
				kind: 'drop-table',
				direction: block.direction
			})
			operations.push(`DROP TABLE ${tableName}`)
		}
	}

	// 3. TypeORM QueryRunner calls
	if (runner === 'typeorm' || block.body.includes('queryRunner')) {
		const toCreateRegex = /queryRunner\.createTable\s*\(\s*new\s+Table\s*\(\s*\{/g
		let tcm: RegExpExecArray | null
		while ((tcm = toCreateRegex.exec(block.body)) !== null) {
			const openBrace = tcm.index + tcm[0].length - 1
			const closeBrace = findMatchingDelimiter(block.body, openBrace, '{', '}')
			if (closeBrace === -1) continue
			const tableObjBody = block.body.slice(openBrace + 1, closeBrace)
			const nameMatch = tableObjBody.match(/\bname\s*:\s*(['"])([^'"]+)\1/)
			if (!nameMatch) continue
			const tableName = nameMatch[2]
			const lineStart = offsetToLine(tcm.index)
			const lineEnd = offsetToLine(closeBrace)

			const columns: IDatabaseColumn[] = []
			const colObjRegex = /\{\s*name\s*:\s*(['"])([^'"]+)\1([^}]*)\}/g
			let com: RegExpExecArray | null
			while ((com = colObjRegex.exec(tableObjBody)) !== null) {
				const colName = com[2]
				const rest = com[3]
				if (!/\btype\s*:/.test(rest)) continue
				const typeMatch = rest.match(/\btype\s*:\s*(['"])([^'"]+)\1/)
				const isPrimaryKey = /\bisPrimary\s*:\s*true\b/.test(rest)
				const isUnique = /\bisUnique\s*:\s*true\b/.test(rest)
				const isNullable = isPrimaryKey ? false : /\bisNullable\s*:\s*true\b/.test(rest)
				columns.push({
					name: colName,
					type: typeMatch ? typeMatch[2] : 'unknown',
					isPrimaryKey: isPrimaryKey || undefined,
					isUnique: isUnique || undefined,
					isNullable
				})
			}

			if (block.direction === 'up') {
				tables.push({
					name: tableName,
					kind: 'table',
					source: 'typeorm',
					lineStart,
					lineEnd,
					columns
				})
			}
			operations.push(`CREATE TABLE ${tableName}`)
		}

		const toAddColRegex = /queryRunner\.addColumn\s*\(\s*(['"])([^'"]+)\1\s*,\s*new\s+TableColumn\s*\(\s*\{([\s\S]*?)\}\s*\)\s*\)/g
		let tacm: RegExpExecArray | null
		while ((tacm = toAddColRegex.exec(block.body)) !== null) {
			const tableName = tacm[2]
			const obj = tacm[3]
			const line = offsetToLine(tacm.index)
			const nameM = obj.match(/\bname\s*:\s*(['"])([^'"]+)\1/)
			const typeM = obj.match(/\btype\s*:\s*(['"])([^'"]+)\1/)
			if (!nameM) continue
			const colName = nameM[2]
			const colType = typeM ? typeM[2] : 'unknown'
			alterations.push({
				filePath: relPath,
				line,
				tableName,
				statement: `ADD COLUMN ${colName} ${colType}`,
				kind: 'add-column',
				columnName: colName,
				columnType: colType,
				isUnique: /\bisUnique\s*:\s*true\b/.test(obj) || undefined,
				isNullable: /\bisNullable\s*:\s*false\b/.test(obj) ? false : true,
				direction: block.direction
			})
			operations.push(`ALTER TABLE ${tableName} ADD COLUMN ${colName}`)
		}

		const toDropColRegex = /queryRunner\.dropColumn\s*\(\s*(['"])([^'"]+)\1\s*,\s*(['"])([^'"]+)\3\s*\)/g
		let tdcm: RegExpExecArray | null
		while ((tdcm = toDropColRegex.exec(block.body)) !== null) {
			const line = offsetToLine(tdcm.index)
			alterations.push({
				filePath: relPath,
				line,
				tableName: tdcm[2],
				statement: `DROP COLUMN ${tdcm[4]}`,
				kind: 'drop-column',
				columnName: tdcm[4],
				direction: block.direction
			})
			operations.push(`ALTER TABLE ${tdcm[2]} DROP COLUMN ${tdcm[4]}`)
		}

		const toRenColRegex = /queryRunner\.renameColumn\s*\(\s*(['"])([^'"]+)\1\s*,\s*(['"])([^'"]+)\3\s*,\s*(['"])([^'"]+)\5\s*\)/g
		let trcm: RegExpExecArray | null
		while ((trcm = toRenColRegex.exec(block.body)) !== null) {
			const line = offsetToLine(trcm.index)
			alterations.push({
				filePath: relPath,
				line,
				tableName: trcm[2],
				statement: `RENAME COLUMN ${trcm[4]} TO ${trcm[6]}`,
				kind: 'rename-column',
				columnName: trcm[4],
				newColumnName: trcm[6],
				direction: block.direction
			})
			operations.push(`ALTER TABLE ${trcm[2]} RENAME COLUMN ${trcm[4]} TO ${trcm[6]}`)
		}

		const toCreateIdxRegex = /queryRunner\.createIndex\s*\(\s*(['"])([^'"]+)\1\s*,\s*new\s+TableIndex\s*\(\s*\{([\s\S]*?)\}\s*\)\s*\)/g
		let ticm: RegExpExecArray | null
		while ((ticm = toCreateIdxRegex.exec(block.body)) !== null) {
			const tableName = ticm[2]
			const obj = ticm[3]
			const line = offsetToLine(ticm.index)
			const nameM = obj.match(/\bname\s*:\s*(['"])([^'"]+)\1/)
			const colsM = obj.match(/\bcolumnNames\s*:\s*\[([^\]]+)\]/)
			const cols = colsM ? Array.from(colsM[1].matchAll(/['"]([^'"]+)['"]/g)).map(m => m[1]) : []
			const idxName = nameM ? nameM[2] : `idx_${tableName}_${cols.join('_')}`
			indexes.push({
				name: idxName,
				tableName,
				columns: cols,
				unique: /\bisUnique\s*:\s*true\b/.test(obj) || undefined,
				filePath: relPath,
				line
			})
			operations.push(`CREATE INDEX ${idxName} ON ${tableName}`)
		}
	}

	return { tables, alterations, indexes, enums, triggers, policies, operations }
}

/**
 * Extracts ORM models (Prisma, Drizzle, Kysely, TypeORM, Mongoose) and
 * JS/TS migration runners (Knex, Drizzle, Supabase, TypeORM up/down).
 */
export function analyzeOrmAndDatabase(
	relPath: string,
	content: string,
	options?: { deadlineMs?: number }
): IOrmDatabaseAnalysisResult {
	const deadlineMs = options?.deadlineMs
	const isTimedOut = (): boolean => deadlineMs !== undefined && Date.now() >= deadlineMs
	const tables: IDatabaseTableFact[] = []
	const alterations: IDatabaseAlteration[] = []
	const indexes: IDatabaseIndexFact[] = []
	const enums: IDatabaseEnumFact[] = []
	const triggers: IDatabaseTriggerFact[] = []
	const policies: IDatabaseRlsPolicyFact[] = []

	if (isTimedOut()) {
		return { tables, alterations, indexes, enums, triggers, policies }
	}

	const isPrismaFile = relPath.endsWith('.prisma')

	if (!isPrismaFile) {
		const runner = detectJsMigrationRunner(relPath, content)
		if (runner) {
			const blocks = extractUpDownBlocks(content)
			if (blocks.length > 0) {
				let upStep: IMigrationLineageStep | undefined
				let downStep: IMigrationLineageStep | undefined

				for (const block of blocks) {
					if (isTimedOut()) break
					const extracted = extractJsMigrationOperations(relPath, content, block, runner)
					if (block.direction === 'up') {
						tables.push(...extracted.tables)
						alterations.push(...extracted.alterations)
						indexes.push(...extracted.indexes)
						enums.push(...extracted.enums)
						triggers.push(...extracted.triggers)
						policies.push(...extracted.policies)
						upStep = {
							direction: 'up',
							filePath: relPath,
							lineStart: block.lineStart,
							lineEnd: block.lineEnd,
							runner,
							operations: extracted.operations
						}
					} else {
						alterations.push(...extracted.alterations)
						downStep = {
							direction: 'down',
							filePath: relPath,
							lineStart: block.lineStart,
							lineEnd: block.lineEnd,
							runner,
							operations: extracted.operations
						}
					}
				}

				const pathInfo = parseMigrationPrefix(relPath)
				const tablesCreated = Array.from(new Set(tables.map(t => t.name)))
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

				return {
					tables,
					alterations,
					indexes,
					enums,
					triggers,
					policies,
					migration: {
						id: pathInfo.id,
						numericPrefix: pathInfo.numericPrefix,
						name: pathInfo.name,
						filePath: relPath,
						runner,
						direction: upStep && downStep ? 'both' : downStep ? 'down' : 'up',
						...(upStep ? { up: upStep } : {}),
						...(downStep ? { down: downStep } : {}),
						tablesCreated,
						tablesAltered,
						tablesDropped
					}
				}
			}
		}
	}

	if (
		!isPrismaFile &&
		!content.includes('pgTable') &&
		!content.includes('mysqlTable') &&
		!content.includes('sqliteTable') &&
		!content.includes('pgEnum') &&
		!content.includes('mysqlEnum') &&
		!content.includes('model ') &&
		!content.includes('Database') &&
		!content.includes('@Entity') &&
		!content.includes('.define(') &&
		!content.includes('Schema(') &&
		!content.includes('mongoose.model')
	) {
		return { tables, alterations, indexes, enums, triggers, policies }
	}

	if (isPrismaFile || content.includes('model ')) {
		const prismaModelRegex = /model\s+([a-zA-Z0-9_$]+)\s*\{([\s\S]*?)\}/g
		let pm: RegExpExecArray | null
		while ((pm = prismaModelRegex.exec(content)) !== null) {
			const modelName = pm[1]
			const body = pm[2]
			const startOffset = pm.index
			const lineStart = content.slice(0, startOffset).split('\n').length
			const lineEnd = lineStart + pm[0].split('\n').length - 1

			const mapMatch = body.match(/@@map\s*\(\s*["']([^"']+)["']\s*\)/)
			const tableName = mapMatch ? mapMatch[1] : modelName

			const columns: IDatabaseColumn[] = []
			const lines = body.split('\n')
			for (const rawLine of lines) {
				const line = rawLine.trim()
				if (!line || line.startsWith('//') || line.startsWith('@@')) continue

				const fieldMatch = line.match(/^([a-zA-Z0-9_$]+)\s+([a-zA-Z0-9_$[\]?]+)(.*)$/)
				if (fieldMatch) {
					const rawFieldName = fieldMatch[1]
					const fieldType = fieldMatch[2]
					const attributes = fieldMatch[3] || ''
					const colMapMatch = attributes.match(/@map\s*\(\s*["']([^"']+)["']\s*\)/)
					const fieldName = colMapMatch ? colMapMatch[1] : rawFieldName

					const isPrimaryKey = attributes.includes('@id')
					const isUnique = attributes.includes('@unique')
					const isForeignKey = attributes.includes('@relation')
					const isNullable = fieldType.endsWith('?')

					let references: string | undefined
					const relRefMatch = attributes.match(/references:\s*\[([^\]]+)\]/)
					if (relRefMatch) {
						references = relRefMatch[1].trim()
					}

					columns.push({
						name: fieldName,
						type: fieldType,
						isPrimaryKey: isPrimaryKey || undefined,
						isUnique: isUnique || undefined,
						isForeignKey: isForeignKey || undefined,
						references,
						isNullable: isNullable || undefined
					})
				}
			}

			tables.push({
				name: tableName,
				kind: 'table',
				source: 'prisma',
				lineStart,
				lineEnd,
				columns
			})
		}
	}

	const drizzleEnumRegex = /(?:export\s+const\s+)?([a-zA-Z0-9_$]+)\s*=\s*(?:pgEnum|mysqlEnum)\s*\(\s*(['"])([^'"]+)\2\s*,\s*\[([^\]]+)\]/g
	let dem: RegExpExecArray | null
	while ((dem = drizzleEnumRegex.exec(content)) !== null) {
		const enumName = dem[3]
		const lineStart = content.slice(0, dem.index).split('\n').length
		const lineEnd = lineStart + dem[0].split('\n').length - 1
		const values = Array.from(dem[4].matchAll(/['"]([^'"]+)['"]/g)).map(m => m[1])
		enums.push({
			name: enumName,
			values,
			filePath: relPath,
			lineStart,
			lineEnd
		})
	}

	const drizzleTableRegex = /(?:export\s+const\s+)?([a-zA-Z0-9_$]+)\s*=\s*(pgTable|mysqlTable|sqliteTable)\s*\(\s*(['"])([^'"]+)\3\s*,\s*\{/g
	let dm: RegExpExecArray | null
	while ((dm = drizzleTableRegex.exec(content)) !== null) {
		const tableName = dm[4]
		const bodyStart = dm.index + dm[0].length - 1

		let braceCount = 0
		let bodyEnd = -1
		for (let i = bodyStart; i < content.length; i++) {
			if (content[i] === '{') braceCount++
			else if (content[i] === '}') {
				braceCount--
				if (braceCount === 0) {
					bodyEnd = i
					break
				}
			}
		}

		if (bodyEnd === -1) continue

		const body = content.slice(bodyStart + 1, bodyEnd)
		const startOffset = dm.index
		const lineStart = content.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + content.slice(startOffset, bodyEnd + 1).split('\n').length - 1

		const columns: IDatabaseColumn[] = []
		for (const rawLine of body.split('\n')) {
			const line = rawLine.trim()
			if (!line || line.startsWith('//')) continue

			const colMatch = line.match(/^([a-zA-Z0-9_$]+)\s*:\s*([a-zA-Z0-9_$]+)\s*\((.*)$/)
			if (colMatch) {
				const propName = colMatch[1]
				const colBuilder = colMatch[2]
				const rest = colMatch[3]

				const nameMatch = rest.match(/^['"]([^'"]+)['"]/)
				const dbColName = nameMatch ? nameMatch[1] : propName

				const isPrimaryKey = rest.includes('.primaryKey')
				const isUnique = rest.includes('.unique')
				const isForeignKey = rest.includes('.references')
				const isNullable = !isPrimaryKey && !rest.includes('.notNull')

				let references: string | undefined
				const refMatch = rest.match(/\.references\s*\(\s*\(\)\s*=>\s*([a-zA-Z0-9_$.]+)/)
				if (refMatch) {
					references = refMatch[1]
				}

				columns.push({
					name: dbColName,
					type: colBuilder,
					isPrimaryKey: isPrimaryKey || undefined,
					isUnique: isUnique || undefined,
					isForeignKey: isForeignKey || undefined,
					references,
					isNullable
				})
			}
		}

		tables.push({
			name: tableName,
			kind: 'table',
			source: 'drizzle',
			lineStart,
			lineEnd,
			columns
		})
	}

	const kyselyDbRegex = /interface\s+Database\s*\{([\s\S]*?)\}/g
	let km: RegExpExecArray | null
	while ((km = kyselyDbRegex.exec(content)) !== null) {
		const dbBody = km[1]
		const tableEntryRegex = /([a-zA-Z0-9_$]+)\s*:\s*([a-zA-Z0-9_$]+)/g
		let tem: RegExpExecArray | null
		while ((tem = tableEntryRegex.exec(dbBody)) !== null) {
			const tableName = tem[1]
			const tableInterfaceName = tem[2]

			const ifaceRegex = new RegExp(`interface\\s+${tableInterfaceName}\\s*\\{([\\s\\S]*?)\\}`, 'm')
			const ifaceMatch = content.match(ifaceRegex)
			const columns: IDatabaseColumn[] = []
			let lineStart: number | undefined
			let lineEnd: number | undefined

			if (ifaceMatch && ifaceMatch.index !== undefined) {
				const startOffset = ifaceMatch.index
				lineStart = content.slice(0, startOffset).split('\n').length
				lineEnd = lineStart + ifaceMatch[0].split('\n').length - 1
				const ifaceBody = ifaceMatch[1]

				const colRegex = /([a-zA-Z0-9_$]+)(\??)\s*:\s*([^;\n]+)/g
				let cMatch: RegExpExecArray | null
				while ((cMatch = colRegex.exec(ifaceBody)) !== null) {
					const colName = cMatch[1]
					const isOpt = cMatch[2] === '?'
					const rawType = cMatch[3].trim()
					const isPrimaryKey = rawType.includes('Generated<') || colName === 'id'

					columns.push({
						name: colName,
						type: rawType,
						isPrimaryKey: isPrimaryKey || undefined,
						isNullable: isOpt || rawType.includes('undefined') || undefined
					})
				}
			}

			tables.push({
				name: tableName,
				kind: 'table',
				source: 'kysely',
				lineStart,
				lineEnd,
				columns
			})
		}
	}

	const typeOrmRegex = /@Entity\s*\(\s*(?:['"]([^'"]+)['"])?\s*\)\s*(?:export\s+)?class\s+([a-zA-Z0-9_$]+)\s*\{([\s\S]*?)\}/g
	let tom: RegExpExecArray | null
	while ((tom = typeOrmRegex.exec(content)) !== null) {
		const tableName = tom[1] || tom[2]
		const body = tom[3]
		const startOffset = tom.index
		const lineStart = content.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + tom[0].split('\n').length - 1

		const columns: IDatabaseColumn[] = []
		const fieldRegex = /((?:@(?:PrimaryGeneratedColumn|PrimaryColumn|Column|CreateDateColumn|UpdateDateColumn|DeleteDateColumn)\s*(?:\([^)]*\))?\s*)+)([a-zA-Z0-9_$]+)(\??)\s*:\s*([^;\n=]+)/g
		let fm: RegExpExecArray | null
		while ((fm = fieldRegex.exec(body)) !== null) {
			const decorators = fm[1]
			const propName = fm[2]
			const isOpt = fm[3] === '?'
			const colType = fm[4].trim()
			const isPrimaryKey = decorators.includes('Primary')
			const colNameMatch = decorators.match(/\bname\s*:\s*['"]([^'"]+)['"]/)
			const colTypeMatch = decorators.match(/\btype\s*:\s*['"]([^'"]+)['"]/)
			const isUnique = /\bunique\s*:\s*true\b/.test(decorators)
			const isNullable = isPrimaryKey ? false : (isOpt || /\bnullable\s*:\s*true\b/.test(decorators))

			columns.push({
				name: colNameMatch ? colNameMatch[1] : propName,
				type: colTypeMatch ? colTypeMatch[1] : colType,
				isPrimaryKey: isPrimaryKey || undefined,
				isUnique: isUnique || undefined,
				isNullable
			})
		}

		tables.push({
			name: tableName,
			kind: 'table',
			source: 'typeorm',
			lineStart,
			lineEnd,
			columns
		})
	}

	const mongooseSchemaMap = new Map<string, { body: string; lineStart: number; lineEnd: number }>()
	const schemaRegex = /(?:const|let|var)\s+([a-zA-Z0-9_$]+)\s*=\s*new\s+(?:mongoose\.)?Schema\s*\(\s*\{([\s\S]*?)\}\s*(?:,\s*\{([\s\S]*?)\})?\s*\)/g
	let sm: RegExpExecArray | null
	while ((sm = schemaRegex.exec(content)) !== null) {
		const schemaVarName = sm[1]
		const schemaBody = sm[2]
		const startOffset = sm.index
		const lineStart = content.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + sm[0].split('\n').length - 1
		mongooseSchemaMap.set(schemaVarName, { body: schemaBody, lineStart, lineEnd })
	}

	const modelRegex = /(?:(?:const|let|var|export\s+const)\s+([a-zA-Z0-9_$]+)\s*=\s*)?(?:mongoose\.)?model\s*\(\s*(['"])([^'"]+)\2\s*,\s*([a-zA-Z0-9_$]+)(?:\s*,\s*(['"])([^'"]+)\5)?\s*\)/g
	let mm: RegExpExecArray | null
	const processedSchemas = new Set<string>()

	const parseSchemaBody = (body: string): IDatabaseColumn[] => {
		const columns: IDatabaseColumn[] = []
		const memberRegex = /([a-zA-Z0-9_$]+)\s*:\s*(?:\{([\s\S]*?)\}|\[\s*\{([\s\S]*?)\}\s*\]|\[\s*([a-zA-Z0-9_$.]+)\s*\]|([a-zA-Z0-9_$.]+))/g
		let mem: RegExpExecArray | null
		while ((mem = memberRegex.exec(body)) !== null) {
			const fieldName = mem[1]
			const objBody = mem[2] || mem[3]
			const arrayType = mem[4]
			const simpleType = mem[5]

			let fieldType = 'unknown'
			let references: string | undefined
			let isUnique = false
			let isNullable = true

			if (simpleType) {
				fieldType = simpleType
			} else if (arrayType) {
				fieldType = `${arrayType}[]`
			} else if (objBody) {
				const typeMatch = objBody.match(/type\s*:\s*([a-zA-Z0-9_$.]+)/)
				if (typeMatch) fieldType = typeMatch[1]
				const refMatch = objBody.match(/ref\s*:\s*['"]([^'"]+)['"]/)
				if (refMatch) references = refMatch[1]
				if (objBody.includes('unique: true') || /unique:\s*true/.test(objBody)) isUnique = true
				if (objBody.includes('required: true') || /required:\s*true/.test(objBody)) isNullable = false
			}

			columns.push({
				name: fieldName,
				type: fieldType,
				isUnique: isUnique || undefined,
				isForeignKey: Boolean(references) || undefined,
				references,
				isNullable: isNullable || undefined
			})
		}
		return columns
	}

	while ((mm = modelRegex.exec(content)) !== null) {
		const modelName = mm[3]
		const schemaVar = mm[4]
		const customCollection = mm[6]
		const collectionName = customCollection || modelName

		const schemaInfo = mongooseSchemaMap.get(schemaVar)
		let columns: IDatabaseColumn[] = []
		if (schemaInfo) {
			processedSchemas.add(schemaVar)
			columns = parseSchemaBody(schemaInfo.body)
		}

		tables.push({
			name: collectionName,
			kind: 'collection',
			source: 'mongoose',
			lineStart: schemaInfo?.lineStart,
			lineEnd: schemaInfo?.lineEnd,
			columns
		})
	}

	for (const [varName, info] of mongooseSchemaMap.entries()) {
		if (!processedSchemas.has(varName)) {
			tables.push({
				name: varName.replace(/Schema$/, ''),
				kind: 'collection',
				source: 'mongoose',
				lineStart: info.lineStart,
				lineEnd: info.lineEnd,
				columns: parseSchemaBody(info.body)
			})
		}
	}

	return { tables, alterations, indexes, enums, triggers, policies }
}

function normalizeCanonicalDbType(rawType: string, enumNames: Set<string>): string {
	const cleaned = rawType
		.toLowerCase()
		.replace(/\([^)]*\)/g, '')
		.replace(/\?$/, '')
		.replace(/\[\]$/, '')
		.trim()

	if (!cleaned) return 'unknown'
	if (enumNames.has(cleaned)) return 'enum'

	if (/^(?:int|integer|int2|int4|int8|smallint|bigint|serial|bigserial|smallserial|mediumint|tinyint|number)$/.test(cleaned)) {
		return 'integer'
	}
	if (/^(?:varchar|char|character varying|character|text|string|citext|nvarchar|nchar)$/.test(cleaned)) {
		return 'string'
	}
	if (/^(?:bool|boolean)$/.test(cleaned)) {
		return 'boolean'
	}
	if (/^(?:decimal|numeric|real|double|double precision|float|float4|float8|doubleprecision)$/.test(cleaned)) {
		return 'numeric'
	}
	if (/^(?:timestamp|timestamptz|timestamp with time zone|timestamp without time zone|datetime|date|time)$/.test(cleaned)) {
		return 'datetime'
	}
	if (cleaned === 'uuid') return 'uuid'
	if (/^(?:json|jsonb)$/.test(cleaned)) return 'json'
	if (/^(?:bytea|blob|binary|bytes|buffer)$/.test(cleaned)) return 'binary'
	if (/^(?:enum|enu)$/.test(cleaned)) return 'enum'

	return cleaned
}

function isPrismaVirtualRelationField(col: IDatabaseColumn, tableSource: IDatabaseTableFact['source']): boolean {
	if (tableSource !== 'prisma') return false
	const baseType = col.type.replace(/\?$/, '').replace(/\[\]$/, '')
	if (col.type.endsWith('[]')) return true
	return Boolean(col.isForeignKey && !PRISMA_SCALAR_TYPES.has(baseType))
}

/**
 * Compares relational ORM model schemas against effective post-migration SQL tables
 * and emits structured drift warnings when tables, columns, types, or nullability diverge.
 */
export function detectOrmSchemaDrift(
	files: Map<string, IFileRecord>,
	effectiveTables: IEffectiveTableSchema[],
	enums: IDatabaseEnumFact[] = []
): IDatabaseDriftWarning[] {
	const warnings: IDatabaseDriftWarning[] = []
	const activeSqlTables = effectiveTables.filter(t => t.kind === 'table' && !t.droppedIn)
	if (activeSqlTables.length === 0) return warnings

	const ormModels: Array<{ filePath: string; table: IDatabaseTableFact }> = []
	const sortedPaths = Array.from(files.keys()).sort()
	for (const filePath of sortedPaths) {
		const rec = files.get(filePath)!
		if (rec.facts.kind === 'test' || rec.facts.kind === 'todo') continue
		const db = rec.facts.database
		if (!db?.schemas || db.migration) continue
		for (const s of db.schemas) {
			if (s.kind === 'table' && RELATIONAL_ORM_SOURCES.has(s.source)) {
				ormModels.push({ filePath, table: s })
			}
		}
	}

	if (ormModels.length === 0) return warnings

	const enumNames = new Set(enums.map(e => e.name.toLowerCase()))
	const sqlByName = new Map<string, IEffectiveTableSchema>()
	for (const t of activeSqlTables) {
		sqlByName.set(t.name.toLowerCase(), t)
	}

	const ormByName = new Map<string, { filePath: string; table: IDatabaseTableFact }>()
	for (const m of ormModels) {
		ormByName.set(m.table.name.toLowerCase(), m)
	}

	for (const { filePath: ormFilePath, table: ormTable } of ormModels) {
		const sqlTable = sqlByName.get(ormTable.name.toLowerCase())
		if (!sqlTable) {
			warnings.push({
				kind: 'missing-in-migrations',
				tableName: ormTable.name,
				ormSource: ormTable.source,
				ormFilePath,
				message: `Table "${ormTable.name}" is defined in ${ormTable.source} (${ormFilePath}) but has no corresponding SQL migration/schema.`
			})
			continue
		}

		const sqlCols = new Map<string, IDatabaseColumn>()
		for (const sc of sqlTable.columns) {
			sqlCols.set(sc.name.toLowerCase(), sc)
		}

		const ormCols = new Map<string, IDatabaseColumn>()
		for (const oc of ormTable.columns) {
			if (isPrismaVirtualRelationField(oc, ormTable.source)) continue
			ormCols.set(oc.name.toLowerCase(), oc)
		}

		for (const [colKey, oc] of ormCols.entries()) {
			const sc = sqlCols.get(colKey)
			if (!sc) {
				warnings.push({
					kind: 'missing-column-in-sql',
					tableName: ormTable.name,
					columnName: oc.name,
					ormSource: ormTable.source,
					ormFilePath,
					sqlFilePath: sqlTable.filePath,
					ormType: oc.type,
					message: `Column "${ormTable.name}.${oc.name}" (${oc.type}) exists in ${ormTable.source} (${ormFilePath}) but is missing from effective SQL schema.`
				})
				continue
			}

			const ormCanonical = normalizeCanonicalDbType(oc.type, enumNames)
			const sqlCanonical = normalizeCanonicalDbType(sc.type, enumNames)
			if (
				ormCanonical !== 'unknown' &&
				sqlCanonical !== 'unknown' &&
				ormCanonical !== sqlCanonical &&
				// Allow Drizzle/ORM string/text vs SQL enum or vice versa when enum isn't resolved
				!(ormCanonical === 'enum' || sqlCanonical === 'enum')
			) {
				warnings.push({
					kind: 'type-mismatch',
					tableName: ormTable.name,
					columnName: oc.name,
					ormSource: ormTable.source,
					ormFilePath,
					sqlFilePath: sqlTable.filePath,
					ormType: oc.type,
					sqlType: sc.type,
					message: `Column "${ormTable.name}.${oc.name}" type diverges: ${ormTable.source} has "${oc.type}" (${ormCanonical}) vs SQL "${sc.type}" (${sqlCanonical}).`
				})
			}

			const ormNullable = oc.isPrimaryKey ? false : Boolean(oc.isNullable)
			const sqlNullable = sc.isPrimaryKey ? false : sc.isNullable !== false
			if (ormTable.source !== 'kysely' && ormNullable !== sqlNullable) {
				warnings.push({
					kind: 'nullability-mismatch',
					tableName: ormTable.name,
					columnName: oc.name,
					ormSource: ormTable.source,
					ormFilePath,
					sqlFilePath: sqlTable.filePath,
					ormType: oc.type,
					sqlType: sc.type,
					message: `Column "${ormTable.name}.${oc.name}" nullability diverges: ${ormTable.source} is ${ormNullable ? 'nullable' : 'NOT NULL'} vs SQL ${sqlNullable ? 'nullable' : 'NOT NULL'}.`
				})
			}
		}

		for (const [colKey, sc] of sqlCols.entries()) {
			if (!ormCols.has(colKey)) {
				warnings.push({
					kind: 'missing-column-in-orm',
					tableName: ormTable.name,
					columnName: sc.name,
					ormSource: ormTable.source,
					ormFilePath,
					sqlFilePath: sqlTable.filePath,
					sqlType: sc.type,
					message: `Column "${ormTable.name}.${sc.name}" (${sc.type}) exists in effective SQL schema (${sqlTable.filePath}) but is missing from ${ormTable.source} (${ormFilePath}).`
				})
			}
		}
	}

	for (const sqlTable of activeSqlTables) {
		const lower = sqlTable.name.toLowerCase()
		if (INTERNAL_MIGRATION_TABLES.has(lower)) continue
		if (!ormByName.has(lower)) {
			warnings.push({
				kind: 'missing-in-orm',
				tableName: sqlTable.name,
				sqlFilePath: sqlTable.filePath,
				message: `Table "${sqlTable.name}" exists in SQL migrations (${sqlTable.filePath}) but has no matching ORM model.`
			})
		}
	}

	warnings.sort((a, b) => {
		const tCmp = a.tableName.localeCompare(b.tableName)
		if (tCmp !== 0) return tCmp
		const cCmp = (a.columnName || '').localeCompare(b.columnName || '')
		if (cCmp !== 0) return cCmp
		return a.kind.localeCompare(b.kind)
	})

	return warnings
}

/**
 * Builds the complete workspace database summary: ordered migrations, effective
 * post-migration schemas, DDL extras, and ORM-vs-migration drift warnings.
 */
export function buildWorkspaceDatabaseSummary(files: Map<string, IFileRecord>): IWorkspaceDatabaseSummary {
	const effective = computeEffectiveSchemas(files)
	const driftWarnings = detectOrmSchemaDrift(files, effective.effectiveTables, effective.enums)
	return {
		...effective,
		driftWarnings
	}
}

