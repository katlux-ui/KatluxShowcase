// @ts-check
import withNuxt from './apps/showcase/.nuxt/eslint.config.mjs'

export default withNuxt(
	{
		ignores: [
			'**/dist/**',
			'**/.nuxt/**',
			'**/.output/**',
			'**/coverage/**',
			'**/node_modules/**',
			'**/.features-gen/**',
			'playwright-report/**',
			'test-results/**'
		]
	},
	{
		rules: {
			// Promoted correctness and typing rules
			'@typescript-eslint/no-wrapper-object-types': 'error',
			'@typescript-eslint/no-invalid-void-type': 'error',
			'@typescript-eslint/no-import-type-side-effects': 'error',
			'@typescript-eslint/no-require-imports': 'error',
			'@typescript-eslint/no-namespace': 'error',
			'@typescript-eslint/no-dynamic-delete': 'error',
			'@typescript-eslint/no-empty-object-type': 'error',
			'@typescript-eslint/no-unsafe-function-type': 'error',
			'vue/no-dupe-keys': 'error',
			'nuxt/prefer-import-meta': 'error',
			'no-useless-catch': 'error',
			'no-extra-boolean-cast': 'error',
			'no-empty': 'error',
			'no-useless-escape': 'error',
			'prefer-const': 'error',
			'no-control-regex': 'error',

			// Intentional exceptions matching toolkit conventions
			'vue/multi-word-component-names': 'off',
			// Static facade/factory/registry classes (CKeyManager, CacheProviderFactory, RequestQueue, etc.) are intentional.
			'@typescript-eslint/no-extraneous-class': 'off',

			// Remaining warning-level debt tracked in dedicated single-concern follow-up tasks
			'@typescript-eslint/no-explicit-any': 'warn',
			'@typescript-eslint/no-unused-vars': 'warn',
			'@typescript-eslint/unified-signatures': 'error',
			'import/first': 'error',
			'import/no-duplicates': 'error'
		}
	},
	{
		// Scope TS-only consistent-type-imports so running eslint without --quiet does not fail on .js/.mjs files.
		files: ['**/*.{ts,tsx,mts,cts,vue}'],
		rules: {
			'@typescript-eslint/consistent-type-imports': 'error'
		}
	},
	{
		// Keep core no-unused-vars scoped to JS/MJS/CJS so @nuxt/eslint-config keeps it off on TS/Vue files
		// (where @typescript-eslint/no-unused-vars handles unused bindings without template/type false positives).
		files: ['**/*.{js,mjs,cjs}'],
		rules: {
			'no-unused-vars': 'warn'
		}
	},
	{
		files: [
			'packages/katlux-mcp-*/src/tools/**/*.ts',
			'packages/katlux-mcp-*/src/introspection/scanner/**/*.ts',
			'packages/katlux-mcp-workflow/src/indexManager.ts'
		],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [
						{
							name: 'node:fs',
							message: 'Direct node:fs usage is forbidden in MCP scanner/tool modules. Use WorkspaceFS from @katlux/mcp-core instead.'
						},
						{
							name: 'fs',
							message: 'Direct fs usage is forbidden in MCP scanner/tool modules. Use WorkspaceFS from @katlux/mcp-core instead.'
						}
					]
				}
			]
		}
	}
)
