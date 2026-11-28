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
			// Downgrade pre-existing codebase style/typing violations to warnings so CI lint
			// enforces structural and syntax correctness without blocking on historical debt.
			'@typescript-eslint/no-explicit-any': 'warn',
			'@typescript-eslint/no-unused-vars': 'warn',
			'@typescript-eslint/unified-signatures': 'warn',
			'@typescript-eslint/no-dynamic-delete': 'warn',
			'@typescript-eslint/no-wrapper-object-types': 'warn',
			'@typescript-eslint/consistent-type-imports': 'warn',
			'@typescript-eslint/no-empty-object-type': 'warn',
			'@typescript-eslint/no-extraneous-class': 'warn',
			'@typescript-eslint/no-unsafe-function-type': 'warn',
			'@typescript-eslint/no-invalid-void-type': 'warn',
			'@typescript-eslint/no-import-type-side-effects': 'warn',
			'@typescript-eslint/no-require-imports': 'warn',
			'@typescript-eslint/no-namespace': 'warn',
			'vue/multi-word-component-names': 'off',
			'vue/no-dupe-keys': 'warn',
			'nuxt/prefer-import-meta': 'warn',
			'import/first': 'warn',
			'import/no-duplicates': 'warn',
			'no-empty': 'warn',
			'no-useless-escape': 'warn',
			'no-unused-vars': 'warn',
			'prefer-const': 'warn',
			'no-useless-catch': 'warn',
			'no-control-regex': 'warn',
			'no-extra-boolean-cast': 'warn'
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
