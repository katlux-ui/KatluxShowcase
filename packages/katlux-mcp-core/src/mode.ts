import { AsyncLocalStorage } from 'node:async_hooks'
import type { IMcpPluginTool } from './plugin/types.js'
import type { TMcpMode } from './types/tools.js'

const modeStorage = new AsyncLocalStorage<TMcpMode>()

/**
 * Resolves the active MCP server mode from `KATLUX_MCP_MODE` (defaults to `'standard'`).
 */
export function resolveMcpMode(rawMode: string | undefined = process.env.KATLUX_MCP_MODE): TMcpMode {
	return rawMode?.trim().toLowerCase() === 'local' ? 'local' : 'standard'
}

/**
 * Returns the active scoped MCP mode when executing inside `runWithMcpMode`, if any.
 */
export function getActiveMcpMode(): TMcpMode | undefined {
	return modeStorage.getStore()
}

/**
 * Runs a callback inside an AsyncLocalStorage MCP mode scope.
 */
export function runWithMcpMode<T>(mode: TMcpMode, fn: () => T): T {
	return modeStorage.run(mode, fn)
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isPrimitiveSchemaType(value: unknown): value is 'string' | 'number' | 'integer' | 'boolean' {
	return value === 'string' || value === 'number' || value === 'integer' || value === 'boolean'
}

function pickFlatUnionBranch(variants: unknown[]): Record<string, unknown> | null {
	const records = variants.filter(isRecord)
	const stringBranch = records.find(r => r.type === 'string')
	if (stringBranch) return stringBranch
	const primitiveBranch = records.find(r => isPrimitiveSchemaType(r.type))
	if (primitiveBranch) return primitiveBranch
	return null
}

/**
 * Flattens a single JSON Schema property definition to a primitive/string schema
 * without `oneOf`/`anyOf`/`allOf` or nested object/array structures so Ollama and
 * llama.cpp GBNF grammar decoders can compile it reliably.
 */
export function flattenPropertySchemaForLocalMode(propSchema: Record<string, unknown>): Record<string, unknown> {
	const description = typeof propSchema.description === 'string' ? propSchema.description : undefined

	const unionVariants =
		Array.isArray(propSchema.oneOf)
			? propSchema.oneOf
			: Array.isArray(propSchema.anyOf)
				? propSchema.anyOf
				: Array.isArray(propSchema.allOf)
					? propSchema.allOf
					: null

	if (unionVariants) {
		const chosen = pickFlatUnionBranch(unionVariants)
		if (chosen) {
			return flattenPropertySchemaForLocalMode({
				...chosen,
				...(description && !chosen.description ? { description } : {})
			})
		}
		return {
			type: 'string',
			...(description ? { description } : {})
		}
	}

	if (propSchema.type === 'array' || propSchema.type === 'object') {
		return {
			type: 'string',
			...(description ? { description } : {})
		}
	}

	const flatType = isPrimitiveSchemaType(propSchema.type) ? propSchema.type : 'string'
	const out: Record<string, unknown> = { type: flatType }

	if (Array.isArray(propSchema.enum)) {
		const primitiveEnum = propSchema.enum.filter(
			v => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'
		)
		if (primitiveEnum.length > 0) {
			out.enum = primitiveEnum
		}
	}

	if (description) {
		out.description = description
	}

	return out
}

/**
 * Flattens an MCP tool's `inputSchema` for `KATLUX_MCP_MODE=local`, removing
 * `oneOf`/`anyOf`/`allOf` unions and nested objects/arrays.
 */
export function flattenInputSchemaForLocalMode(schema: Record<string, unknown>): Record<string, unknown> {
	const rawProps = isRecord(schema.properties) ? schema.properties : {}
	const flatProps: Record<string, Record<string, unknown>> = {}

	for (const [key, propVal] of Object.entries(rawProps)) {
		if (isRecord(propVal)) {
			flatProps[key] = flattenPropertySchemaForLocalMode(propVal)
		}
	}

	const out: Record<string, unknown> = {
		type: 'object',
		properties: flatProps
	}

	if (Array.isArray(schema.required)) {
		const validRequired = schema.required.filter(
			(req): req is string => typeof req === 'string' && Object.prototype.hasOwnProperty.call(flatProps, req)
		)
		if (validRequired.length > 0) {
			out.required = validRequired
		}
	}

	return out
}

/**
 * Returns a local-mode-safe copy of an MCP plugin tool with flattened `inputSchema`.
 */
export function flattenToolForLocalMode(tool: IMcpPluginTool): IMcpPluginTool {
	return {
		...tool,
		inputSchema: flattenInputSchemaForLocalMode(tool.inputSchema)
	}
}
