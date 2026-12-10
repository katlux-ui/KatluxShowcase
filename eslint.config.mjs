// @ts-check
import withNuxt from './apps/showcase/.nuxt/eslint.config.mjs'
import PugTokenizer from './scripts/eslint-pug-tokenizer.mjs'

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
			'@typescript-eslint/unified-signatures': 'error',
			'import/first': 'error',
			'import/no-duplicates': 'error'
		}
	},
	{
		// Parse <template lang="pug"> in Vue SFCs so script-setup references used in Pug templates are tracked accurately.
		files: ['**/*.vue'],
		languageOptions: {
			parserOptions: {
				templateTokenizer: {
					pug: PugTokenizer
				}
			}
		},
		rules: {
			// HTML-only formatting rules do not apply to Pug templates.
			'vue/html-self-closing': 'off',
			'vue/first-attribute-linebreak': 'off'
		}
	},
	{
		// Scope TS-only rules so running eslint without --quiet does not fail or double-report on .js/.mjs/.cjs files.
		files: ['**/*.{ts,tsx,mts,cts,vue}'],
		rules: {
			'@typescript-eslint/consistent-type-imports': 'error',
			'@typescript-eslint/no-unused-vars': [
				'error',
				{
					args: 'after-used',
					argsIgnorePattern: '^_',
					caughtErrors: 'all',
					caughtErrorsIgnorePattern: '^_',
					destructuredArrayIgnorePattern: '^_',
					ignoreRestSiblings: true,
					vars: 'all',
					varsIgnorePattern: '^_'
				}
			]
		}
	},
	{
		// Test fixtures intentionally simulate consumer app snippets (including illustrative unused bindings/imports).
		files: ['**/tests/fixtures/**'],
		rules: {
			'@typescript-eslint/no-unused-vars': 'off'
		}
	},
	{
		// Keep core no-unused-vars scoped to JS/MJS/CJS so @nuxt/eslint-config keeps it off on TS/Vue files
		// (where @typescript-eslint/no-unused-vars handles unused bindings without template/type false positives).
		files: ['**/*.{js,mjs,cjs}'],
		rules: {
			'no-unused-vars': [
				'error',
				{
					args: 'after-used',
					argsIgnorePattern: '^_',
					caughtErrors: 'all',
					caughtErrorsIgnorePattern: '^_',
					destructuredArrayIgnorePattern: '^_',
					ignoreRestSiblings: true,
					vars: 'all',
					varsIgnorePattern: '^_'
				}
			]
		}
	},
	{
		files: [
			'packages/katlux-mcp-core/src/**',
			'packages/katlux-mcp-helper/src/**',
			'packages/katlux-preset-modern/src/**',
			'packages/katlux-block-charts/src/**',
			'packages/katlux-providers/services/CacheProvider/**',
			'packages/katlux-providers/services/DataProvider/**',
			'packages/katlux-providers/services/RequestProvider/**',
			'packages/katlux-providers/services/EncryptionProvider/AEncryptionProvider.ts',
			'packages/katlux-providers/services/EncryptionProvider/CECDHEncryptionProvider.ts',
			'packages/katlux-providers/services/EncryptionProvider/CKeyManager.ts',
			'packages/katlux-providers/services/EncryptionProvider/CNodeCryptoEncryptionProvider.ts',
			'packages/katlux-providers/services/EncryptionProvider/CRSAEncryptionProvider.ts',
			'packages/katlux-providers/services/EncryptionProvider/CWebCryptoAESCBCProvider.ts',
			'packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.ts',
			'packages/katlux-providers/services/EncryptionProvider/CWebCryptoStreamCipher.ts',
			'packages/katlux-providers/services/EncryptionProvider/encryptionFactory.ts',
			'packages/katlux-providers/services/EncryptionProvider/cryptoUtils.ts',
			'packages/katlux-providers/services/EncryptionProvider/encryptionHelpers.ts',
			'packages/katlux-providers/services/EncryptionProvider/nodeCryptoHelpers.ts',
			'packages/katlux-providers/services/EncryptionProvider/index.ts',
			'packages/katlux-providers/services/types/**',
			'packages/katlux-providers/services/utils/**',
			'packages/katlux-providers/services/hydration/**',
			'packages/katlux-providers/services/env.d.ts',
			'packages/katlux-providers/global.d.ts'
		],
		rules: {
			'@typescript-eslint/no-explicit-any': 'error'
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
