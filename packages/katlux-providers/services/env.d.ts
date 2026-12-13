interface ImportMeta {
	readonly client?: boolean
	readonly server?: boolean
	readonly env?: Record<string, unknown>
	readonly glob?: (pattern: string | string[], options?: Record<string, unknown>) => Record<string, unknown>
}
