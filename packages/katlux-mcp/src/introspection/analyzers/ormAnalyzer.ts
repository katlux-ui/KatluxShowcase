/**
 * Fast zero-dependency scanner for ORM & NoSQL database schemas:
 * Drizzle ORM, Prisma, Kysely, TypeORM, Sequelize, and Mongoose (MongoDB).
 *
 * Strict security rules:
 * - Identifiers and column/field types only.
 * - Default/seed values and query literals are NEVER extracted or returned.
 */

import type { IDatabaseTableFact, IDatabaseColumn } from '../types.js'

export function analyzeOrmAndDatabase(
	relPath: string,
	content: string
): { tables: IDatabaseTableFact[] } {
	const tables: IDatabaseTableFact[] = []

	// Fast pre-filter: if file has no database-related keywords, return early
	const isPrismaFile = relPath.endsWith('.prisma')
	if (
		!isPrismaFile &&
		!content.includes('pgTable') &&
		!content.includes('mysqlTable') &&
		!content.includes('sqliteTable') &&
		!content.includes('model ') &&
		!content.includes('Database') &&
		!content.includes('@Entity') &&
		!content.includes('.define(') &&
		!content.includes('Schema(') &&
		!content.includes('mongoose.model')
	) {
		return { tables }
	}

	// 1. Prisma schema (.prisma files or inline schema)
	if (isPrismaFile || content.includes('model ')) {
		const prismaModelRegex = /model\s+([a-zA-Z0-9_$]+)\s*\{([\s\S]*?)\}/g
		let pm: RegExpExecArray | null
		while ((pm = prismaModelRegex.exec(content)) !== null) {
			const modelName = pm[1]
			const body = pm[2]
			const startOffset = pm.index
			const lineStart = content.slice(0, startOffset).split('\n').length
			const lineEnd = lineStart + pm[0].split('\n').length - 1

			// Check for @@map("table_name")
			const mapMatch = body.match(/@@map\s*\(\s*["']([^"']+)["']\s*\)/)
			const tableName = mapMatch ? mapMatch[1] : modelName

			const columns: IDatabaseColumn[] = []
			const lines = body.split('\n')
			for (const rawLine of lines) {
				const line = rawLine.trim()
				if (!line || line.startsWith('//') || line.startsWith('@@')) continue

				const fieldMatch = line.match(/^([a-zA-Z0-9_$]+)\s+([a-zA-Z0-9_$[\]?]+)(.*)$/)
				if (fieldMatch) {
					const fieldName = fieldMatch[1]
					let fieldType = fieldMatch[2]
					const attributes = fieldMatch[3] || ''

					const isPrimaryKey = attributes.includes('@id')
					const isUnique = attributes.includes('@unique')
					const isForeignKey = attributes.includes('@relation')
					const isNullable = fieldType.endsWith('?')

					// Extract relation reference if present: @relation(fields: [authorId], references: [id])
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

	// 2. Drizzle ORM: pgTable / mysqlTable / sqliteTable('table_name', { ... })
	const drizzleTableRegex = /(?:export\s+const\s+)?([a-zA-Z0-9_$]+)\s*=\s*(pgTable|mysqlTable|sqliteTable)\s*\(\s*(['"])([^'"]+)\3\s*,\s*\{/g
	let dm: RegExpExecArray | null
	while ((dm = drizzleTableRegex.exec(content)) !== null) {
		const varName = dm[1]
		const builderKind = dm[2]
		const tableName = dm[4]
		const bodyStart = dm.index + dm[0].length - 1 // index of opening '{'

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

	// 3. Kysely ORM: interface Database { users: UserTable, ... }
	const kyselyDbRegex = /interface\s+Database\s*\{([\s\S]*?)\}/g
	let km: RegExpExecArray | null
	while ((km = kyselyDbRegex.exec(content)) !== null) {
		const dbBody = km[1]
		const tableEntryRegex = /([a-zA-Z0-9_$]+)\s*:\s*([a-zA-Z0-9_$]+)/g
		let tem: RegExpExecArray | null
		while ((tem = tableEntryRegex.exec(dbBody)) !== null) {
			const tableName = tem[1]
			const tableInterfaceName = tem[2]

			// Look for interface TableInterfaceName { ... }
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

	// 4. TypeORM: @Entity('users') class User { ... }
	const typeOrmRegex = /@Entity\s*\(\s*(?:['"]([^'"]+)['"])?\s*\)\s*(?:export\s+)?class\s+([a-zA-Z0-9_$]+)\s*\{([\s\S]*?)\}/g
	let tom: RegExpExecArray | null
	while ((tom = typeOrmRegex.exec(content)) !== null) {
		const tableName = tom[1] || tom[2]
		const body = tom[3]
		const startOffset = tom.index
		const lineStart = content.slice(0, startOffset).split('\n').length
		const lineEnd = lineStart + tom[0].split('\n').length - 1

		const columns: IDatabaseColumn[] = []
		const fieldRegex = /(?:@(?:PrimaryGeneratedColumn|PrimaryColumn|Column)\s*(?:\([^)]*\))?\s*)+([a-zA-Z0-9_$]+)(\??)\s*:\s*([^;\n=]+)/g
		let fm: RegExpExecArray | null
		while ((fm = fieldRegex.exec(body)) !== null) {
			const colName = fm[1]
			const isOpt = fm[2] === '?'
			const colType = fm[3].trim()
			const isPrimaryKey = fm[0].includes('Primary')

			columns.push({
				name: colName,
				type: colType,
				isPrimaryKey: isPrimaryKey || undefined,
				isNullable: isOpt || undefined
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

	// 5. Mongoose (NoSQL): new Schema({ ... }) + mongoose.model('User', schema, 'custom_collection')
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

	// Find models: mongoose.model('User', userSchema, 'collectionName')
	const modelRegex = /(?:(?:const|let|var|export\s+const)\s+([a-zA-Z0-9_$]+)\s*=\s*)?(?:mongoose\.)?model\s*\(\s*(['"])([^'"]+)\2\s*,\s*([a-zA-Z0-9_$]+)(?:\s*,\s*(['"])([^'"]+)\5)?\s*\)/g
	let mm: RegExpExecArray | null
	const processedSchemas = new Set<string>()

	while ((mm = modelRegex.exec(content)) !== null) {
		const modelName = mm[3]
		const schemaVar = mm[4]
		const customCollection = mm[6]
		const collectionName = customCollection || modelName

		const schemaInfo = mongooseSchemaMap.get(schemaVar)
		const columns: IDatabaseColumn[] = []
		let lineStart = schemaInfo?.lineStart
		let lineEnd = schemaInfo?.lineEnd

		if (schemaInfo) {
			processedSchemas.add(schemaVar)
			const body = schemaInfo.body

			// Parse members in Schema: name: String, or name: { type: String, ref: 'User' }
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

					if (objBody.includes('unique: true') || objBody.includes('unique:\s*true')) {
						isUnique = true
					}
					if (objBody.includes('required: true') || objBody.includes('required:\s*true')) {
						isNullable = false
					}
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
		}

		tables.push({
			name: collectionName,
			kind: 'collection',
			source: 'mongoose',
			lineStart,
			lineEnd,
			columns
		})
	}

	// Also handle any schema defined without explicit model() call (e.g. subdocuments or exported schemas)
	for (const [varName, info] of mongooseSchemaMap.entries()) {
		if (!processedSchemas.has(varName)) {
			const collectionName = varName.replace(/Schema$/, '')
			const columns: IDatabaseColumn[] = []
			const memberRegex = /([a-zA-Z0-9_$]+)\s*:\s*(?:\{([\s\S]*?)\}|\[\s*\{([\s\S]*?)\}\s*\]|\[\s*([a-zA-Z0-9_$.]+)\s*\]|([a-zA-Z0-9_$.]+))/g
			let mem: RegExpExecArray | null
			while ((mem = memberRegex.exec(info.body)) !== null) {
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
					if (objBody.includes('unique: true') || objBody.includes('unique:\s*true')) isUnique = true
					if (objBody.includes('required: true') || objBody.includes('required:\s*true')) isNullable = false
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

			tables.push({
				name: collectionName,
				kind: 'collection',
				source: 'mongoose',
				lineStart: info.lineStart,
				lineEnd: info.lineEnd,
				columns
			})
		}
	}

	return { tables }
}
